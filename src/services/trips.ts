import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";

import { db } from "../../firebase";
import { DataModeGuard } from "./dataModeGuard";
import { registerOfflineTripSyncHandler } from "./offlineSyncQueue";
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

/**
 * Atomically creates a trip and applies its odometer increment exactly once.
 * A stable trip ID makes retries idempotent; transaction rollback prevents a
 * partially saved trip with a separately incremented vehicle odometer.
 */
export async function createCompanyTrip(trip: TripRecord, uid: string): Promise<boolean> {
  if (
    !uid || trip.driverId !== uid || !trip.companyCode || !trip.id ||
    !trip.signature || !Number.isFinite(trip.distanceKm) ||
    trip.distanceKm < 0 || trip.distanceKm > 100000
  ) {
    throw new Error("Sefer kullanıcı, şirket veya ölçüm bilgileriyle eşleşmiyor.");
  }

  const session = DataModeGuard.getContext();
  if (
    !DataModeGuard.isLiveMode() ||
    session.uid !== uid ||
    session.role !== "driver" ||
    session.companyCode !== trip.companyCode
  ) {
    throw new Error("[SEFERI_GUARD] Sefer kaydı yalnızca aynı şirkete bağlı doğrulanmış canlı sürücü oturumundan oluşturulabilir.");
  }
  DataModeGuard.assertSafeFirestoreWrite("trips", { companyCode: trip.companyCode });

  const tripRef = doc(db, "trips", trip.id);
  const vehicleRef = doc(db, "vehicles", trip.vehicleId);
  const record = removeUndefined(trip) as Record<string, unknown>;
  delete record.preTripPhoto;
  delete record.postTripPhoto;

  return runTransaction(db, async (transaction) => {
    const existingTrip = await transaction.get(tripRef);
    if (existingTrip.exists()) {
      const existing = existingTrip.data();
      if (
        existing.driverId === uid &&
        existing.companyCode === trip.companyCode &&
        existing.signature === trip.signature
      ) return false;
      throw new Error("Bu sefer kimliği başka bir kayıtla kullanılmış. Mevcut kayıt korundu.");
    }

    const vehicleSnapshot = await transaction.get(vehicleRef);
    if (!vehicleSnapshot.exists()) {
      throw new Error("Sefer aracı bulunamadı. Kayıt güvenli biçimde tamamlanmadı.");
    }
    const vehicle = vehicleSnapshot.data();
    if (vehicle.companyCode !== trip.companyCode) {
      throw new Error("Sefer aracı seçili şirketle eşleşmiyor. Kayıt durduruldu.");
    }
    const currentOdometer = vehicle.odometerKm;
    if (typeof currentOdometer !== "number" || !Number.isFinite(currentOdometer) || currentOdometer < 0) {
      throw new Error("Araç kilometre bilgisi geçersiz. Sefer kaydı tamamlanmadı.");
    }

    transaction.set(tripRef, { ...record, createdAt: serverTimestamp() });
    transaction.update(vehicleRef, {
      status: "idle",
      odometerKm: currentOdometer + Math.round(trip.distanceKm),
    });
    return true;
  });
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

registerOfflineTripSyncHandler(async (trip, uid) => {
  await createCompanyTrip(trip, uid);
});
