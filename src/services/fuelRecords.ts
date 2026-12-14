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

export type FuelRecord = {
  id: string;
  vehicleId: string;
  plate: string;
  date: string;
  liters: number;
  cost: number;
  odometer: number;
  fullTank: boolean;
};

function mapFuelRecord(id: string, data: Record<string, unknown>): FuelRecord | null {
  if (
    typeof data.vehicleId !== 'string' || !data.vehicleId || data.vehicleId.length > 128 ||
    typeof data.plate !== 'string' || !data.plate || data.plate.length > 24 ||
    typeof data.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
    typeof data.liters !== 'number' || !Number.isFinite(data.liters) || data.liters <= 0 ||
    typeof data.cost !== 'number' || !Number.isFinite(data.cost) || data.cost < 0 ||
    typeof data.odometer !== 'number' || !Number.isFinite(data.odometer) || data.odometer < 0 ||
    typeof data.fullTank !== 'boolean'
  ) return null;

  return {
    id,
    vehicleId: data.vehicleId,
    plate: data.plate,
    date: data.date,
    liters: data.liters,
    cost: data.cost,
    odometer: data.odometer,
    fullTank: data.fullTank,
  };
}

export function watchCompanyFuelRecords(
  companyCode: string,
  onRecords: (records: FuelRecord[]) => void,
  onError: (error: Error) => void,
) {
  const recordsQuery = query(
    collection(db, 'companies', companyCode, 'fuelRecords'),
    orderBy('createdAt', 'desc'),
    limit(200),
  );

  return onSnapshot(
    recordsQuery,
    (snapshot) => {
      const records = snapshot.docs
        .map((item) => mapFuelRecord(item.id, item.data()))
        .filter((item): item is FuelRecord => item !== null);
      onRecords(records);
    },
    (error) => onError(error),
  );
}

export async function createCompanyFuelRecord(
  companyCode: string,
  uid: string,
  record: Omit<FuelRecord, 'id'>,
) {
  if (!companyCode || !uid) throw new Error('Şirket ve kullanıcı bilgisi gerekli.');
  const context = DataModeGuard.getContext();
  if (
    !DataModeGuard.isLiveMode() ||
    context.uid !== uid ||
    context.companyCode !== companyCode ||
    !['manager', 'admin'].includes(context.role ?? '')
  ) {
    throw new Error('[SEFERI_GUARD] fuelRecords: yetkisiz veya geçersiz canlı oturum.');
  }
  const safeRecord = DataModeGuard.assertSafeFirestoreWrite(
    'fuelRecords',
    { ...record, companyCode, createdBy: uid },
  );
  await addDoc(collection(db, 'companies', companyCode, 'fuelRecords'), {
    ...safeRecord,
    createdAt: serverTimestamp(),
  });
}
