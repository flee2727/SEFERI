import {
  collection,
  doc,
  onSnapshot,
  query,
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
  await setDoc(
    doc(db, 'companies', assignment.companyCode, 'assignments', assignment.id),
    assignment,
  );
}

export async function completeCompanyAssignment(companyCode: string, assignmentId: string) {
  await updateDoc(
    doc(db, 'companies', companyCode, 'assignments', assignmentId),
    { status: 'completed' },
  );
}
