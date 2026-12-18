import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  doc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';

import { db } from '../../firebase';
import type { MaintenanceCategory, MaintenanceRecord, MaintenanceStatus } from '../types';

function mapMaintenanceRecord(id: string, data: Record<string, unknown>): MaintenanceRecord | null {
  const createdAt = data.createdAt as { toDate?: () => Date } | string | undefined;
  const updatedAt = data.updatedAt as { toDate?: () => Date } | string | undefined;
  const toIso = (value: typeof createdAt) => value && typeof value === 'object' && typeof value.toDate === 'function'
    ? value.toDate().toISOString()
    : typeof value === 'string' ? value : null;
  const created = toIso(createdAt);
  const updated = toIso(updatedAt);
  if (
    !created || !updated || typeof data.companyCode !== 'string' ||
    typeof data.vehicleId !== 'string' || typeof data.vehiclePlate !== 'string' ||
    typeof data.category !== 'string' || typeof data.title !== 'string' ||
    typeof data.status !== 'string' || typeof data.reportedBy !== 'string' ||
    typeof data.reportedByName !== 'string' || typeof data.createdBy !== 'string'
  ) return null;
  return {
    id, companyCode: data.companyCode, vehicleId: data.vehicleId,
    vehiclePlate: data.vehiclePlate, category: data.category as MaintenanceCategory,
    title: data.title, notes: typeof data.notes === 'string' ? data.notes : undefined,
    status: data.status as MaintenanceStatus,
    dueDate: typeof data.dueDate === 'string' ? data.dueDate : undefined,
    dueOdometerKm: typeof data.dueOdometerKm === 'number' ? data.dueOdometerKm : undefined,
    reportedBy: data.reportedBy, reportedByName: data.reportedByName,
    createdBy: data.createdBy, createdAt: created, updatedAt: updated,
    completedAt: typeof data.completedAt === 'string' ? data.completedAt : undefined,
    completionNotes: typeof data.completionNotes === 'string' ? data.completionNotes : undefined,
  };
}

export function watchVehicleMaintenance(
  companyCode: string,
  vehicleId: string,
  onRecords: (records: MaintenanceRecord[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, 'maintenanceRecords'),
      where('companyCode', '==', companyCode),
      where('vehicleId', '==', vehicleId),
      orderBy('createdAt', 'desc'),
    ),
    (snapshot) => {
      onRecords(snapshot.docs
        .map((item) => mapMaintenanceRecord(item.id, item.data()))
        .filter((item): item is MaintenanceRecord => item !== null));
    },
    onError,
  );
}

export async function reportVehicleIssue(input: {
  companyCode: string;
  vehicleId: string;
  vehiclePlate: string;
  category: MaintenanceCategory;
  title: string;
  notes?: string;
  reporterId: string;
  reporterName: string;
}) {
  const title = input.title.trim();
  const notes = input.notes?.trim();
  if (!input.companyCode || !input.vehicleId || !input.reporterId || title.length < 3 || title.length > 120) {
    throw new Error('Arıza bildirimi için geçerli araç, kullanıcı ve başlık gerekli.');
  }
  if (notes && notes.length > 1500) throw new Error('Açıklama en fazla 1500 karakter olabilir.');
  const record = await addDoc(collection(db, 'maintenanceRecords'), {
    companyCode: input.companyCode,
    vehicleId: input.vehicleId,
    vehiclePlate: input.vehiclePlate,
    category: input.category,
    title,
    ...(notes ? { notes } : {}),
    status: 'reported',
    reportedBy: input.reporterId,
    reportedByName: input.reporterName.slice(0, 100),
    createdBy: input.reporterId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return record.id;
}


export function watchCompanyMaintenance(
  companyCode: string,
  onRecords: (records: MaintenanceRecord[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, 'maintenanceRecords'),
      where('companyCode', '==', companyCode),
      orderBy('createdAt', 'desc'),
    ),
    (snapshot) => {
      onRecords(snapshot.docs
        .map((item) => mapMaintenanceRecord(item.id, item.data()))
        .filter((item): item is MaintenanceRecord => item !== null));
    },
    onError,
  );
}

export async function updateMaintenanceStatus(
  recordId: string,
  status: MaintenanceStatus,
  completionNotes?: string,
) {
  if (!recordId) throw new Error('Bakım kaydı bulunamadı.');
  const notes = completionNotes?.trim();
  if (notes && notes.length > 1500) throw new Error('Tamamlama notu en fazla 1500 karakter olabilir.');
  await updateDoc(doc(db, 'maintenanceRecords', recordId), {
    status,
    ...(status === 'completed' ? { completedAt: new Date().toISOString() } : {}),
    ...(notes ? { completionNotes: notes } : {}),
    updatedAt: serverTimestamp(),
  });
}
