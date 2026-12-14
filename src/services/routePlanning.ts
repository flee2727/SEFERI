import * as Location from 'expo-location';

export type RouteEstimate = {
  distanceKm: number;
  durationMinutes: number;
  source: 'osrm';
  calculatedAt: string;
};

type OsrmRouteResponse = {
  code?: string;
  routes?: Array<{ distance?: number; duration?: number }>;
};

/**
 * Indicative driving route estimate. Addresses are resolved by the device's
 * geocoder; only the resulting coordinates are sent to the public OSRM demo
 * routing endpoint. This endpoint is best-effort and is not an SLA-backed
 * production service; callers must present the result as an estimate.
 */
export async function estimateDrivingRoute(
  originText: string,
  destinationText: string,
): Promise<RouteEstimate> {
  const origin = originText.trim();
  const destination = destinationText.trim();
  if (origin.length < 3 || destination.length < 3) {
    throw new Error('Rota hesaplamak için çıkış ve varış noktalarını girin.');
  }

  const [originMatches, destinationMatches] = await Promise.all([
    Location.geocodeAsync(origin),
    Location.geocodeAsync(destination),
  ]);
  const start = originMatches[0];
  const end = destinationMatches[0];
  if (!start || !end || !Number.isFinite(start.latitude) || !Number.isFinite(start.longitude) ||
      !Number.isFinite(end.latitude) || !Number.isFinite(end.longitude)) {
    throw new Error('Adreslerden biri haritada bulunamadı. İl ve ilçe bilgisiyle tekrar deneyin.');
  }

  const coordinates = `${start.longitude},${start.latitude};${end.longitude},${end.latitude}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=false&alternatives=false&steps=false`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Rota servisine şu anda ulaşılamıyor. Daha sonra tekrar deneyin.');
  const payload = await response.json() as OsrmRouteResponse;
  const route = payload.routes?.[0];
  if (payload.code !== 'Ok' || !route || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) {
    throw new Error('Bu iki nokta arasında sürüş rotası bulunamadı.');
  }

  return {
    distanceKm: Math.round((route.distance as number) / 100) / 10,
    durationMinutes: Math.max(1, Math.round((route.duration as number) / 60)),
    source: 'osrm',
    calculatedAt: new Date().toISOString(),
  };
}
