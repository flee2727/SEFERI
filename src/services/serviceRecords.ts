import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';

import { db } from '../../firebase';
import { DataModeGuard } from './dataModeGuard';

export type ServiceRecord = {
  id: string;
  vehicleId: string;
  plate: string;
  title: string;
  provider: string;
  date: string;
  cost: number;
  odometer: number;
  note: string;
};

function mapServiceRecord(id: string, data: Record<string, unknown>): ServiceRecord | null {
  if (
    typeof data.vehicleId !== 'string' || !data.vehicleId || data.vehicleId.length > 128 ||
    typeof data.plate !== 'string' || !data.plate || data.plate.length > 24 ||
    typeof data.title !== 'string' || !data.title || data.title.length > 120 ||
    typeof data.provider !== 'string' || data.provider.length > 120 ||
    typeof data.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
    typeof data.cost !== 'number' || !Number.isFinite(data.cost) || data.cost < 0 ||
    typeof data.odometer !== 'number' || !Number.isFinite(data.odometer) || data.odometer < 0 ||
    typeof data.note !== 'string' || data.note.length > 1000
  ) return null;

  return {
    id,
    vehicleId: data.vehicleId,
    plate: data.plate,
    title: data.title,
    provider: data.provider,
    date: data.date,
    cost: data.cost,
    odometer: data.odometer,
    note: data.note,
  };
}

export function watchCompanyServiceRecords(
  companyCode: string,
  onRecords: (records: ServiceRecord[]) => void,
  onError: (error: Error) => void,
) {
  const recordsQuery = query(
    collection(db, 'companies', companyCode, 'serviceRecords'),
    orderBy('createdAt', 'desc'),
    limit(100),
  );

  return onSnapshot(
    recordsQuery,
    (snapshot) => {
      const records = snapshot.docs
        .map((item) => mapServiceRecord(item.id, item.data()))
        .filter((item): item is ServiceRecord => item !== null);
      onRecords(records);
    },
    (error) => onError(error),
  );
}

export async function createCompanyServiceRecord(
  companyCode: string,
  uid: string,
  record: Omit<ServiceRecord, 'id'>,
) {
  if (!companyCode || !uid) throw new Error('Şirket ve kullanıcı bilgisi gerekli.');
  const context = DataModeGuard.getContext();
  if (
    !DataModeGuard.isLiveMode() ||
    context.uid !== uid ||
    context.companyCode !== companyCode ||
    !['manager', 'admin'].includes(context.role ?? '')
  ) {
    throw new Error('[SEFERI_GUARD] serviceRecords: yetkisiz veya geçersiz canlı oturum.');
  }
  const safeRecord = DataModeGuard.assertSafeFirestoreWrite(
    'serviceRecords',
    { ...record, companyCode, createdBy: uid },
  );
  await addDoc(collection(db, 'companies', companyCode, 'serviceRecords'), {
    ...safeRecord,
    createdAt: serverTimestamp(),
  });
}
