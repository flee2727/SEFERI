import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';

import { db } from '../../firebase';
import type { FuelEntry } from '../types';

function mapFuelEntry(id: string, data: Record<string, unknown>): FuelEntry | null {
  const stamp = data.createdAt as { toDate?: () => Date } | string | undefined;
  const createdAt = stamp && typeof stamp === 'object' && typeof stamp.toDate === 'function'
    ? stamp.toDate().toISOString()
    : typeof stamp === 'string' ? stamp : null;
  if (
    !createdAt || typeof data.companyCode !== 'string' ||
    typeof data.vehicleId !== 'string' || typeof data.vehiclePlate !== 'string' ||
    typeof data.litres !== 'number' || typeof data.unitPrice !== 'number' ||
    typeof data.totalCost !== 'number' || typeof data.odometerKm !== 'number' ||
    typeof data.filledAt !== 'string' || typeof data.recordedBy !== 'string' ||
    typeof data.recordedByName !== 'string'
  ) return null;
  return {
    id, companyCode: data.companyCode, vehicleId: data.vehicleId,
    vehiclePlate: data.vehiclePlate, litres: data.litres,
    unitPrice: data.unitPrice, totalCost: data.totalCost,
    odometerKm: data.odometerKm, filledAt: data.filledAt,
    recordedBy: data.recordedBy, recordedByName: data.recordedByName,
    createdAt,
  };
}

export function watchCompanyFuelEntries(
  companyCode: string,
  onEntries: (entries: FuelEntry[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'fuelEntries'), where('companyCode', '==', companyCode), orderBy('filledAt', 'desc')),
    (snapshot) => onEntries(snapshot.docs
      .map((item) => mapFuelEntry(item.id, item.data()))
      .filter((item): item is FuelEntry => item !== null)),
    onError,
  );
}

export async function createCompanyFuelEntry(input: Omit<FuelEntry, 'id' | 'createdAt' | 'totalCost'>) {
  const litres = Number(input.litres);
  const unitPrice = Number(input.unitPrice);
  const odometerKm = Number(input.odometerKm);
  if (!input.companyCode || !input.vehicleId || !input.recordedBy || !input.vehiclePlate ||
      !Number.isFinite(litres) || litres <= 0 || litres > 2000 ||
      !Number.isFinite(unitPrice) || unitPrice <= 0 || unitPrice > 1000 ||
      !Number.isFinite(odometerKm) || odometerKm < 0 || odometerKm > 10000000 ||
      !input.filledAt || input.recordedByName.trim().length < 2) {
    throw new Error('Yakıt kaydı alanlarını kontrol edin.');
  }
  const totalCost = Math.round(litres * unitPrice * 100) / 100;
  const ref = await addDoc(collection(db, 'fuelEntries'), {
    ...input, litres, unitPrice, odometerKm, totalCost,
    recordedByName: input.recordedByName.trim().slice(0, 100),
    createdAt: serverTimestamp(),
  });
  return { id: ref.id, totalCost };
}
