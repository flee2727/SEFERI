import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';

import { db } from '../../firebase';
import type { Vehicle } from '../types';

const vehicleStatuses = new Set(['idle', 'active', 'maintenance']);

function mapVehicle(id: string, data: Record<string, unknown>): Vehicle | null {
  if (
    typeof data.plate !== 'string' || data.plate.trim().length === 0 || data.plate.length > 24 ||
    typeof data.brand !== 'string' || data.brand.trim().length === 0 ||
    typeof data.model !== 'string' || data.model.trim().length === 0 ||
    typeof data.type !== 'string' || data.type.trim().length === 0 ||
    typeof data.coldChain !== 'boolean' ||
    typeof data.odometerKm !== 'number' || !Number.isFinite(data.odometerKm) || data.odometerKm < 0 ||
    typeof data.fuelConsumption !== 'number' || !Number.isFinite(data.fuelConsumption) || data.fuelConsumption < 0 ||
    !vehicleStatuses.has(String(data.status)) ||
    typeof data.maintenanceDue !== 'string' || typeof data.inspectionDue !== 'string' ||
    typeof data.insuranceDue !== 'string' || typeof data.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(data.createdAt)) ||
    (data.driverId !== undefined && typeof data.driverId !== 'string') ||
    (data.driverName !== undefined && typeof data.driverName !== 'string')
  ) return null;

  return {
    id,
    plate: data.plate,
    brand: data.brand,
    model: data.model,
    type: data.type,
    driverId: typeof data.driverId === 'string' ? data.driverId : undefined,
    driverName: typeof data.driverName === 'string' ? data.driverName : undefined,
    coldChain: data.coldChain,
    odometerKm: data.odometerKm,
    status: data.status as Vehicle['status'],
    maintenanceDue: data.maintenanceDue,
    inspectionDue: data.inspectionDue,
    insuranceDue: data.insuranceDue,
    fuelConsumption: data.fuelConsumption,
    createdAt: data.createdAt,
  };
}

export function watchCompanyVehicles(
  companyCode: string,
  uid: string,
  role: 'driver' | 'manager',
  onVehicles: (vehicles: Vehicle[]) => void,
  onError: (error: Error) => void,
) {
  const constraints = role === 'manager'
    ? [where('companyCode', '==', companyCode)]
    : [where('companyCode', '==', companyCode), where('driverId', '==', uid)];
  return onSnapshot(
    query(collection(db, 'vehicles'), ...constraints),
    (snapshot) => {
      const vehicles = snapshot.docs
        .map((item) => mapVehicle(item.id, item.data()))
        .filter((item): item is Vehicle => item !== null);
      onVehicles(vehicles.sort((left, right) => left.plate.localeCompare(right.plate)));
    },
    onError,
  );
}

export function watchCompanyDrivers(
  companyCode: string,
  onDrivers: (drivers: { id: string; name: string; email: string }[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'users'),
      where('companyCode', '==', companyCode),
      where('role', '==', 'driver'),
      where('accountStatus', '==', 'active'),
    ),
    (snapshot) => {
      const drivers = snapshot.docs.flatMap((item) => {
        const data = item.data();
        return typeof data.name === 'string' && typeof data.email === 'string'
          ? [{ id: item.id, name: data.name, email: data.email }]
          : [];
      });
      onDrivers(drivers.sort((left, right) => left.name.localeCompare(right.name, 'tr-TR')));
    },
    onError,
  );
}

export async function createCompanyVehicle(vehicle: Vehicle, companyCode: string) {
  if (!companyCode || !vehicle.id) throw new Error('Araç için şirket ve kimlik bilgisi gerekli.');
  await setDoc(doc(db, 'vehicles', vehicle.id), { ...vehicle, companyCode });
}

export async function updateCompanyVehicleDriver(
  companyCode: string,
  vehicleId: string,
  driverId?: string,
  driverName?: string,
) {
  if (!companyCode || !vehicleId) throw new Error('Şirket ve araç bilgisi gerekli.');
  const vehicleRef = doc(db, 'vehicles', vehicleId);
  const lockRef = doc(db, 'companies', companyCode, 'assignmentLocks', `vehicle_${vehicleId}`);
  const driverLockRef = driverId
    ? doc(db, 'companies', companyCode, 'assignmentLocks', `driver_${driverId}`)
    : null;
  const driverRef = driverId ? doc(db, 'users', driverId) : null;

  await runTransaction(db, async (transaction) => {
    const vehicleSnapshot = await transaction.get(vehicleRef);
    const lockSnapshot = await transaction.get(lockRef);
    const currentDriverId = vehicleSnapshot.exists() && typeof vehicleSnapshot.data().driverId === 'string'
      ? vehicleSnapshot.data().driverId
      : undefined;
    const currentDriverLockRef = currentDriverId
      ? doc(db, 'companies', companyCode, 'assignmentLocks', `driver_${currentDriverId}`)
      : null;
    const [driverLockSnapshot, currentDriverLockSnapshot, driverSnapshot] = await Promise.all([
      driverLockRef ? transaction.get(driverLockRef) : Promise.resolve(null),
      currentDriverLockRef ? transaction.get(currentDriverLockRef) : Promise.resolve(null),
      driverRef ? transaction.get(driverRef) : Promise.resolve(null),
    ]);

    if (!vehicleSnapshot.exists() || vehicleSnapshot.data().companyCode !== companyCode) {
      throw new Error('Araç bu şirkete ait değil veya artık mevcut değil.');
    }
    if (lockSnapshot.exists()) {
      throw new Error('Bu aracın bekleyen sefer ataması var. Önce seferi tamamlayın.');
    }
    if (driverLockSnapshot?.exists()) {
      throw new Error('Bu sürücünün başka bir bekleyen sefer ataması var. Önce seferi tamamlayın.');
    }
    if (currentDriverId && currentDriverId !== driverId && currentDriverLockSnapshot?.exists()) {
      throw new Error('Mevcut sürücünün bekleyen sefer ataması var. Önce seferi tamamlayın.');
    }
    if (driverId) {
      if (
        !driverSnapshot?.exists() ||
        driverSnapshot.data().companyCode !== companyCode ||
        driverSnapshot.data().role !== 'driver' ||
        driverSnapshot.data().accountStatus !== 'active' ||
        driverSnapshot.data().name !== driverName
      ) {
        throw new Error('Seçilen sürücü bu şirket için etkin değil. Listeyi yenileyin.');
      }
    }

    transaction.update(vehicleRef, {
      driverId: driverId ?? deleteField(),
      driverName: driverName ?? deleteField(),
    });
  });
}

export async function completeCompanyVehicleTrip(
  vehicleId: string,
  distanceKm: number,
) {
  if (!vehicleId) return;
  const addedKm = Math.max(0, Math.min(100000, Math.round(distanceKm)));
  const vehicleRef = doc(db, 'vehicles', vehicleId);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(vehicleRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const currentOdometer = typeof data.odometerKm === 'number' ? data.odometerKm : 0;
    transaction.update(vehicleRef, {
      status: 'idle',
      odometerKm: currentOdometer + addedKm,
    });
  });
}
