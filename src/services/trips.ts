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
export async function createCompanyTrip(trip: TripRecord, uid: string): Promise<boolean> {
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
    return true;
  } catch (writeError) {
    // A retry after a lost acknowledgement must not duplicate or overwrite a trip.
    // Existing documents are readable only by their company members under the rules.
    try {
      const existing = await getDoc(tripRef);
      const data = existing.data();
      if (existing.exists() && data?.driverId === uid && data.companyCode === trip.companyCode && data.signature === trip.signature) {
        return false;
      }
    } catch {
      // Preserve the original write error; this can also be an offline read.
    }
    throw writeError;
  }
}

function mapCompanyTrip(id: string, data: Record<string, unknown>): TripRecord | null {
  const timestamp = data.createdAt as { toDate?: () => Date } | string | undefined;
  let createdAt: string | null = null;
  try {
    const date = timestamp && typeof timestamp === "object" && typeof timestamp.toDate === "function"
      ? timestamp.toDate()
      : typeof timestamp === "string" ? new Date(timestamp) : null;
    if (date && Number.isFinite(date.getTime())) createdAt = date.toISOString();
  } catch {
    return null;
  }

  const requiredStrings = [
    "driverId", "driverName", "companyCode", "vehicleId", "plate", "vehicleLabel",
    "routeFrom", "routeTo", "startTime", "endTime", "signature",
  ] as const;
  const requiredNumbers = [
    "durationSeconds", "distanceKm", "maxSpeedKmh", "averageSpeedKmh",
    "fuelLiters", "fuelCost", "carbonKg", "drivingScore",
  ] as const;
  const validEvents = Array.isArray(data.events) && data.events.every((event) => {
    if (!event || typeof event !== "object") return false;
    const item = event as Record<string, unknown>;
    return (
      ["hard_brake", "hard_acceleration", "speeding", "break", "temperature", "collision"].includes(String(item.type)) &&
      typeof item.timestamp === "number" && Number.isFinite(item.timestamp) &&
      typeof item.label === "string" &&
      (item.value === undefined || (typeof item.value === "number" && Number.isFinite(item.value)))
    );
  });

  if (
    !createdAt ||
    !requiredStrings.every((field) => typeof data[field] === "string" && (data[field] as string).length > 0) ||
    !requiredNumbers.every((field) => typeof data[field] === "number" && Number.isFinite(data[field]) && (data[field] as number) >= 0) ||
    (data.drivingScore as number) > 100 ||
    !["solo", "shared"].includes(String(data.tripType)) ||
    !["delivered", "damaged", "missing", "partial"].includes(String(data.deliveryStatus)) ||
    typeof data.trailerLocked !== "boolean" || typeof data.trailerSealed !== "boolean" ||
    typeof data.coldChain !== "boolean" || !validEvents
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
