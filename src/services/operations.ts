import type { Vehicle } from '../types';

export type FuelEstimate = {
  distanceKm: number;
  consumptionLPer100Km: number;
  liters: number;
  cost: number;
  carbonKg: number;
};

export type MaintenanceReminder = {
  key: 'maintenance' | 'inspection' | 'insurance';
  dueDate: string;
  daysRemaining: number;
  overdue: boolean;
};

export type TemperatureStatus = 'normal' | 'low' | 'high' | 'invalid';

/** Estimate diesel use and tailpipe CO2; this is an estimate, not an official UTTS reading. */
export function estimateDieselAndCarbon(
  distanceKm: number,
  consumptionLPer100Km: number,
  pricePerLiter: number,
  emissionFactorKgPerLiter = 2.68,
): FuelEstimate {
  const values = [distanceKm, consumptionLPer100Km, pricePerLiter, emissionFactorKgPerLiter];
  if (values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error('Yakıt hesaplaması için negatif olmayan geçerli sayılar gerekli.');
  }
  const liters = distanceKm * consumptionLPer100Km / 100;
  const cost = liters * pricePerLiter;
  const carbonKg = liters * emissionFactorKgPerLiter;
  if (![liters, cost, carbonKg].every(Number.isFinite)) {
    throw new Error('Yakıt hesaplama sonucu güvenli sayı aralığının dışında.');
  }
  return {
    distanceKm,
    consumptionLPer100Km,
    liters: Number(liters.toFixed(2)),
    cost: Number(cost.toFixed(2)),
    carbonKg: Number(carbonKg.toFixed(2)),
  };
}

/** Return dated vehicle reminders in chronological order; invalid dates are omitted. */
export function getVehicleMaintenanceReminders(
  vehicle: Pick<Vehicle, 'maintenanceDue' | 'inspectionDue' | 'insuranceDue'>,
  now = Date.now(),
): MaintenanceReminder[] {
  const fields: Array<[MaintenanceReminder['key'], string]> = [
    ['maintenance', vehicle.maintenanceDue],
    ['inspection', vehicle.inspectionDue],
    ['insurance', vehicle.insuranceDue],
  ];
  return fields.flatMap(([key, dueDate]) => {
    const due = Date.parse(dueDate);
    if (!dueDate || !Number.isFinite(due)) return [];
    const daysRemaining = Math.ceil((due - now) / 86_400_000);
    return [{ key, dueDate, daysRemaining, overdue: daysRemaining < 0 }];
  }).sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/** Evaluate a cold-chain reading against the shipment's configured limits. */
export function evaluateTemperature(
  temperatureC: number,
  minimumC: number,
  maximumC: number,
): TemperatureStatus {
  if (
    ![temperatureC, minimumC, maximumC].every(Number.isFinite) ||
    minimumC > maximumC
  ) return 'invalid';
  if (temperatureC < minimumC) return 'low';
  if (temperatureC > maximumC) return 'high';
  return 'normal';
}

/** A seal is verified only when an expected non-empty seal number matches exactly. */
export function verifyTrailerSeal(expectedSeal: string, observedSeal: string): boolean {
  const expected = expectedSeal.trim();
  const observed = observedSeal.trim();
  return expected.length > 0 && observed.length > 0 && expected === observed;
}
