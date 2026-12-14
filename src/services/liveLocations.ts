import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';

import { auth, db } from '../../firebase';
import { DataModeGuard } from './dataModeGuard';
import type { LiveDriver } from '../types';

const BACKGROUND_TASK = 'seferi-background-live-location';
const ACTIVE_CONTEXT_KEY = '@seferi/active-live-location:v1';

export type LiveLocationInput = {
  driverId: string;
  companyCode: string;
  driverName: string;
  tripId: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  heading: number | null;
  accuracyMeters: number;
  status: 'driving' | 'break' | 'speeding' | 'idle';
  score: number;
  route: string;
  vehicleId: string | null;
  plate: string;
  vehicleLabel: string;
};

type BackgroundContext = Omit<LiveLocationInput, 'latitude' | 'longitude' | 'speedKmh' | 'heading' | 'accuracyMeters'>;
type BackgroundLocationTaskData = { locations?: Location.LocationObject[] };

function timestampMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return typeof value === 'number' ? value : 0;
}

export function publishLiveLocation(input: LiveLocationInput) {
  const authenticatedUid = auth.currentUser?.uid;
  const session = DataModeGuard.getContext();
  if (
    !authenticatedUid ||
    authenticatedUid !== input.driverId ||
    input.driverId.startsWith('usr_demo_') ||
    (session.uid !== null && (
      !DataModeGuard.isLiveMode() ||
      session.uid !== input.driverId ||
      session.role !== 'driver' ||
      session.companyCode !== input.companyCode
    ))
  ) {
    return Promise.reject(new Error('[SEFERI_GUARD] Canlı konum yalnızca eşleşen doğrulanmış sürücü oturumundan gönderilebilir.'));
  }
  if (
    !input.driverId || !input.companyCode ||
    !Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90 ||
    !Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180 ||
    !Number.isFinite(input.speedKmh) || input.speedKmh < 0 || input.speedKmh > 250 ||
    !Number.isFinite(input.accuracyMeters) || input.accuracyMeters < 0 || input.accuracyMeters > 1000 ||
    !Number.isFinite(input.score) || input.score < 0 || input.score > 100
  ) {
    return Promise.reject(new Error('Canlı konum verileri geçersiz veya sınırların dışında.'));
  }
  void updateSavedContext(input);
  return setDoc(doc(db, 'companies', input.companyCode, 'liveLocations', input.driverId), {
    ...input,
    recordedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

async function updateSavedContext(input: LiveLocationInput) {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_CONTEXT_KEY);
    if (!raw) return;
    const context = JSON.parse(raw) as BackgroundContext;
    if (context.driverId !== input.driverId || context.companyCode !== input.companyCode) return;
    await AsyncStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify({
      ...context,
      status: input.status,
      score: input.score,
      route: input.route,
    }));
  } catch {
    // Background GPS still uses the last valid context if local storage is unavailable.
  }
}

export async function startBackgroundLiveLocation(context: BackgroundContext) {
  if (Platform.OS === 'web') return false;
  await AsyncStorage.setItem(ACTIVE_CONTEXT_KEY, JSON.stringify(context));
  if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_TASK)) {
    await Location.stopLocationUpdatesAsync(BACKGROUND_TASK);
  }
  await Location.startLocationUpdatesAsync(BACKGROUND_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 15_000,
    distanceInterval: 25,
    deferredUpdatesInterval: 30_000,
    deferredUpdatesDistance: 25,
    pausesUpdatesAutomatically: true,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'SEFERÎ sefer takibi',
      notificationBody: 'Sefer sırasında konumunuz şirket yöneticisiyle paylaşılıyor.',
      notificationColor: '#35E0E8',
      killServiceOnDestroy: true,
    },
  });
  return true;
}

export async function stopBackgroundLiveLocation() {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_TASK)) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_TASK);
    }
  } finally {
    await AsyncStorage.removeItem(ACTIVE_CONTEXT_KEY);
  }
}

if (!TaskManager.isTaskDefined(BACKGROUND_TASK)) {
  TaskManager.defineTask<BackgroundLocationTaskData>(BACKGROUND_TASK, async ({ data, error }) => {
    if (error) {
      console.warn('[gps] arka plan görevi başarısız oldu', error.message);
      return;
    }

    const location = data?.locations?.at(-1);
    if (!location) return;

    try {
      const raw = await AsyncStorage.getItem(ACTIVE_CONTEXT_KEY);
      if (!raw) return;
      const context = JSON.parse(raw) as BackgroundContext;
      await auth.authStateReady();
      if (auth.currentUser?.uid !== context.driverId) return;

      const { latitude, longitude, accuracy, speed, heading } = location.coords;
      if (
        !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
        accuracy == null || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100 ||
        (speed != null && (!Number.isFinite(speed) || speed < 0 || speed * 3.6 > 250))
      ) return;

      await publishLiveLocation({
        ...context,
        latitude,
        longitude,
        speedKmh: Math.round(Math.max(0, (speed ?? 0) * 3.6)),
        heading: heading != null && heading >= 0 ? Math.round(heading) : null,
        accuracyMeters: Math.round(accuracy),
      });
    } catch (taskError) {
      console.warn('[gps] arka plan konumu gönderilemedi', taskError);
    }
  });
}

export function watchCompanyLiveLocations(
  companyCode: string,
  onDrivers: (drivers: LiveDriver[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    collection(db, 'companies', companyCode, 'liveLocations'),
    (snapshot) => {
      const drivers = snapshot.docs.flatMap((item) => {
        const data = item.data();
        if (
          typeof data.driverName !== 'string' ||
          typeof data.latitude !== 'number' || !Number.isFinite(data.latitude) ||
          data.latitude < -90 || data.latitude > 90 ||
          typeof data.longitude !== 'number' || !Number.isFinite(data.longitude) ||
          data.longitude < -180 || data.longitude > 180 ||
          typeof data.speedKmh !== 'number' || !Number.isFinite(data.speedKmh) ||
          data.speedKmh < 0 || data.speedKmh > 250 ||
          typeof data.route !== 'string' || typeof data.plate !== 'string' ||
          typeof data.vehicleLabel !== 'string' ||
          !['driving', 'break', 'idle', 'speeding'].includes(data.status)
        ) return [];

        return [{
          id: item.id,
          name: data.driverName,
          plate: data.plate,
          vehicleLabel: data.vehicleLabel,
          latitude: data.latitude,
          longitude: data.longitude,
          speedKmh: data.speedKmh,
          status: data.status as LiveDriver['status'],
          route: data.route,
          updatedAt: timestampMillis(data.updatedAt),
          coldChain: false,
          score: typeof data.score === 'number' ? Math.max(0, Math.min(100, data.score)) : 0,
        }];
      });
      onDrivers(drivers.sort((left, right) => right.updatedAt - left.updatedAt));
    },
    onError,
  );
}
