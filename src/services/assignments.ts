import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

import { db } from '../../firebase';
import type { TripAssignment } from '../types';

function mapAssignment(id: string, data: Record<string, unknown>): TripAssignment | null {
  if (
    typeof data.companyCode !== 'string' || !data.companyCode.trim() || data.companyCode.length > 100 ||
    typeof data.driverId !== 'string' || !data.driverId.trim() || data.driverId.length > 128 ||
    typeof data.driverName !== 'string' || !data.driverName.trim() || data.driverName.length > 120 ||
    typeof data.vehicleId !== 'string' || !data.vehicleId.trim() || data.vehicleId.length > 128 ||
    typeof data.plate !== 'string' || !data.plate.trim() || data.plate.length > 24 ||
    typeof data.vehicleLabel !== 'string' || !data.vehicleLabel.trim() || data.vehicleLabel.length > 160 ||
    typeof data.routeFrom !== 'string' || !data.routeFrom.trim() || data.routeFrom.length > 200 ||
    typeof data.routeTo !== 'string' || !data.routeTo.trim() || data.routeTo.length > 200 ||
    typeof data.plannedAt !== 'string' || !Number.isFinite(Date.parse(data.plannedAt)) ||
    typeof data.createdAt !== 'string' || !Number.isFinite(Date.parse(data.createdAt)) ||
    (data.note !== undefined && (typeof data.note !== 'string' || data.note.length > 2000)) ||
    !['assigned', 'completed'].includes(String(data.status))
  ) return null;

  return {
    id,
    companyCode: data.companyCode,
    driverId: data.driverId,
    driverName: data.driverName,
    vehicleId: data.vehicleId,
    plate: data.plate,
    vehicleLabel: data.vehicleLabel,
    routeFrom: data.routeFrom,
    routeTo: data.routeTo,
    plannedAt: data.plannedAt,
    note: typeof data.note === 'string' ? data.note : undefined,
    status: data.status as TripAssignment['status'],
    createdAt: data.createdAt,
  };
}

export function watchCompanyAssignments(
  companyCode: string,
  uid: string,
  role: 'driver' | 'manager',
  onAssignments: (assignments: TripAssignment[]) => void,
  onError: (error: Error) => void,
) {
  const assignments = collection(db, 'companies', companyCode, 'assignments');
  const assignmentQuery = role === 'manager'
    ? query(assignments)
    : query(assignments, where('driverId', '==', uid));
  return onSnapshot(
    assignmentQuery,
    (snapshot) => {
      const records = snapshot.docs
        .map((item) => mapAssignment(item.id, item.data()))
        .filter((item): item is TripAssignment => item !== null);
      onAssignments(records.sort((left, right) => right.plannedAt.localeCompare(left.plannedAt)));
    },
    onError,
  );
}

export async function createCompanyAssignment(assignment: TripAssignment) {
  const assignmentRef = doc(db, 'companies', assignment.companyCode, 'assignments', assignment.id);
  const vehicleRef = doc(db, 'vehicles', assignment.vehicleId);
  const driverRef = doc(db, 'users', assignment.driverId);
  const assignmentsRef = collection(db, 'companies', assignment.companyCode, 'assignments');
  const vehicleLockRef = doc(db, 'companies', assignment.companyCode, 'assignmentLocks', `vehicle_${assignment.vehicleId}`);
  const driverLockRef = doc(db, 'companies', assignment.companyCode, 'assignmentLocks', `driver_${assignment.driverId}`);

  await runTransaction(db, async (transaction) => {
    const [
      assignmentSnap, vehicleLock, driverLock, vehicleSnap, driverSnap,
      activeDriverAssignments, activeVehicleAssignments,
    ] = await Promise.all([
      transaction.get(assignmentRef),
      transaction.get(vehicleLockRef),
      transaction.get(driverLockRef),
      transaction.get(vehicleRef),
      transaction.get(driverRef),
      transaction.get(query(assignmentsRef, where('driverId', '==', assignment.driverId))),
      transaction.get(query(assignmentsRef, where('vehicleId', '==', assignment.vehicleId))),
    ]);

    if (assignmentSnap.exists()) throw new Error('Bu sefer ataması zaten mevcut.');
    if (activeDriverAssignments.docs.some((item) => item.data().status === 'assigned')) {
      throw new Error('Bu sürücünün mevcut bir bekleyen seferi var. Önce onu tamamlayın.');
    }
    if (activeVehicleAssignments.docs.some((item) => item.data().status === 'assigned')) {
      throw new Error('Bu aracın mevcut bir bekleyen seferi var. Önce onu tamamlayın.');
    }
    if (vehicleLock.exists()) throw new Error('Bu araç için başka bir bekleyen sefer bulunuyor.');
    if (driverLock.exists()) throw new Error('Bu sürücünün başka bir bekleyen seferi bulunuyor.');
    if (!vehicleSnap.exists() || !driverSnap.exists()) throw new Error('Araç veya sürücü kaydı bulunamadı.');

    const vehicle = vehicleSnap.data();
    const driver = driverSnap.data();
    if (
      vehicle.companyCode !== assignment.companyCode ||
      vehicle.driverId !== assignment.driverId ||
      vehicle.status !== 'idle' ||
      vehicle.plate !== assignment.plate ||
      driver.companyCode !== assignment.companyCode ||
      driver.role !== 'driver' ||
      driver.accountStatus !== 'active' ||
      driver.name !== assignment.driverName
    ) {
      throw new Error('Araç veya sürücü artık bu atama için uygun değil. Listeyi yenileyin.');
    }

    transaction.set(assignmentRef, assignment);
    const lock = {
      assignmentId: assignment.id,
      companyCode: assignment.companyCode,
      driverId: assignment.driverId,
      vehicleId: assignment.vehicleId,
    };
    transaction.set(vehicleLockRef, lock);
    transaction.set(driverLockRef, lock);
  });
}

export async function completeCompanyAssignment(companyCode: string, assignmentId: string) {
  const assignmentRef = doc(db, 'companies', companyCode, 'assignments', assignmentId);

  await runTransaction(db, async (transaction) => {
    const assignmentSnap = await transaction.get(assignmentRef);
    if (!assignmentSnap.exists()) throw new Error('Sefer ataması bulunamadı.');
    const assignment = assignmentSnap.data();
    if (assignment.companyCode !== companyCode) throw new Error('Sefer ataması şirketle eşleşmiyor.');
    const alreadyCompleted = assignment.status === 'completed';
    if (!alreadyCompleted && assignment.status !== 'assigned') {
      throw new Error('Sefer ataması tamamlanabilir durumda değil.');
    }

    const vehicleLockRef = doc(db, 'companies', companyCode, 'assignmentLocks', `vehicle_${assignment.vehicleId}`);
    const driverLockRef = doc(db, 'companies', companyCode, 'assignmentLocks', `driver_${assignment.driverId}`);
    const [vehicleLock, driverLock] = await Promise.all([
      transaction.get(vehicleLockRef),
      transaction.get(driverLockRef),
    ]);
    if (
      (vehicleLock.exists() && vehicleLock.data().assignmentId !== assignmentId) ||
      (driverLock.exists() && driverLock.data().assignmentId !== assignmentId)
    ) {
      throw new Error('Atama kilitleri başka bir seferle eşleşiyor. Durum değiştirilmedi.');
    }

    if (!alreadyCompleted) transaction.update(assignmentRef, { status: 'completed' });
    if (vehicleLock.exists() && vehicleLock.data().assignmentId === assignmentId) {
      transaction.delete(vehicleLockRef);
    }
    if (driverLock.exists() && driverLock.data().assignmentId === assignmentId) {
      transaction.delete(driverLockRef);
    }
  });
}
