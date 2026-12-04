import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  serverTimestamp,
  where,
} from "firebase/firestore";

import { db } from "../../firebase";
import type { TripRecord } from "../types";

export type TripData = {
  userId: string;

  startTime: string;
  endTime: string;

  durationSeconds: number;

  distanceKm: number;

  averageSpeedKmh: number;

  maxSpeedKmh: number;

  preTripPhoto?: string;

  postTripPhoto?: string;

  // SEFERÎ 2.0
  drivingScore: number;

  riskLevel:
    | "low"
    | "medium"
    | "high"
    | "critical";

  riskEvents: Array<{
    type:
      | "hard_brake"
      | "hard_acceleration"
      | "hard_turn"
      | "speeding"
      | "long_drive"
      | "collision_suspected"
      | "traffic_event";

    timestamp: number;

    severity: number;

    latitude?: number;

    longitude?: number;

    value?: number;
  }>;

  hardBrakes: number;

  hardAccelerations: number;

  hardTurns: number;

  collisionSuspected: number;
};

function removeUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(removeUndefined);
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, removeUndefined(item)]),
    );
  }
  return value;
}

export async function saveTrip(
  data: TripData
) {
  const tripRef = await addDoc(
    collection(db, "trips"),
    {
      ...data,
      createdAt: serverTimestamp(),
    }
  );

  return tripRef.id;
}

/** Persist an active SEFERÎ trip under the caller's company and stable trip ID. */
export async function createCompanyTrip(trip: TripRecord, uid: string) {
  if (!uid || trip.driverId !== uid || !trip.companyCode) {
    throw new Error("Sefer kullanıcı ve şirket bilgisiyle eşleşmiyor.");
  }

  const tripRef = doc(db, "trips", trip.id);
  const record = removeUndefined(trip) as Record<string, unknown>;
  // Camera cache URIs are device-local and must not be treated as uploaded assets.
  delete record.preTripPhoto;
  delete record.postTripPhoto;

  try {
    await setDoc(tripRef, {
      ...record,
      createdAt: serverTimestamp(),
    });
  } catch (writeError) {
    // A retry after a lost acknowledgement must not duplicate or overwrite a trip.
    // Existing documents are readable only by their company members under the rules.
    try {
      const existing = await getDoc(tripRef);
      const data = existing.data();
      if (existing.exists() && data?.driverId === uid && data.companyCode === trip.companyCode && data.signature === trip.signature) {
        return;
      }
    } catch {
      // Preserve the original write error; this can also be an offline read.
    }
    throw writeError;
  }
}

function mapCompanyTrip(id: string, data: Record<string, unknown>): TripRecord | null {
  const timestamp = data.createdAt as { toDate?: () => Date } | string | undefined;
  const createdAt = timestamp && typeof timestamp === "object" && typeof timestamp.toDate === "function"
    ? timestamp.toDate().toISOString()
    : typeof timestamp === "string" ? timestamp : null;

  if (
    !createdAt || typeof data.driverId !== "string" || typeof data.companyCode !== "string" ||
    typeof data.startTime !== "string" || typeof data.endTime !== "string" ||
    typeof data.signature !== "string" || !Array.isArray(data.events)
  ) return null;

  return { ...data, id, createdAt } as TripRecord;
}

/** Subscribe to only the authenticated user's trips or the manager's company trips. */
export function watchCompanyTrips(
  companyCode: string,
  uid: string,
  role: "driver" | "manager",
  onTrips: (trips: TripRecord[]) => void,
  onError: (error: Error) => void,
) {
  const constraints = role === "manager"
    ? [where("companyCode", "==", companyCode)]
    : [where("companyCode", "==", companyCode), where("driverId", "==", uid)];
  const tripsQuery = query(collection(db, "trips"), ...constraints);

  return onSnapshot(
    tripsQuery,
    (snapshot) => {
      const trips = snapshot.docs
        .map((item) => mapCompanyTrip(item.id, item.data()))
        .filter((item): item is TripRecord => item !== null);
      onTrips(trips.sort((left, right) => right.startTime.localeCompare(left.startTime)));
    },
    (error) => onError(error),
  );
}
