import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

import {
  demoAssignments,
  demoDrivers,
  demoFuelStations,
  demoLiveDrivers,
  demoNotifications,
  demoTrips,
  demoVehicles,
} from '../data/seed';
import { createId } from '../lib/utils';
import {
  completeCompanyAssignment,
  createCompanyAssignment,
  watchCompanyAssignments,
} from '../services/assignments';
import { watchCompanyLiveLocations } from '../services/liveLocations';
import { createCompanyTrip, watchCompanyTrips } from '../services/trips';
import {
  enqueueOfflineTrip,
  flushOfflineTripQueue,
  getOfflineTripQueueSummary,
  isRetryableOfflineTripError,
  setOnline,
} from '../services/offlineSyncQueue';
import {
  createCompanyVehicle,
  updateCompanyVehicleDriver,
  watchCompanyDrivers,
  watchCompanyVehicles,
} from '../services/vehicles';
import { readJson, storageKeys, writeJson } from '../services/storage';
import {
  markAllCompanyNotificationsRead,
  markCompanyNotificationRead,
  sendCompanyPush,
  watchCompanyNotifications,
  writeCompanyNotification,
} from '../services/pushNotifications';
import type {
  AppNotification,
  LiveDriver,
  NotificationKind,
  TripAssignment,
  TripRecord,
  UserRecord,
  Vehicle,
  VehicleStatus,
} from '../types';
import { useAuth } from './AuthProvider';

type NewVehicleInput = Omit<Vehicle, 'id' | 'createdAt' | 'odometerKm' | 'status'> & {
  odometerKm?: number;
  status?: VehicleStatus;
};

type AssignTripInput = {
  driverId: string;
  driverName: string;
  vehicleId: string;
  plate: string;
  vehicleLabel: string;
  routeFrom: string;
  routeTo: string;
  plannedAt: string;
  note?: string;
  companyCode: string;
};

type SendNotificationInput = {
  kind: NotificationKind;
  title: string;
  body: string;
  severity?: AppNotification['severity'];
  outgoing?: boolean;
};

export type DriverOption = {
  id: string;
  name: string;
  email: string;
};

function getFleetStorage(user: ReturnType<typeof useAuth>['user']) {
  if (user?.id.startsWith('usr_demo_')) {
    return { scope: `demo:${user.companyCode}`, isDemo: true, keys: storageKeys };
  }

  const prefix = `@seferi/user:${encodeURIComponent(user?.id ?? 'signed-out')}`;
  return {
    scope: user ? `user:${user.id}` : null,
    isDemo: false,
    keys: {
      vehicles: `${prefix}:vehicles:v1`,
      trips: `${prefix}:trips:v1`,
      assignments: `${prefix}:assignments:v1`,
      notifications: `${prefix}:notifications:v1`,
    },
  };
}

type FleetContextValue = {
  loading: boolean;
  tripSyncError: string | null;
  liveSyncError: string | null;
  vehiclesSyncError: string | null;
  notificationsSyncError: string | null;
  vehicles: Vehicle[];
  trips: TripRecord[];
  assignments: TripAssignment[];
  notifications: AppNotification[];
  drivers: DriverOption[];
  liveDrivers: LiveDriver[];
  fuelStations: typeof demoFuelStations;
  unreadCount: number;
  addVehicle: (input: NewVehicleInput) => Promise<Vehicle>;
  assignDriver: (vehicleId: string, driverId?: string, driverName?: string) => Promise<void>;
  assignTrip: (input: AssignTripInput) => Promise<TripAssignment>;
  completeAssignment: (assignmentId: string) => Promise<void>;
  addTrip: (trip: TripRecord) => Promise<void>;
  sendNotification: (input: SendNotificationInput) => AppNotification;
  upsertNotification: (notification: AppNotification) => void;
  markRead: (notificationId: string) => void;
  markAllRead: () => void;
  setLiveDrivers: React.Dispatch<React.SetStateAction<LiveDriver[]>>;
};

const FleetContext = createContext<FleetContextValue | null>(null);

function isNotificationReadForUser(notification: AppNotification, uid?: string): boolean {
  if (uid && notification.readBy) {
    return notification.readBy[uid] === true;
  }
  return notification.read === true;
}

function withUserReadState(notification: AppNotification, uid?: string): AppNotification {
  return {
    ...notification,
    read: isNotificationReadForUser(notification, uid),
  };
}

export function FleetProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [tripSyncError, setTripSyncError] = useState<string | null>(null);
  const [liveSyncError, setLiveSyncError] = useState<string | null>(null);
  const [vehiclesSyncError, setVehiclesSyncError] = useState<string | null>(null);
  const [notificationsSyncError, setNotificationsSyncError] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [assignments, setAssignments] = useState<TripAssignment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [liveDrivers, setLiveDrivers] = useState<LiveDriver[]>([]);
  const [readyScope, setReadyScope] = useState<string | null>(null);
  const fleetStorage = useMemo(() => getFleetStorage(user), [user]);

  useEffect(() => {
    if (fleetStorage.isDemo || !user?.id || user.role !== 'driver' || !user.companyCode) {
      setOnline(false);
      return;
    }

    let active = true;
    const synchronize = async (connected: boolean) => {
      setOnline(connected);
      if (connected) await flushOfflineTripQueue();
      const summary = await getOfflineTripQueueSummary();
      if (!active) return;
      if (summary.failed > 0) {
        setTripSyncError(`${summary.failed} sefer çevrimdışı kuyruğunda eşitlenemedi. Bağlantıyı kontrol edip yeniden deneyin.`);
      } else if (summary.pending > 0) {
        setTripSyncError(`${summary.pending} sefer bağlantı bekliyor; internet geldiğinde otomatik eşitlenecek.`);
      } else {
        setTripSyncError(null);
      }
    };

    const unsubscribe = NetInfo.addEventListener((state) => {
      void synchronize(state.isConnected === true && state.isInternetReachable !== false);
    });
    void NetInfo.fetch().then((state) => {
      void synchronize(state.isConnected === true && state.isInternetReachable !== false);
    }).catch(() => {
      void synchronize(false);
    });

    return () => {
      active = false;
      unsubscribe();
      setOnline(false);
    };
  }, [fleetStorage.isDemo, user?.id, user?.role, user?.companyCode]);

  useEffect(() => {
    let mounted = true;

    async function load() {
      setLoading(true);
      setReadyScope(null);
      setVehicles([]);
      setTrips([]);
      setAssignments([]);
      setNotifications([]);
      setDrivers([]);
      setLiveDrivers([]);
      setTripSyncError(null);
      setLiveSyncError(null);
      setVehiclesSyncError(null);
      setNotificationsSyncError(null);

      if (!user) {
        setLoading(false);
        return;
      }

      const { keys, isDemo } = fleetStorage;
      const [storedVehicles, storedTrips, storedAssignments, storedNotifications, storedUsers] =
        await Promise.all([
          readJson<Vehicle[] | null>(keys.vehicles, null),
          readJson<TripRecord[] | null>(keys.trips, null),
          readJson<TripAssignment[] | null>(keys.assignments, null),
          readJson<AppNotification[] | null>(keys.notifications, null),
          readJson<UserRecord[]>(storageKeys.users, []),
        ]);

      if (!mounted) return;

      let nextVehicles = isDemo ? storedVehicles ?? demoVehicles : [];
      const nextTrips = storedTrips ?? (isDemo ? demoTrips : []);
      const nextAssignments = isDemo ? storedAssignments ?? demoAssignments : [];
      const nextNotifications = storedNotifications ?? (isDemo ? demoNotifications : []);
      const registeredDrivers: DriverOption[] = isDemo ? storedUsers
        .filter((account) => account.role === 'driver')
        .map((account) => ({ id: account.id, name: account.name, email: account.email })) : [];
      const nextDrivers = isDemo ? [
        ...registeredDrivers,
        ...demoDrivers.filter(
          (driver) => !registeredDrivers.some((account) => account.id === driver.id),
        ),
      ] : [];

      // Yeni kayıt olan sürücüye uygun bir aracı otomatik ata.
      if (isDemo && user.role === 'driver') {
        const hasVehicle = nextVehicles.some((vehicle) => vehicle.driverId === user.id);
        if (!hasVehicle) {
          const candidateIndex = nextVehicles.findIndex(
            (vehicle) => !vehicle.driverId && vehicle.status !== 'maintenance',
          );
          if (candidateIndex >= 0) {
            nextVehicles = nextVehicles.map((vehicle, index) =>
              index === candidateIndex
                ? { ...vehicle, driverId: user.id, driverName: user.name }
                : vehicle,
            );
          }
        }
      }

      if (!storedVehicles) await writeJson(keys.vehicles, nextVehicles);
      if (!storedTrips) await writeJson(keys.trips, nextTrips);
      if (!storedAssignments) await writeJson(keys.assignments, nextAssignments);
      if (!storedNotifications) await writeJson(keys.notifications, nextNotifications);

      setVehicles(nextVehicles);
      setTrips(nextTrips);
      setAssignments(nextAssignments);
      setNotifications(nextNotifications.map((item) => withUserReadState(item, user.id)));
      setDrivers(nextDrivers);
      setLiveDrivers(isDemo ? demoLiveDrivers : []);
      setReadyScope(fleetStorage.scope);
      setLoading(false);
    }

    load();

    return () => {
      mounted = false;
    };
  }, [user, fleetStorage]);

  useEffect(() => {
    if (readyScope !== fleetStorage.scope || !user || fleetStorage.isDemo || !user.companyCode) return;

    return watchCompanyTrips(user.companyCode, user.id, user.role, (remoteTrips) => {
      setTripSyncError(null);
      setTrips((current) => {
        const merged = new Map(current.map((trip) => [trip.id, trip]));
        remoteTrips.forEach((trip) => {
          const local = merged.get(trip.id);
          merged.set(trip.id, {
            ...local,
            ...trip,
            preTripPhoto: local?.preTripPhoto,
            postTripPhoto: local?.postTripPhoto,
          });
        });
        return [...merged.values()].sort((left, right) => right.startTime.localeCompare(left.startTime));
      });
    }, () => setTripSyncError('Seferler Firebase üzerinden eşitlenemedi. Bağlantı ve şirket yetkilerini kontrol edin.'));
  }, [readyScope, fleetStorage.scope, fleetStorage.isDemo, user]);

  useEffect(() => {
    if (
      readyScope !== fleetStorage.scope || !user || user.role !== 'manager' ||
      fleetStorage.isDemo || !user.companyCode
    ) return;

    return watchCompanyLiveLocations(user.companyCode, (drivers) => {
      setLiveSyncError(null);
      setLiveDrivers(drivers);
    }, () => {
      setLiveSyncError('Gerçek GPS konumları alınamadı. Firebase bağlantısını ve şirket izinlerini kontrol edin.');
    });
  }, [readyScope, fleetStorage.scope, fleetStorage.isDemo, user]);

  useEffect(() => {
    if (readyScope !== fleetStorage.scope || !user || !user.companyCode || fleetStorage.isDemo) return;
    return watchCompanyAssignments(user.companyCode, user.id, user.role, setAssignments, () => {
      setVehiclesSyncError('Sefer atamaları Firebase üzerinden alınamadı. Şirket erişimini ve bağlantıyı kontrol edin.');
    });
  }, [readyScope, fleetStorage.scope, fleetStorage.isDemo, user]);

  useEffect(() => {
    if (readyScope !== fleetStorage.scope || !user || fleetStorage.isDemo || !user.companyCode) return;
    return watchCompanyVehicles(user.companyCode, user.id, user.role, (remoteVehicles) => {
      setVehiclesSyncError(null);
      setVehicles(remoteVehicles);
    }, () => {
      setVehiclesSyncError('Araçlar Firebase üzerinden alınamadı. Şirket erişimini ve bağlantıyı kontrol edin.');
    });
  }, [readyScope, fleetStorage.scope, fleetStorage.isDemo, user]);

  useEffect(() => {
    if (
      readyScope !== fleetStorage.scope || !user || user.role !== 'manager' ||
      fleetStorage.isDemo || !user.companyCode
    ) return;
    return watchCompanyDrivers(user.companyCode, setDrivers, () => {
      setVehiclesSyncError('Sürücü listesi Firebase üzerinden alınamadı. Şirket erişimini ve bağlantıyı kontrol edin.');
    });
  }, [readyScope, fleetStorage.scope, fleetStorage.isDemo, user]);

  useEffect(() => {
    if (fleetStorage.scope && readyScope === fleetStorage.scope) {
      void writeJson(fleetStorage.keys.vehicles, vehicles);
    }
  }, [vehicles, readyScope, fleetStorage.scope, fleetStorage.keys.vehicles]);

  useEffect(() => {
    if (fleetStorage.scope && readyScope === fleetStorage.scope) {
      void writeJson(fleetStorage.keys.trips, trips);
    }
  }, [trips, readyScope, fleetStorage.scope, fleetStorage.keys.trips]);

  useEffect(() => {
    if (fleetStorage.scope && readyScope === fleetStorage.scope) {
      void writeJson(fleetStorage.keys.assignments, assignments);
    }
  }, [assignments, readyScope, fleetStorage.scope, fleetStorage.keys.assignments]);

  useEffect(() => {
    if (fleetStorage.scope && readyScope === fleetStorage.scope) {
      void writeJson(fleetStorage.keys.notifications, notifications);
    }
  }, [notifications, readyScope, fleetStorage.scope, fleetStorage.keys.notifications]);

  const addVehicle = useCallback(
    async (input: NewVehicleInput) => {
      const vehicle: Vehicle = {
        ...input,
        id: createId('veh'),
        odometerKm: input.odometerKm ?? 0,
        status: input.status ?? 'idle',
        createdAt: new Date().toISOString(),
      };
      if (!fleetStorage.isDemo) {
        if (!user || user.role !== 'manager' || !user.companyCode) {
          throw new Error('Araç eklemek için şirket yöneticisi oturumu gerekli.');
        }
        await createCompanyVehicle(vehicle, user.companyCode);
      }
      setVehicles((current) => [vehicle, ...current]);
      return vehicle;
    },
    [fleetStorage.isDemo, user],
  );

  const assignDriver = useCallback(
    async (vehicleId: string, driverId?: string, driverName?: string) => {
      if (!fleetStorage.isDemo) {
        if (!user || user.role !== 'manager' || !user.companyCode) {
          throw new Error('Sürücü atamak için şirket yöneticisi oturumu gerekli.');
        }
        const targetDriver = drivers.find((driver) => driver.id === driverId);
        if (driverId && (!targetDriver || targetDriver.name !== driverName)) {
          throw new Error('Sürücü bu şirket için etkin değil. Listeyi yenileyip yeniden deneyin.');
        }
        if (driverId && vehicles.some((vehicle) => vehicle.id !== vehicleId && vehicle.driverId === driverId)) {
          throw new Error('Bu sürücünün başka bir araca ataması var. Önce mevcut atamayı kaldırın.');
        }
        if (!vehicles.some((vehicle) => vehicle.id === vehicleId)) {
          throw new Error('Araç bu şirketin güncel filo listesinde bulunamadı.');
        }
        await updateCompanyVehicleDriver(vehicleId, driverId, driverName);
      }
      setVehicles((current) =>
        current.map((vehicle) =>
          vehicle.id === vehicleId
            ? {
                ...vehicle,
                driverId,
                driverName,
              }
            : vehicle,
        ),
      );
    },
    [drivers, fleetStorage.isDemo, user, vehicles],
  );

  const publishNotification = useCallback(
    (notification: AppNotification, push = true) => {
      setNotifications((current) => [notification, ...current]);
      const companyCode = user?.companyCode;
      if (fleetStorage.isDemo || !companyCode) return;

      void writeCompanyNotification(notification, companyCode)
        .then(() => setNotificationsSyncError(null))
        .catch((error) => {
          console.warn('[notifications] bildirim Firestore\'a yazılamadı', error);
          setNotificationsSyncError('Bildirim sunucuya kaydedilemedi; yalnızca bu cihazda görünüyor.');
        });
      if (push) void sendCompanyPush({ companyCode, notification });
    },
    [fleetStorage.isDemo, user?.companyCode],
  );

  const upsertNotification = useCallback((notification: AppNotification) => {
    setNotifications((current) => {
      const index = current.findIndex((item) => item.id === notification.id);
      if (index < 0) return [notification, ...current];
      return current.map((item) => (item.id === notification.id ? { ...item, ...notification } : item));
    });
  }, []);

  // Firestore üzerinden aynı şirketin bildirimlerini canlı olarak al.
  useEffect(() => {
    if (readyScope !== fleetStorage.scope || fleetStorage.isDemo || !user?.companyCode) return;
    return watchCompanyNotifications(
      user.companyCode,
      (remote) => {
        setNotificationsSyncError(null);
        setNotifications((current) => {
          const merged = new Map(current.map((item) => [item.id, item]));
          remote.forEach((item) => {
            const prev = merged.get(item.id);
            const combined = withUserReadState({ ...prev, ...item }, user.id);
            merged.set(item.id, combined);
          });
          return [...merged.values()].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
        });
      },
      () => {
        setNotificationsSyncError('Bildirimler Firebase üzerinden alınamadı. Bağlantıyı ve şirket izinlerini kontrol edin.');
      },
    );
  }, [readyScope, fleetStorage.scope, fleetStorage.isDemo, user?.companyCode]);

  const assignTrip = useCallback(
    async (input: AssignTripInput) => {
      if (!fleetStorage.isDemo) {
        if (!user || user.role !== 'manager' || !user.companyCode || input.companyCode !== user.companyCode) {
          throw new Error('Sefer atamak için şirket yöneticisi erişimi gerekli.');
        }
        const driver = drivers.find((item) => item.id === input.driverId);
        const vehicle = vehicles.find((item) => item.id === input.vehicleId);
        if (!driver || driver.name !== input.driverName || !vehicle || vehicle.driverId !== input.driverId) {
          throw new Error('Bu araç ve sürücü güncel şirket atamasıyla eşleşmiyor.');
        }
        if (vehicle.status !== 'idle') throw new Error('Sefer için araç hazır durumda olmalıdır.');
      }
      const assignment: TripAssignment = {
        ...input,
        id: createId('asg'),
        status: 'assigned',
        createdAt: new Date().toISOString(),
      };

      if (!fleetStorage.isDemo) await createCompanyAssignment(assignment);
      setAssignments((current) => [assignment, ...current]);
      publishNotification({
        id: createId('ntf'),
        kind: 'status',
        title: 'Yeni sefer atandı',
        body: `${input.driverName} • ${input.plate} • ${input.routeFrom} → ${input.routeTo}. Planlanan: ${new Date(input.plannedAt).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
        createdAt: new Date().toISOString(),
        read: false,
        outgoing: true,
        severity: 'info',
      });
      return assignment;
    },
    [drivers, fleetStorage.isDemo, publishNotification, user, vehicles],
  );

  const completeAssignment = useCallback(async (assignmentId: string) => {
    const assignment = assignments.find((item) => item.id === assignmentId);
    if (!assignment) throw new Error('Sefer ataması bulunamadı.');
    if (!fleetStorage.isDemo) {
      const isCompanyManager = user?.role === 'manager' && user.companyCode === assignment.companyCode;
      const isAssignedDriver =
        user?.role === 'driver' &&
        user.companyCode === assignment.companyCode &&
        assignment.driverId === user.id;
      if (!user || (!isCompanyManager && !isAssignedDriver)) {
        throw new Error('Sefer atamasını tamamlamak için yetkili şirket oturumu gerekli.');
      }
      await completeCompanyAssignment(user.companyCode, assignmentId);
    }
    setAssignments((current) =>
      current.map((item) =>
        item.id === assignmentId ? { ...item, status: 'completed' } : item,
      ),
    );
  }, [assignments, fleetStorage.isDemo, user]);

  const addTrip = useCallback(
    async (trip: TripRecord) => {
      if (fleetStorage.isDemo && trips.some((saved) => saved.id === trip.id)) {
        return;
      }
      let tripWasCreated = true;
      if (!fleetStorage.isDemo) {
        if (!user || user.role !== 'driver') {
          throw new Error('Sefer kaydı yalnızca yetkili sürücü oturumuyla oluşturulabilir.');
        }
        // Trip and vehicle odometer are committed atomically. Retrying the same
        // trip ID/signature is a no-op and cannot increment the odometer twice.
        // If the network is unavailable, preserve the signed trip in a company-
        // scoped queue and replay the same transaction after connectivity returns.
        try {
          tripWasCreated = await createCompanyTrip(trip, user.id);
        } catch (error) {
          if (!isRetryableOfflineTripError(error)) throw error;
          await enqueueOfflineTrip(trip, user.id);
          tripWasCreated = false;
          setTripSyncError('İnternet bağlantısı yok. Sefer güvenli biçimde cihaz kuyruğuna alındı; bağlantı gelince eşitlenecek.');
          void flushOfflineTripQueue().then(async () => {
            const summary = await getOfflineTripQueueSummary();
            if (summary.failed > 0) {
              setTripSyncError(`${summary.failed} sefer eşitlenemedi. Yeniden denemeyi kullanabilirsiniz.`);
            } else if (summary.pending > 0) {
              setTripSyncError(`${summary.pending} sefer bağlantı bekliyor; internet geldiğinde otomatik eşitlenecek.`);
            } else {
              setTripSyncError(null);
            }
          });
        }
      }

      const matchingAssignments = assignments.filter(
        (assignment) =>
          assignment.driverId === trip.driverId &&
          assignment.vehicleId === trip.vehicleId &&
          assignment.status === 'assigned',
      );

      if (!fleetStorage.isDemo && user?.companyCode && matchingAssignments.length > 0) {
        try {
          await Promise.all(
            matchingAssignments.map((assignment) =>
              completeCompanyAssignment(user.companyCode, assignment.id),
            ),
          );
        } catch (error) {
          // The trip and vehicle odometer may already be committed. Do not reject
          // the trip save and make the driver retry the same odometer increment.
          console.warn('[assignments] sefer tamamlandı ancak atama durumu güncellenemedi', error);
          setVehiclesSyncError('Sefer kaydedildi ancak atama durumu eşitlenemedi.');
        }
      }

      // A retried save must not duplicate the same trip in local history.
      setTrips((current) => [trip, ...current.filter((item) => item.id !== trip.id)]);
      // Real fleet odometer values come from the Firestore vehicle snapshot. Applying
      // the same increment locally as well can double-count when the snapshot arrives.
      setVehicles((current) =>
        current.map((vehicle) =>
          vehicle.id === trip.vehicleId
            ? {
                ...vehicle,
                status: 'idle',
                odometerKm: fleetStorage.isDemo
                  ? vehicle.odometerKm + Math.round(trip.distanceKm)
                  : vehicle.odometerKm,
              }
            : vehicle,
        ),
      );
      if (matchingAssignments.length > 0) {
        const completedIds = new Set(matchingAssignments.map((item) => item.id));
        setAssignments((current) =>
          current.map((assignment) =>
            completedIds.has(assignment.id)
              ? { ...assignment, status: 'completed' }
              : assignment,
          ),
        );
      }
      setLiveDrivers((current) =>
        current.map((driver) =>
          driver.plate === trip.plate
            ? {
                ...driver,
                speedKmh: 0,
                status: 'idle',
                score: trip.drivingScore,
                updatedAt: Date.now(),
              }
            : driver,
        ),
      );

      if (tripWasCreated) {
        const notification: AppNotification = {
          id: createId('ntf'),
          kind: 'system',
          title: 'Sefer kaydedildi',
          body: `${trip.plate} • ${trip.routeFrom} → ${trip.routeTo}. SHA-256 içerik özeti: ${trip.signature}`,
          createdAt: new Date().toISOString(),
          read: false,
          outgoing: true,
          severity: 'success',
        };
        publishNotification(notification, false);
      }
    },
    [assignments, fleetStorage.isDemo, publishNotification, trips, user],
  );

  const sendNotification = useCallback(
    (input: SendNotificationInput) => {
      const notification: AppNotification = {
        id: createId('ntf'),
        kind: input.kind,
        title: input.title,
        body: input.body,
        createdAt: new Date().toISOString(),
        read: false,
        outgoing: input.outgoing ?? true,
        severity: input.severity ?? 'info',
      };
      publishNotification(notification);
      return notification;
    },
    [publishNotification],
  );

  const markRead = useCallback((notificationId: string) => {
    const uid = user?.id;
    if (!uid) return;
    setNotifications((current) =>
      current.map((notification) =>
        notification.id === notificationId
          ? {
              ...notification,
              read: true,
              readBy: { ...(notification.readBy ?? {}), [uid]: true },
            }
          : notification,
      ),
    );
    if (!fleetStorage.isDemo && user.companyCode) {
      void markCompanyNotificationRead(notificationId, uid)
        .then(() => setNotificationsSyncError(null))
        .catch((error) => {
          console.warn('[notifications] okundu durumu Firestore ile eşitlenemedi', error);
          setNotificationsSyncError('Okundu bilgisi sunucuya kaydedilemedi.');
        });
    }
  }, [fleetStorage.isDemo, user]);

  const markAllRead = useCallback(() => {
    const uid = user?.id;
    if (!uid) return;
    const unreadIds = notifications
      .filter((item) => !isNotificationReadForUser(item, uid))
      .map((item) => item.id);
    setNotifications((current) =>
      current.map((notification) => ({
        ...notification,
        read: true,
        readBy: { ...(notification.readBy ?? {}), [uid]: true },
      })),
    );
    if (!fleetStorage.isDemo && user.companyCode && unreadIds.length > 0) {
      void markAllCompanyNotificationsRead(unreadIds, uid)
        .then(() => setNotificationsSyncError(null))
        .catch((error) => {
          console.warn('[notifications] toplu okundu durumu Firestore ile eşitlenemedi', error);
          setNotificationsSyncError('Toplu okundu bilgisi sunucuya kaydedilemedi.');
        });
    }
  }, [fleetStorage.isDemo, notifications, user]);

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !isNotificationReadForUser(notification, user?.id)).length,
    [notifications, user?.id],
  );

  const value = useMemo<FleetContextValue>(
    () => ({
      loading,
      tripSyncError,
      liveSyncError,
      vehiclesSyncError,
      notificationsSyncError,
      vehicles,
      trips,
      assignments,
      notifications,
      drivers,
      liveDrivers,
      fuelStations: fleetStorage.isDemo ? demoFuelStations : [],
      unreadCount,
      addVehicle,
      assignDriver,
      assignTrip,
      completeAssignment,
      addTrip,
      sendNotification,
      upsertNotification,
      markRead,
      markAllRead,
      setLiveDrivers,
    }),
    [
      loading,
      tripSyncError,
      liveSyncError,
      vehiclesSyncError,
      notificationsSyncError,
      vehicles,
      trips,
      assignments,
      notifications,
      drivers,
      liveDrivers,
      fleetStorage.isDemo,
      unreadCount,
      addVehicle,
      assignDriver,
      assignTrip,
      completeAssignment,
      addTrip,
      sendNotification,
      upsertNotification,
      markRead,
      markAllRead,
    ],
  );

  return <FleetContext.Provider value={value}>{children}</FleetContext.Provider>;
}

export function useFleet() {
  const value = useContext(FleetContext);
  if (!value) throw new Error('useFleet, FleetProvider içinde kullanılmalıdır.');
  return value;
}
