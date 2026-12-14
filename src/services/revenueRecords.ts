import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  doc,
} from 'firebase/firestore';

import { db } from '../../firebase';
import { DataModeGuard } from './dataModeGuard';

export type RevenueRecord = {
  id: string;
  tripId: string;
  vehicleId: string;
  plate: string;
  routeLabel: string;
  customerName: string;
  invoiceNo: string;
  issueDate: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  note: string;
};

function mapRevenueRecord(id: string, data: Record<string, unknown>): RevenueRecord | null {
  if (
    typeof data.tripId !== 'string' || !data.tripId || data.tripId.length > 128 ||
    typeof data.vehicleId !== 'string' || !data.vehicleId || data.vehicleId.length > 128 ||
    typeof data.plate !== 'string' || !data.plate || data.plate.length > 24 ||
    typeof data.routeLabel !== 'string' || data.routeLabel.length > 324 ||
    typeof data.customerName !== 'string' || !data.customerName || data.customerName.length > 120 ||
    typeof data.invoiceNo !== 'string' || !data.invoiceNo || data.invoiceNo.length > 64 ||
    typeof data.issueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.issueDate) ||
    typeof data.dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.dueDate) ||
    typeof data.amount !== 'number' || !Number.isFinite(data.amount) || data.amount <= 0 ||
    typeof data.paidAmount !== 'number' || !Number.isFinite(data.paidAmount) || data.paidAmount < 0 || data.paidAmount > data.amount ||
    typeof data.note !== 'string' || data.note.length > 1000
  ) return null;
  return {
    id, tripId: data.tripId, vehicleId: data.vehicleId, plate: data.plate,
    routeLabel: data.routeLabel, customerName: data.customerName, invoiceNo: data.invoiceNo,
    issueDate: data.issueDate, dueDate: data.dueDate, amount: data.amount,
    paidAmount: data.paidAmount, note: data.note,
  };
}

export function watchCompanyRevenueRecords(
  companyCode: string,
  onRecords: (records: RevenueRecord[]) => void,
  onError: (error: Error) => void,
) {
  const recordsQuery = query(
    collection(db, 'companies', companyCode, 'revenueRecords'),
    orderBy('createdAt', 'desc'),
    limit(200),
  );
  return onSnapshot(recordsQuery, (snapshot) => {
    const records = snapshot.docs
      .map((item) => mapRevenueRecord(item.id, item.data()))
      .filter((item): item is RevenueRecord => item !== null);
    onRecords(records);
  }, onError);
}

export async function createCompanyRevenueRecord(
  companyCode: string,
  uid: string,
  record: Omit<RevenueRecord, 'id'>,
) {
  if (!companyCode || !uid) throw new Error('Şirket ve kullanıcı bilgisi gerekli.');
  if (!record.tripId || !record.vehicleId || !record.customerName.trim() || !record.invoiceNo.trim()) {
    throw new Error('Sefer, araç, müşteri ve fatura bilgileri gerekli.');
  }
  if (!Number.isFinite(record.amount) || record.amount <= 0 || record.amount > 1000000000) {
    throw new Error('Fatura tutarı geçersiz.');
  }
  const context = DataModeGuard.getContext();
  if (
    !DataModeGuard.isLiveMode() ||
    context.uid !== uid ||
    context.companyCode !== companyCode ||
    !['manager', 'admin'].includes(context.role ?? '')
  ) {
    throw new Error('[SEFERI_GUARD] revenueRecords: yetkisiz veya geçersiz canlı oturum.');
  }
  const safeRecord = DataModeGuard.assertSafeFirestoreWrite(
    'revenueRecords',
    { ...record, companyCode, createdBy: uid },
  );
  await addDoc(collection(db, 'companies', companyCode, 'revenueRecords'), {
    ...safeRecord,
    createdAt: serverTimestamp(),
  });
}

export async function updateCompanyRevenuePaidAmount(
  companyCode: string,
  recordId: string,
  uid: string,
  paidAmount: number,
) {
  if (!companyCode || !recordId || !uid || !Number.isFinite(paidAmount) || paidAmount < 0) {
    throw new Error('Tahsilat bilgisi geçersiz.');
  }
  const context = DataModeGuard.getContext();
  if (
    !DataModeGuard.isLiveMode() ||
    context.uid !== uid ||
    context.companyCode !== companyCode ||
    !['manager', 'admin'].includes(context.role ?? '')
  ) {
    throw new Error('[SEFERI_GUARD] revenueRecords: yetkisiz veya geçersiz canlı oturum.');
  }
  DataModeGuard.assertSafeFirestoreWrite('revenueRecords', {
    companyCode,
    paymentUpdatedBy: uid,
    paidAmount,
  });
  await updateDoc(doc(db, 'companies', companyCode, 'revenueRecords', recordId), {
    paidAmount,
    paymentUpdatedBy: uid,
    paymentUpdatedAt: serverTimestamp(),
  });
}
