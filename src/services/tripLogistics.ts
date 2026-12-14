/** SEFERÎ trip logistics calculations. Estimates are advisory, not a legal-compliance determination. */
export interface ColdChainReading { id: string; tripId: string; companyCode: string; timestamp: string; temperatureCelsius: number; humidityPercent?: number; minAllowedCelsius: number; maxAllowedCelsius: number; locationLabel?: string; }
export interface TrailerSealEvent { id: string; tripId: string; companyCode: string; timestamp: string; action: 'sealed' | 'door_opened' | 'door_closed' | 'seal_verified' | 'seal_broken'; sealNumber: string; expectedSealNumber?: string; actorName: string; isAuthorized: boolean; locationLabel?: string; notes?: string; }
export interface RouteWaypoint { latitude: number; longitude: number; speedKmh: number; timestamp: string; }
export interface TripLogisticsSnapshot { tripId: string; companyCode: string; plate: string; driverName: string; origin: string; destination: string; remainingDistanceKm: number; averageSpeedKmh: number; trafficMultiplier?: number; continuousDrivingMinutes: number; totalDrivingMinutesToday: number; totalRestMinutesToday: number; coldChainReadings?: ColdChainReading[]; sealEvents?: TrailerSealEvent[]; waypoints?: RouteWaypoint[]; }
export interface TripLogisticsEvaluation { tripId: string; etaIso: string; estimatedRemainingMinutes: number; requiredRestMinutesBeforeArrival: number; legalDrivingStatus: 'compliant' | 'rest_recommended_soon' | 'mandatory_rest_required'; remainingContinuousDrivingMinutes: number; coldChainStatus: 'not_applicable' | 'optimal' | 'breach_detected'; coldChainBreaches: ColdChainReading[]; sealIntegrityStatus: 'not_applicable' | 'verified' | 'security_alert'; unauthorizedSealEvents: TrailerSealEvent[]; routeSummary: { pointCount: number; maxRecordedSpeedKmh: number; avgRecordedSpeedKmh: number; }; }
const MAX_CONTINUOUS_DRIVING_MIN = 270;
const MANDATORY_BREAK_MIN = 45;
function finiteNonNegative(value: number, fallback = 0) { return Number.isFinite(value) ? Math.max(0, value) : fallback; }
export class TripLogisticsEngine {
  static evaluateTripLogistics(snapshot: TripLogisticsSnapshot, now = new Date()): TripLogisticsEvaluation {
    const continuous = finiteNonNegative(snapshot.continuousDrivingMinutes);
    const remainingContinuous = Math.max(0, MAX_CONTINUOUS_DRIVING_MIN - continuous);
    let legalDrivingStatus: TripLogisticsEvaluation['legalDrivingStatus'] = 'compliant';
    if (continuous >= MAX_CONTINUOUS_DRIVING_MIN) legalDrivingStatus = 'mandatory_rest_required';
    else if (remainingContinuous <= 30) legalDrivingStatus = 'rest_recommended_soon';
    const speed = Math.max(25, finiteNonNegative(snapshot.averageSpeedKmh, 65) || 65);
    const distance = finiteNonNegative(snapshot.remainingDistanceKm);
    const traffic = Math.min(3, Math.max(0.75, Number.isFinite(snapshot.trafficMultiplier) ? snapshot.trafficMultiplier! : 1.12));
    const driveMinutes = Math.ceil((distance / speed) * 60 * traffic);
    // Count only breaks reached after the current continuous-driving allowance is consumed.
    const minutesUntilFirstBreak = Math.max(0, MAX_CONTINUOUS_DRIVING_MIN - continuous);
    const breaks = continuous >= MAX_CONTINUOUS_DRIVING_MIN
      ? (driveMinutes > 0 ? 1 + Math.floor((driveMinutes - 1) / MAX_CONTINUOUS_DRIVING_MIN) : 0)
      : driveMinutes > minutesUntilFirstBreak
        ? 1 + Math.floor((driveMinutes - minutesUntilFirstBreak - 1) / MAX_CONTINUOUS_DRIVING_MIN)
        : 0;
    const restMinutes = breaks * MANDATORY_BREAK_MIN;
    const totalMinutes = driveMinutes + restMinutes;
    const eta = new Date(now.getTime() + totalMinutes * 60_000);
    const readings = (snapshot.coldChainReadings ?? []).filter(r => r.companyCode === snapshot.companyCode && r.tripId === snapshot.tripId);
    const breaches = readings.filter(r => !Number.isFinite(r.temperatureCelsius) || r.temperatureCelsius < r.minAllowedCelsius || r.temperatureCelsius > r.maxAllowedCelsius);
    const seals = (snapshot.sealEvents ?? []).filter(s => s.companyCode === snapshot.companyCode && s.tripId === snapshot.tripId);
    const unauthorized = seals.filter(s => !s.isAuthorized || s.action === 'seal_broken' || (!!s.expectedSealNumber && s.sealNumber !== s.expectedSealNumber));
    const points = snapshot.waypoints ?? [];
    const speeds = points.map(p => finiteNonNegative(p.speedKmh)).filter(Number.isFinite);
    return { tripId: snapshot.tripId, etaIso: eta.toISOString(), estimatedRemainingMinutes: totalMinutes, requiredRestMinutesBeforeArrival: restMinutes, legalDrivingStatus, remainingContinuousDrivingMinutes: remainingContinuous, coldChainStatus: readings.length === 0 ? 'not_applicable' : breaches.length ? 'breach_detected' : 'optimal', coldChainBreaches: breaches, sealIntegrityStatus: seals.length === 0 ? 'not_applicable' : unauthorized.length ? 'security_alert' : 'verified', unauthorizedSealEvents: unauthorized, routeSummary: { pointCount: points.length, maxRecordedSpeedKmh: speeds.length ? Math.max(...speeds) : 0, avgRecordedSpeedKmh: speeds.length ? Math.round(speeds.reduce((a,b)=>a+b,0)/speeds.length) : 0 } };
  }
}
