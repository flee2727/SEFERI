import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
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

/**
 * Atomically creates a trip and applies its odometer increment exactly once.
 * A stable trip ID makes retries idempotent; transaction rollback prevents a
 * partially saved trip with a separately incremented vehicle odometer.
 */
export async function createCompanyTrip(trip: TripRecord, uid: string): Promise<{ created: boolean; completedAssignmentId?: string }> {
  if (
    !uid || trip.driverId !== uid || !trip.companyCode.trim() ||
    !trip.id?.trim() || !trip.vehicleId?.trim() || !trip.signature?.trim() ||
    !Number.isFinite(trip.distanceKm) ||
    trip.distanceKm < 0 || trip.distanceKm > 100000
  ) {
    throw new Error("Sefer kullanıcı, şirket, araç veya ölçüm bilgileriyle eşleşmiyor.");
  }

  const tripRef = doc(db, "trips", trip.id);
  const vehicleRef = doc(db, "vehicles", trip.vehicleId);
  const record = removeUndefined(trip) as Record<string, unknown>;
  delete record.preTripPhoto;
  delete record.postTripPhoto;

  try {
    // Do not pre-read tripRef: Firestore rules intentionally allow drivers to
    // read only their existing company trips, not a not-yet-created document.
    // The create-only trip rule rejects a duplicate set, rolling back the whole
    // transaction (including the odometer update).
    return await runTransaction(db, async (transaction) => {
    const vehicleSnapshot = await transaction.get(vehicleRef);
    const vehicleLockRef = doc(db, "companies", trip.companyCode, "assignmentLocks", `vehicle_${trip.vehicleId}`);
    const vehicleLockSnapshot = await transaction.get(vehicleLockRef);
    let assignmentRef: ReturnType<typeof doc> | null = null;
    let assignmentSnapshot: Awaited<ReturnType<typeof transaction.get>> | null = null;
    let driverLockRef: ReturnType<typeof doc> | null = null;
    let driverLockSnapshot: Awaited<ReturnType<typeof transaction.get>> | null = null;

    if (vehicleLockSnapshot.exists()) {
      const lock = vehicleLockSnapshot.data();
      if (lock.companyCode !== trip.companyCode || lock.vehicleId !== trip.vehicleId || lock.driverId !== uid || typeof lock.assignmentId !== "string") {
        throw new Error("Araçta başka bir sürücüye ait etkin sefer kilidi var. Kayıt durduruldu.");
      }
      assignmentRef = doc(db, "companies", trip.companyCode, "assignments", lock.assignmentId);
      driverLockRef = doc(db, "companies", trip.companyCode, "assignmentLocks", `driver_${uid}`);
      [assignmentSnapshot, driverLockSnapshot] = await Promise.all([
        transaction.get(assignmentRef),
        transaction.get(driverLockRef),
      ]);
      if (
        !assignmentSnapshot.exists() ||
        assignmentSnapshot.data().status !== "assigned" ||
        assignmentSnapshot.data().driverId !== uid ||
        assignmentSnapshot.data().vehicleId !== trip.vehicleId ||
        !driverLockSnapshot.exists() ||
        driverLockSnapshot.data().assignmentId !== lock.assignmentId
      ) {
        throw new Error("Sefer ataması tutarsız. Kilitler doğrulanamadığı için kayıt durduruldu.");
      }
    }

    if (!vehicleSnapshot.exists()) {
      throw new Error("Sefer aracı bulunamadı. Kayıt güvenli biçimde tamamlanmadı.");
    }
    const vehicle = vehicleSnapshot.data();
    if (vehicle.companyCode !== trip.companyCode) {
      throw new Error("Sefer aracı seçili şirketle eşleşmiyor. Kayıt durduruldu.");
    }
    if (vehicle.driverId !== uid) {
      throw new Error("Bu araç artık sürücüye atanmış değil. Araç atamasını yenileyip tekrar deneyin.");
    }
    if (vehicle.status === "maintenance") {
      throw new Error("Araç bakımda görünüyor. Bakım durumu kaldırılmadan sefer kaydedilemez.");
    }

    const currentOdometer = vehicle.odometerKm;
    if (
      typeof currentOdometer !== "number" ||
      !Number.isSafeInteger(currentOdometer) ||
      currentOdometer < 0
    ) {
      throw new Error("Araç kilometre bilgisi geçersiz. Sefer kaydı tamamlanmadı.");
    }
    const nextOdometer = currentOdometer + Math.round(trip.distanceKm);
    if (!Number.isSafeInteger(nextOdometer) || nextOdometer - currentOdometer > 100000) {
      throw new Error("Sefer mesafesi araç kilometre sınırını aşıyor. Kayıt güvenlik nedeniyle durduruldu.");
    }

    transaction.set(tripRef, { ...record, createdAt: serverTimestamp() });
    transaction.update(vehicleRef, {
      status: "idle",
      odometerKm: nextOdometer,
    });
    if (assignmentRef && assignmentSnapshot?.exists() && driverLockRef && driverLockSnapshot?.exists()) {
      transaction.update(assignmentRef, { status: "completed" });
      transaction.delete(vehicleLockRef);
      transaction.delete(driverLockRef);
    }
    return { created: true, completedAssignmentId: assignmentSnapshot?.exists() ? assignmentRef?.id : undefined };
    });
  } catch (writeError) {
    // A retry after a lost acknowledgement may encounter the already-created
    // trip. Read it only after the failed create attempt, when the document
    // exists and the driver's own-trip read rule can authorize the lookup.
    try {
      const existingTrip = await getDoc(tripRef);
      const existing = existingTrip.data();
      if (
        existingTrip.exists() &&
        existing?.driverId === uid &&
        existing.companyCode === trip.companyCode &&
        existing.signature === trip.signature
      ) return { created: false };
    } catch {
      // Keep the original transaction error (permission, network, or validation).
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
