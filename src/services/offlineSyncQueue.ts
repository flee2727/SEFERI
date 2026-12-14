import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

import { DataModeGuard } from './dataModeGuard';
import type { TripRecord } from '../types';

const STORAGE_PREFIX = '@seferi/offline-trip-queue:v1';
const MAX_QUEUE_SIZE = 50;
const MAX_RETRIES = 5;

type QueueItem = {
  id: string;
  uid: string;
  companyCode: string;
  trip: TripRecord;
  attempts: number;
  queuedAt: number;
  failed: boolean;
  lastError?: string;
};

export type OfflineTripQueueSummary = {
  pending: number;
  failed: number;
};

type OfflineTripSyncHandler = (trip: TripRecord, uid: string) => Promise<unknown>;

let syncHandler: OfflineTripSyncHandler | null = null;
let online = false;
let flushing = false;

function storageKey(uid: string, companyCode: string) {
  return `${STORAGE_PREFIX}:${encodeURIComponent(companyCode)}:${encodeURIComponent(uid)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isQueueItem(value: unknown): value is QueueItem {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string'
    && typeof value.uid === 'string'
    && typeof value.companyCode === 'string'
    && isRecord(value.trip)
    && typeof value.attempts === 'number'
    && typeof value.queuedAt === 'number'
    && typeof value.failed === 'boolean';
}

async function readQueue(uid: string, companyCode: string): Promise<QueueItem[]> {
  const raw = await AsyncStorage.getItem(storageKey(uid, companyCode));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isQueueItem) : [];
  } catch {
    return [];
  }
}

async function writeQueue(uid: string, companyCode: string, items: QueueItem[]) {
  const key = storageKey(uid, companyCode);
  if (items.length === 0) {
    await AsyncStorage.removeItem(key);
    return;
  }
  await AsyncStorage.setItem(key, JSON.stringify(items));
}

function currentLiveSession(uid: string, companyCode: string) {
  const context = DataModeGuard.getContext();
  return DataModeGuard.isLiveMode()
    && context.uid === uid
    && context.role === 'driver'
    && context.companyCode === companyCode;
}

export function isRetryableOfflineTripError(error: unknown): boolean {
  const code = isRecord(error) && typeof error.code === 'string' ? error.code : '';
  return [
    'unavailable',
    'deadline-exceeded',
    'network-request-failed',
    'firestore/unavailable',
    'firestore/deadline-exceeded',
  ].includes(code);
}

export function registerOfflineTripSyncHandler(handler: OfflineTripSyncHandler) {
  syncHandler = handler;
}

export async function enqueueOfflineTrip(trip: TripRecord, uid: string) {
  if (!uid || trip.driverId !== uid || !trip.id || !trip.companyCode
    || !currentLiveSession(uid, trip.companyCode)) {
    throw new Error('[SEFERI_GUARD] Çevrimdışı sefer yalnızca aynı şirkete bağlı canlı sürücü oturumunda kuyruğa alınabilir.');
  }

  DataModeGuard.assertSafeFirestoreWrite('offlineTrips', { companyCode: trip.companyCode });
  const queue = await readQueue(uid, trip.companyCode);
  if (queue.some((item) => item.id === trip.id)) return;

  if (queue.length >= MAX_QUEUE_SIZE) {
    throw new Error('Çevrimdışı sefer kuyruğu dolu. İnternet bağlantısı kurulduğunda eşitleme tamamlanmalıdır.');
  }

  const safeTrip: TripRecord = {
    ...trip,
    preTripPhoto: undefined,
    postTripPhoto: undefined,
  };

  queue.push({
    id: trip.id,
    uid,
    companyCode: trip.companyCode,
    trip: safeTrip,
    attempts: 0,
    queuedAt: Date.now(),
    failed: false,
  });
  await writeQueue(uid, trip.companyCode, queue);
}

export async function getOfflineTripQueueSummary(): Promise<OfflineTripQueueSummary> {
  const context = DataModeGuard.getContext();
  if (!context.uid || !context.companyCode || !DataModeGuard.isLiveMode()) {
    return { pending: 0, failed: 0 };
  }
  const queue = await readQueue(context.uid, context.companyCode);
  return {
    pending: queue.filter((item) => !item.failed).length,
    failed: queue.filter((item) => item.failed).length,
  };
}

export function setOnline(value: boolean) {
  online = value;
  if (online) void flushOfflineTripQueue();
}

export async function retryFailedOfflineTrips() {
  const context = DataModeGuard.getContext();
  if (!context.uid || !context.companyCode || !currentLiveSession(context.uid, context.companyCode)) return;
  const queue = await readQueue(context.uid, context.companyCode);
  await writeQueue(context.uid, context.companyCode, queue.map((item) => ({
    ...item,
    attempts: 0,
    failed: false,
    lastError: undefined,
  })));
  if (online) await flushOfflineTripQueue();
}

export async function flushOfflineTripQueue(): Promise<void> {
  if (flushing || !syncHandler) return;
  const context = DataModeGuard.getContext();
  if (!context.uid || !context.companyCode || !currentLiveSession(context.uid, context.companyCode)) return;

  flushing = true;
  try {
    const network = await NetInfo.fetch();
    online = network.isConnected === true && network.isInternetReachable !== false;
    if (!online) return;

    const { uid, companyCode } = context;
    const queue = await readQueue(uid, companyCode);
    if (queue.length === 0) return;

    for (let index = 0; index < queue.length; index += 1) {
      const item = queue[index];
      if (
        item.failed ||
        item.uid !== uid ||
        item.companyCode !== companyCode ||
        item.trip.driverId !== uid ||
        item.trip.companyCode !== companyCode
      ) continue;

      if (!currentLiveSession(uid, companyCode)) return;

      try {
        await syncHandler(item.trip, uid);
        queue.splice(index, 1);
        index -= 1;
      } catch (error) {
        const attempts = item.attempts + 1;
        const retryable = isRetryableOfflineTripError(error);
        queue[index] = {
          ...item,
          attempts: retryable ? attempts : MAX_RETRIES,
          failed: !retryable || attempts >= MAX_RETRIES,
          lastError: error instanceof Error ? error.message.slice(0, 240) : 'Eşitleme başarısız.',
        };
        if (!retryable || attempts >= MAX_RETRIES) {
          console.warn('[offline-sync] sefer kuyruğu yeniden deneme sınırına ulaştı:', item.id);
        }
        await writeQueue(uid, companyCode, queue);
        if (!retryable) break;
        continue;
      }

      await writeQueue(uid, companyCode, queue);
      if (!online) break;
    }
  } catch (error) {
    console.warn('[offline-sync] kuyruk okunamadı veya eşitlenemedi:', error);
  } finally {
    flushing = false;
  }
}
