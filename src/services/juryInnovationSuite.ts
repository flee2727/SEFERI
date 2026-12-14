import { DataModeGuard } from './dataModeGuard';
import type { AppNotification, LiveDriver, TripRecord } from '../types';

export interface EsgImpactSummary {
  companyCode: string;
  periodLabel: string;
  baselineFuelLiters: number;
  actualFuelLiters: number;
  savedFuelLiters: number;
  savedFuelTry: number;
  preventedCo2Kg: number;
  equivalentTreesPlanted: number;
  ecoDrivingBonusPercent: number;
  isEstimate: true;
}

const DIESEL_CO2_KG_PER_LITER = 2.68;
const TREE_ANNUAL_CO2_ABSORPTION_KG = 21.77;
const BASELINE_LITERS_PER_100_KM = 34;

export class EsgSustainabilityEngine {
  static calculateImpact(params: {
    companyCode: string;
    periodLabel: string;
    totalDistanceKm: number;
    actualFuelLiters: number;
    averageFuelPriceTry: number;
    fleetSafetyScore: number;
  }): EsgImpactSummary {
    const distance = Math.max(0, Number(params.totalDistanceKm) || 0);
    const actualLiters = Math.max(0, Number(params.actualFuelLiters) || 0);
    const fuelPrice = Math.max(0, Number(params.averageFuelPriceTry) || 0);
    const baselineLiters = (distance / 100) * BASELINE_LITERS_PER_100_KM;
    // Do not add a second safety bonus: that would count the same saved fuel twice.
    const savedFuelLiters = Number(Math.max(0, baselineLiters - actualLiters).toFixed(1));
    const savedFuelTry = Math.round(savedFuelLiters * fuelPrice);
    const preventedCo2Kg = Number((savedFuelLiters * DIESEL_CO2_KG_PER_LITER).toFixed(1));
    return {
      companyCode: params.companyCode,
      periodLabel: params.periodLabel,
      baselineFuelLiters: Number(baselineLiters.toFixed(1)),
      actualFuelLiters: Number(actualLiters.toFixed(1)),
      savedFuelLiters,
      savedFuelTry,
      preventedCo2Kg,
      equivalentTreesPlanted: Math.round(preventedCo2Kg / TREE_ANNUAL_CO2_ABSORPTION_KG),
      ecoDrivingBonusPercent: Math.max(0, Math.min(100, Number(params.fleetSafetyScore) || 0)) > 70
        ? Number((Math.min(0.14, (((params.fleetSafetyScore || 0) - 70) / 30) * 0.14) * 100).toFixed(1))
        : 0,
      isEstimate: true,
    };
  }
}

export interface JuryDemoVehicleFrame {
  vehicleId: string;
  plate: string;
  driverName: string;
  route: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  temperatureCelsius?: number;
  safetyScore: number;
  statusText: string;
}

export class JuryLiveDemoSimulator {
  private static timer: ReturnType<typeof setInterval> | null = null;
  private static stepIndex = 0;
  private static alertSent = false;

  static isRunning() { return this.timer !== null; }

  static startSimulation(
    onTick: (vehicles: JuryDemoVehicleFrame[]) => void,
    onAlert?: (notification: AppNotification) => void,
  ) {
    if (DataModeGuard.isLiveMode()) {
      throw new Error('[JURY_DEMO] Canlı şirket oturumunda demo simülasyonu çalıştırılamaz.');
    }
    this.stopSimulation();
    this.stepIndex = 0;
    this.alertSent = false;
    const emitFrame = () => {
      if (DataModeGuard.isLiveMode()) {
        this.stopSimulation();
        return;
      }
      const t = this.stepIndex;
      const coldTemp = t >= 2 ? 9.4 : 4.2;
      const frames: JuryDemoVehicleFrame[] = [
        { vehicleId: 'demo_v1', plate: '27 SFR 001', driverName: 'Mehmet Yılmaz', route: 'Gaziantep → İstanbul (Frigo)', latitude: 37.0662 + t * 0.0018, longitude: 37.3833 - t * 0.0024, speedKmh: 84, temperatureCelsius: coldTemp, safetyScore: 94, statusText: coldTemp > 8 ? 'Soğuk Zincir Uyarısı (+9.4°C)' : 'Optimal Seyir' },
        { vehicleId: 'demo_v2', plate: '34 SFR 027', driverName: 'Ahmet Kaya', route: 'Ankara → İzmir', latitude: 39.9334 - t * 0.0011, longitude: 32.8597 - t * 0.0029, speedKmh: 79, safetyScore: 89, statusText: 'Zamanında İlerliyor' },
        { vehicleId: 'demo_v3', plate: '06 SFR 104', driverName: 'Mustafa Demir', route: 'Mersin Liman → Konya', latitude: 36.8121 + t * 0.0015, longitude: 34.6415 - t * 0.0014, speedKmh: 72, safetyScore: 96, statusText: 'Ekonomik Sürüş Lideri' },
      ];
      onTick(frames);
      if (t === 2 && !this.alertSent) {
        this.alertSent = true;
        onAlert?.({
          id: 'jury-cold-chain-demo',
          kind: 'coldchain',
          title: '27 SFR 001 – Soğuk Zincir Simülasyon Uyarısı',
          body: 'Demo senaryosunda dorse sıcaklığı +9.4°C olarak gösteriliyor. Bu gerçek araç telemetrisi değildir.',
          createdAt: new Date().toISOString(),
          read: false,
          severity: 'danger',
        });
      }
      this.stepIndex += 1;
    };
    emitFrame();
    this.timer = setInterval(emitFrame, 3500);
  }

  static stopSimulation() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

export interface QuickAssistantPrompt { id: string; label: string; question: string; }

export class JuryExecutiveAssistant {
  static getQuickPrompts(): QuickAssistantPrompt[] {
    return [
      { id: 'qp_fuel', label: 'En Çok Yakıt Harcayan Araç', question: 'Bu ay 100 km başına en çok yakıt harcayan aracım hangisi ve ne kadar tasarruf edebiliriz?' },
      { id: 'qp_maint', label: 'Yaklaşan Bakım & Muayeneler', question: 'Önümüzdeki 30 gün içinde muayenesi, sigortası veya periyodik bakımı gelen araçları listele.' },
      { id: 'qp_safety', label: 'Filo Güvenlik Puanı', question: 'Şirketimizin bu haftaki ortalama güvenli sürüş puanı kaç ve hangi sürücüye koçluk öneriliyor?' },
      { id: 'qp_esg', label: 'Karbon & Yakıt Tasarruf Özeti', question: 'Bu ay ekonomik sürüş sayesinde kaç TL yakıt tasarrufu ve kaç kg CO2 azaltımı sağladık?' },
    ];
  }
}

export interface SosIncidentReport {
  incidentId: string;
  companyCode: string;
  vehicleId: string;
  plate: string;
  driverId: string;
  driverName: string;
  incidentType: 'accident' | 'breakdown' | 'medical' | 'security_seal';
  latitude: number;
  longitude: number;
  speedAtTriggerKmh: number;
  notes?: string;
  createdAtIso: string;
}

export class EmergencySosDispatcher {
  static async triggerSosIncident(
    input: Omit<SosIncidentReport, 'incidentId' | 'createdAtIso'>,
    publish: (notification: AppNotification) => void,
  ): Promise<SosIncidentReport> {
    if (!input.driverId || !input.companyCode || !Number.isFinite(input.latitude) ||
      !Number.isFinite(input.longitude) || input.latitude < -90 || input.latitude > 90 ||
      input.longitude < -180 || input.longitude > 180) {
      throw new Error('SOS için sürücü, şirket ve geçerli GPS konumu gerekli.');
    }
    const session = DataModeGuard.getContext();
    if (session.uid && (session.uid !== input.driverId || session.companyCode !== input.companyCode)) {
      throw new Error('[SEFERI_GUARD] SOS oturumu ile sürücü/şirket bilgisi eşleşmiyor.');
    }
    const report: SosIncidentReport = { ...input, incidentId: `SOS_${Date.now()}`, createdAtIso: new Date().toISOString() };
    const labels = { accident: 'Kaza', breakdown: 'Araç arızası', medical: 'Sağlık acil durumu', security_seal: 'Dorse mühür/güvenlik' };
    publish({
      id: report.incidentId,
      kind: 'system',
      title: `ACİL SOS • ${input.plate} • ${labels[input.incidentType]}`,
      body: `Sürücü: ${input.driverName}. Hız: ${Math.round(input.speedAtTriggerKmh)} km/s. GPS: ${input.latitude.toFixed(5)}, ${input.longitude.toFixed(5)}. ${input.notes ?? ''}`.slice(0, 1900),
      createdAt: report.createdAtIso,
      read: false,
      severity: 'danger',
    });
    return report;
  }
}

export interface DigitalDeliveryProof {
  proofId: string;
  tripId: string;
  companyCode: string;
  plate: string;
  driverName: string;
  receiverFullName: string;
  deliveryLatitude: number;
  deliveryLongitude: number;
  deliveredAtIso: string;
  sealVerified: boolean;
  verificationHash: string;
}

export class DigitalDeliveryProofService {
  static createDeliveryProof(params: {
    tripId: string;
    companyCode: string;
    plate: string;
    driverName: string;
    receiverFullName: string;
    deliveryLatitude: number;
    deliveryLongitude: number;
    deliveredAtIso?: string;
    signature: string;
    sealVerified: boolean;
  }): DigitalDeliveryProof {
    if (!params.tripId || !params.companyCode || !params.signature ||
      !Number.isFinite(params.deliveryLatitude) || params.deliveryLatitude < -90 || params.deliveryLatitude > 90 ||
      !Number.isFinite(params.deliveryLongitude) || params.deliveryLongitude < -180 || params.deliveryLongitude > 180) {
      throw new Error('Teslimat kanıtı için sefer imzası ve geçerli GPS koordinatı gerekli.');
    }
    const deliveredAtIso = params.deliveredAtIso ?? new Date().toISOString();
    const seed = [params.companyCode, params.tripId, params.plate, params.receiverFullName,
      deliveredAtIso, params.deliveryLatitude.toFixed(5), params.deliveryLongitude.toFixed(5), params.signature].join('|');
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) { hash ^= seed.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return {
      proofId: `POD_${params.tripId}`,
      tripId: params.tripId,
      companyCode: params.companyCode,
      plate: params.plate,
      driverName: params.driverName,
      receiverFullName: params.receiverFullName,
      deliveryLatitude: params.deliveryLatitude,
      deliveryLongitude: params.deliveryLongitude,
      deliveredAtIso,
      sealVerified: params.sealVerified,
      // FNV-1a display checksum only; the underlying TripRecord signature remains the app's existing seal.
      verificationHash: `SFR-POD-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`,
    };
  }
}

export function demoFramesToLiveDrivers(frames: JuryDemoVehicleFrame[]): LiveDriver[] {
  return frames.map((frame) => ({
    id: frame.vehicleId,
    name: frame.driverName,
    plate: frame.plate,
    vehicleLabel: 'Demo araç',
    latitude: frame.latitude,
    longitude: frame.longitude,
    speedKmh: frame.speedKmh,
    status: 'driving',
    route: frame.route,
    updatedAt: Date.now(),
    coldChain: frame.temperatureCelsius !== undefined,
    temperature: frame.temperatureCelsius,
    score: frame.safetyScore,
  }));
}

export function isDemoTrip(trip: TripRecord) {
  return trip.companyCode === 'DEMO' || trip.driverId.startsWith('usr_demo_');
}
