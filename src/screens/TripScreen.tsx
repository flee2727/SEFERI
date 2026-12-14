import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiveMap } from '../components/LiveMap';
import {
  Divider,
  GhostButton,
  GlassCard,
  IconName,
  InfoRow,
  Pill,
  PrimaryButton,
  ProgressBar,
  ScreenBackground,
  TextField,
  ToggleRow,
} from '../components/ui';
import { colors, fonts, gradients, radius, shadow } from '../design/theme';
import {
  clamp,
  createId,
  createSeal,
  distanceKm as haversineKm,
  estimateFuel,
  formatClock,
  formatDuration,
  formatMoney,
  formatNumber,
  scoreLabel,
  scoreTone,
} from '../lib/utils';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import {
  publishLiveLocation,
  startBackgroundLiveLocation,
  stopBackgroundLiveLocation,
  type LiveLocationInput,
} from '../services/liveLocations';
import { captureTripPhoto } from '../services/camera';
import { estimateDrivingRoute, type RouteEstimate } from '../services/routePlanning';
import { calculateDrivingScore, type DrivingEvent } from '../services/risk';
import { requestTripLocationPermission, watchTripLocation } from '../services/location';
import { DigitalDeliveryProofService, EmergencySosDispatcher } from '../services/juryInnovationSuite';
import { startSensors, stopSensors, type SensorState } from '../services/sensors';
import type { HealthState, MapMarker, TripEvent, TripRecord } from '../types';

type Stage = 'setup' | 'prePhoto' | 'driving' | 'postPhoto' | 'delivery' | 'saving' | 'done';

type DeliveryStatus = TripRecord['deliveryStatus'];

const SPEED_LIMIT = 120;
const MAX_GPS_POINTS = 80;

const deliveryOptions: Array<{
  key: DeliveryStatus;
  title: string;
  icon: IconName;
  tone: 'success' | 'info' | 'warning' | 'danger';
}> = [
  { key: 'delivered', title: 'Teslim edildi', icon: 'checkmark-circle-outline', tone: 'success' },
  { key: 'partial', title: 'Kısmi teslim', icon: 'remove-circle-outline', tone: 'info' },
  { key: 'damaged', title: 'Hasarlı', icon: 'alert-circle-outline', tone: 'warning' },
  { key: 'missing', title: 'Eksik', icon: 'close-circle-outline', tone: 'danger' },
];

function scoreFromEvents(events: TripEvent[]) {
  const riskEvents: DrivingEvent[] = events.flatMap((event) => {
    const type = event.type === 'temperature'
      ? 'traffic_event'
      : event.type === 'collision'
        ? 'collision_suspected'
        : event.type === 'break'
          ? null
          : event.type;
    if (!type) return [];
    const severity = type === 'collision_suspected' ? 1 : type === 'speeding' ? 1 : 1;
    return [{
      type,
      timestamp: event.timestamp,
      severity,
      value: event.value,
    }];
  });
  return calculateDrivingScore(riskEvents);
}

function tap() {
  if (Platform.OS !== 'web') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  }
}

export function TripScreen({ onFinish, onCancel }: { onFinish: () => void; onCancel: () => void }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isDemo = user?.id.startsWith('usr_demo_') ?? false;
  const { vehicles, assignments, fuelStations, addTrip, sendNotification, setLiveDrivers } = useFleet();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const myVehicle = vehicles.find((vehicle) => vehicle.driverId === user?.id);
  const assignment = assignments.find(
    (item) => item.driverId === user?.id && item.status === 'assigned',
  );

  const [stage, setStage] = useState<Stage>('setup');
  const [tripType, setTripType] = useState<'solo' | 'shared'>('solo');
  const [coDriver, setCoDriver] = useState('');
  const [routeFrom, setRouteFrom] = useState(assignment?.routeFrom ?? 'İstanbul, Hadımköy');
  const [routeTo, setRouteTo] = useState(assignment?.routeTo ?? 'Ankara, Sincan');
  const [routeEstimate, setRouteEstimate] = useState<RouteEstimate | null>(null);
  const [routeEstimateLoading, setRouteEstimateLoading] = useState(false);
  const [routeEstimateError, setRouteEstimateError] = useState<string | null>(null);
  const [trailerLocked, setTrailerLocked] = useState(false);
  const [trailerSealed, setTrailerSealed] = useState(false);
  const [sealNo, setSealNo] = useState('');
  const [coldChain, setColdChain] = useState(Boolean(myVehicle?.coldChain));

  const [prePhoto, setPrePhoto] = useState<string>();
  const [postPhoto, setPostPhoto] = useState<string>();

  const [speed, setSpeed] = useState(0);
  const [maxSpeed, setMaxSpeed] = useState(0);
  const [distance, setDistance] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [events, setEvents] = useState<TripEvent[]>([]);
  const [sensorMagnitude, setSensorMagnitude] = useState(0);
  const [position, setPosition] = useState({ latitude: 41.0082, longitude: 28.9784 });
  const [path, setPath] = useState<Array<[number, number]>>([]);
  const [temperature, setTemperature] = useState(3.8);
  const [gpsReady, setGpsReady] = useState(false);
  const [liveSyncIssue, setLiveSyncIssue] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const [health, setHealth] = useState<HealthState>({
    bpm: 74,
    fatigue: 12,
    minutesToBreak: 90,
    onBreak: false,
    breaks: 0,
    bpmSeries: [72, 74, 73, 75, 74, 76, 75],
  });

  const [deliveryStatus, setDeliveryStatus] = useState<DeliveryStatus>('delivered');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [savedTrip, setSavedTrip] = useState<TripRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const calculateRouteEstimate = async () => {
    if (routeEstimateLoading) return;
    setRouteEstimateLoading(true);
    setRouteEstimateError(null);
    setRouteEstimate(null);
    try {
      const result = await estimateDrivingRoute(routeFrom, routeTo);
      setRouteEstimate(result);
    } catch (routeError) {
      setRouteEstimateError(routeError instanceof Error ? routeError.message : 'Rota hesaplanamadı.');
    } finally {
      setRouteEstimateLoading(false);
    }
  };

  const cameraRef = useRef<CameraView | null>(null);
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);
  const locationSessionRef = useRef(0);
  const startTimeRef = useRef<number | null>(null);
  const tripDraftRef = useRef<TripRecord | null>(null);
  const saveInFlightRef = useRef(false);
  const pendingTripStorageKey = user?.id ? `@seferi/pending-trip:${user.id}:v1` : null;
  const activeTripIdRef = useRef<string | null>(null);
  const lastLiveWriteRef = useRef(0);
  const liveDocumentWrittenRef = useRef(false);
  const liveWritePromiseRef = useRef<Promise<void> | null>(null);
  const liveLocationRef = useRef<LiveLocationInput | null>(null);
  const gpsFixRef = useRef(false);
  const backgroundLocationStartedRef = useRef(false);
  const previousLocationRef = useRef<Location.LocationObject | null>(null);
  const previousSpeedRef = useRef(0);
  const speedRef = useRef(0);
  const maxSpeedRef = useRef(0);
  const distanceRef = useRef(0);
  const eventsRef = useRef<TripEvent[]>([]);
  const pathRef = useRef<Array<[number, number]>>([]);
  const tempMinRef = useRef(99);
  const tempMaxRef = useRef(-99);
  const lastSpeedingRef = useRef(0);
  const lastNotificationRef = useRef(0);
  const onBreakRef = useRef(false);
  const breakAlertedRef = useRef(false);

  useEffect(() => {
    return () => {
      locationSessionRef.current += 1;
      locationSubscription.current?.remove();
      locationSubscription.current = null;
      stopSensors();
      // Do not leave the Android foreground GPS service running if navigation
      // removes this screen unexpectedly (normal finish/cancel also stop it).
      void stopBackgroundLiveLocation().catch((error) => {
        console.warn('[gps] ekran kapanırken arka plan takibi durdurulamadı', error);
      });
    };
  }, []);

  useEffect(() => {
    if (!pendingTripStorageKey || !user?.id) return;
    let active = true;
    AsyncStorage.getItem(pendingTripStorageKey)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setError('Bekleyen sefer taslağı okunamadı. Yerel kayıt korundu; tekrar denemeden önce destek alın.');
          return;
        }
        const pending = parsed as Partial<TripRecord>;
        const validDate = (value: unknown) =>
          typeof value === 'string' && Number.isFinite(Date.parse(value));
        const validText = (value: unknown, maxLength = 500) =>
          typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
        const validNumber = (value: unknown, max = Number.MAX_SAFE_INTEGER) =>
          typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
        const validDraft =
          pending.driverId === user.id &&
          pending.companyCode === (user.companyCode ?? '') &&
          validText(pending.id, 160) &&
          validText(pending.signature, 256) &&
          validText(pending.vehicleId, 160) &&
          validText(pending.plate, 40) &&
          validText(pending.routeFrom, 160) &&
          validText(pending.routeTo, 160) &&
          validDate(pending.startTime) &&
          validDate(pending.endTime) &&
          validNumber(pending.durationSeconds) &&
          validNumber(pending.distanceKm, 100000) &&
          validNumber(pending.maxSpeedKmh, 500) &&
          validNumber(pending.averageSpeedKmh, 500) &&
          validNumber(pending.drivingScore, 100) &&
          (pending.tripType === 'solo' || pending.tripType === 'shared') &&
          ['delivered', 'partial', 'damaged', 'missing'].includes(String(pending.deliveryStatus)) &&
          (pending.recipientName === undefined || (typeof pending.recipientName === 'string' && pending.recipientName.length <= 120)) &&
          (pending.deliveryLatitude === undefined || (typeof pending.deliveryLatitude === 'number' && Number.isFinite(pending.deliveryLatitude) && pending.deliveryLatitude >= -90 && pending.deliveryLatitude <= 90)) &&
          (pending.deliveryLongitude === undefined || (typeof pending.deliveryLongitude === 'number' && Number.isFinite(pending.deliveryLongitude) && pending.deliveryLongitude >= -180 && pending.deliveryLongitude <= 180)) &&
          (pending.deliveryRecordedAt === undefined || validDate(pending.deliveryRecordedAt)) &&
          typeof pending.trailerLocked === 'boolean' &&
          typeof pending.trailerSealed === 'boolean' &&
          typeof pending.coldChain === 'boolean' &&
          Array.isArray(pending.events) &&
          pending.events.every((event) =>
            Boolean(event) &&
            typeof event.type === 'string' &&
            typeof event.timestamp === 'number' &&
            Number.isFinite(event.timestamp) &&
            typeof event.label === 'string',
          );
        if (!validDraft) {
          setError('Bekleyen sefer taslağının bazı bilgileri eksik veya geçersiz. Yerel kayıt silinmedi; güvenliğiniz için otomatik gönderim durduruldu.');
          return;
        }

        const restoredTrip = pending as TripRecord;
        tripDraftRef.current = restoredTrip;
        activeTripIdRef.current = restoredTrip.id;
        setRouteFrom(restoredTrip.routeFrom);
        setRouteTo(restoredTrip.routeTo);
        setTripType(restoredTrip.tripType);
        setDeliveryStatus(restoredTrip.deliveryStatus);
        setDeliveryNote(restoredTrip.deliveryNote ?? '');
        setRecipientName(restoredTrip.recipientName ?? '');
        setTrailerLocked(restoredTrip.trailerLocked);
        setTrailerSealed(restoredTrip.trailerSealed);
        setSealNo(restoredTrip.sealNo ?? '');
        setColdChain(restoredTrip.coldChain);
        setPrePhoto(restoredTrip.preTripPhoto);
        setPostPhoto(restoredTrip.postTripPhoto);
        setStage('delivery');
        setError('Tamamlanmamış sefer taslağı geri yüklendi. Aynı kayıt güvenli biçimde yeniden gönderilebilir.');
      })
      .catch((restoreError) => {
        console.warn('[trip] bekleyen sefer taslağı geri yüklenemedi', restoreError);
      });
    return () => {
      active = false;
    };
  }, [pendingTripStorageKey, user?.id, user?.companyCode]);

  useEffect(() => {
    if (stage !== 'driving') return;
    const timer = setInterval(() => {
      if (!startTimeRef.current) return;
      setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    if (stage !== 'driving') return;

    startSensors((sensor: SensorState) => {
      const acceleration = sensor.acceleration;
      if (!acceleration) return;
      const magnitude = Math.sqrt(
        acceleration.x * acceleration.x + acceleration.y * acceleration.y + acceleration.z * acceleration.z,
      );
      setSensorMagnitude(magnitude);
      const dynamic = Math.abs(magnitude - 1);
      if (dynamic > 2.4) {
        const now = Date.now();
        if (now - lastNotificationRef.current > 20_000) {
          lastNotificationRef.current = now;
          pushEvent('collision', 'Olası çarpışma / ani darbe', Number(dynamic.toFixed(2)));
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
        }
      }
    });

    return () => stopSensors();
  }, [stage]);

  useEffect(() => {
    if (stage !== 'driving') return;

    const healthTimer = setInterval(() => {
      setHealth((current) => {
        const moving = speedRef.current > 3;
        const minutesToBreak = onBreakRef.current
          ? 90
          : clamp(current.minutesToBreak - 5 / 60, 0, 90);
        if (!isDemo) return { ...current, minutesToBreak: Number(minutesToBreak.toFixed(1)) };
        const stress = moving ? clamp(speedRef.current / 10, 3, 18) : 0;
        const bpm = clamp(72 + stress + (Math.random() * 8 - 4) + (onBreakRef.current ? -6 : 0), 58, 138);
        const fatigue = clamp(current.fatigue + (onBreakRef.current ? -0.9 : moving ? 0.55 : 0.16), 0, 100);
        return {
          ...current,
          bpm: Math.round(bpm),
          fatigue: Number(fatigue.toFixed(1)),
          minutesToBreak: Number(minutesToBreak.toFixed(1)),
          bpmSeries: [...current.bpmSeries.slice(-17), Math.round(bpm)],
        };
      });
    }, 5000);

    return () => clearInterval(healthTimer);
  }, [isDemo, stage]);

  useEffect(() => {
    onBreakRef.current = health.onBreak;
    if (health.onBreak) {
      breakAlertedRef.current = false;
    }
  }, [health.onBreak]);

  useEffect(() => {
    if (stage !== 'driving' || health.onBreak) return;
    if (health.minutesToBreak <= 0 && !breakAlertedRef.current) {
      breakAlertedRef.current = true;
      sendNotification({
        kind: 'break',
        title: 'Mola zamanı',
        body: `${user?.name ?? 'Sürücü'} • 90 dakikalık sürüş penceresi doldu. 15 dakikalık mola önerilir.`,
        severity: 'warning',
      });
    }
  }, [health.minutesToBreak, health.onBreak, stage, sendNotification, user?.name]);

  useEffect(() => {
    if (stage !== 'driving' || !coldChain || !isDemo) return;
    const timer = setInterval(() => {
      const next = clamp(3.6 + Math.sin(Date.now() / 24_000) * 2.1 + (Math.random() * 0.8 - 0.4), 0.4, 10.5);
      setTemperature(Number(next.toFixed(1)));
      tempMinRef.current = Math.min(tempMinRef.current, next);
      tempMaxRef.current = Math.max(tempMaxRef.current, next);
      if ((next > 8 || next < 2) && Date.now() - lastNotificationRef.current > 90_000) {
        lastNotificationRef.current = Date.now();
        pushEvent('temperature', `Soğuk zincir sıcaklığı ${next.toFixed(1)}°C`, next);
        sendNotification({
          kind: 'coldchain',
          title: 'Soğuk zincir uyarısı',
          body: `${myVehicle?.plate ?? 'Araç'} konteyner sıcaklığı ${next.toFixed(1)}°C. Güvenli aralık 2–8°C.`,
          severity: next > 9 || next < 1 ? 'danger' : 'warning',
        });
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [coldChain, isDemo, myVehicle?.plate, sendNotification, stage]);

  function pushEvent(type: TripEvent['type'], label: string, value?: number) {
    const event: TripEvent = { type, timestamp: Date.now(), label, value };
    eventsRef.current = [...eventsRef.current, event];
    setEvents([...eventsRef.current]);
  }

  async function startDriving(photo?: string) {
    setPrePhoto(photo);
    setStage('driving');
    startTimeRef.current = Date.now();
    activeTripIdRef.current = createId('trip');
    tripDraftRef.current = null;
    lastLiveWriteRef.current = 0;
    liveDocumentWrittenRef.current = false;
    liveWritePromiseRef.current = null;
    liveLocationRef.current = null;
    gpsFixRef.current = false;
    backgroundLocationStartedRef.current = false;
    setElapsed(0);
    setSpeed(0);
    setMaxSpeed(0);
    setDistance(0);
    setEvents([]);
    setPath([]);
    setGpsReady(false);
    eventsRef.current = [];
    pathRef.current = [];
    distanceRef.current = 0;
    speedRef.current = 0;
    maxSpeedRef.current = 0;
    previousLocationRef.current = null;
    previousSpeedRef.current = 0;
    tempMinRef.current = 99;
    tempMaxRef.current = -99;
    if (isDemo) setTemperature(Number((3.4 + Math.random()).toFixed(1)));
    setHealth((current) => ({ ...current, onBreak: false, minutesToBreak: 90, fatigue: Math.max(4, current.fatigue - 8) }));

    if (isDemo && myVehicle) {
      setLiveDrivers((current) => {
        const own: typeof current[number] = {
          id: `live_${user?.id ?? 'me'}`,
          name: user?.name ?? 'Sürücü',
          plate: myVehicle.plate,
          vehicleLabel: `${myVehicle.brand} ${myVehicle.model}`,
          latitude: position.latitude,
          longitude: position.longitude,
          speedKmh: 0,
          status: 'driving',
          route: `${routeFrom} → ${routeTo}`,
          updatedAt: Date.now(),
          coldChain,
          temperature: coldChain ? temperature : undefined,
          score: 100,
        };
        const exists = current.some((driver) => driver.id === own.id);
        return exists ? current.map((driver) => (driver.id === own.id ? own : driver)) : [own, ...current];
      });
    }

    const locationSession = ++locationSessionRef.current;
    void beginLocationTracking(locationSession);
  }

  async function beginLocationTracking(locationSession: number) {
    const isCurrentSession = () => locationSessionRef.current === locationSession;
    try {
      const { status } = await requestTripLocationPermission();
      if (!isCurrentSession()) return;
      if (status !== 'granted') {
        setGpsReady(false);
        setLiveSyncIssue('Konum izni verilmedi; sefer GPS verisi kaydedilmeyecek.');
        return;
      }
      const subscription = await watchTripLocation((location) => {
        if (isCurrentSession()) handleLocation(location);
      }, {
        accuracy: Location.Accuracy.High,
        timeInterval: 1000,
        distanceInterval: 3,
      });
      if (!isCurrentSession()) {
        subscription.remove();
        return;
      }
      locationSubscription.current = subscription;
      if (!isDemo && user?.role === 'driver' && user.companyCode) {
        const backgroundPermission = await Location.getBackgroundPermissionsAsync();
        if (!isCurrentSession()) return;
        let shouldRequestBackground = backgroundPermission.status === 'granted';
        if (!shouldRequestBackground && Platform.OS !== 'web') {
          shouldRequestBackground = await new Promise<boolean>((resolve) => {
            Alert.alert(
              'Arka planda GPS paylaşımı',
              'Sürüş sırasında başka bir uygulamaya geçseniz veya ekranı kilitleseniz de şirket yöneticinizin konumu görebilmesi için arka plan konum izni gerekir. Android, bu izni Ayarlar ekranında onaylatabilir.',
              [
                { text: 'Yalnızca açıkken', style: 'cancel', onPress: () => resolve(false) },
                { text: 'İzin ayarlarına geç', onPress: () => resolve(true) },
              ],
            );
          });
          if (!isCurrentSession()) return;
          if (shouldRequestBackground) {
            const permission = await Location.requestBackgroundPermissionsAsync();
            if (!isCurrentSession()) return;
            shouldRequestBackground = permission.status === 'granted';
          }
        }

        if (!isCurrentSession()) return;
        if (shouldRequestBackground && Platform.OS !== 'web') {
          try {
            await startBackgroundLiveLocation({
              driverId: user.id,
              companyCode: user.companyCode,
              driverName: user.name,
              tripId: activeTripIdRef.current ?? 'unknown',
              status: 'driving',
              score: scoreFromEvents(eventsRef.current),
              route: `${routeFrom} → ${routeTo}`,
              vehicleId: myVehicle?.id ?? null,
              plate: myVehicle?.plate ?? '—',
              vehicleLabel: myVehicle ? `${myVehicle.brand} ${myVehicle.model}` : 'Araç ataması yok',
            });
            if (!isCurrentSession()) {
              await stopBackgroundLiveLocation().catch(() => undefined);
              return;
            }
            backgroundLocationStartedRef.current = true;
            setLiveSyncIssue(null);
          } catch {
            setLiveSyncIssue('Arka plan GPS başlatılamadı; konum yalnızca uygulama açıkken paylaşılır.');
          }
        } else {
          setLiveSyncIssue('Arka plan GPS izni verilmedi; konum yalnızca uygulama açıkken paylaşılır.');
        }
      }
    } catch (locationError) {
      if (!isCurrentSession()) return;
      console.warn('[trip] konum başlatılamadı', locationError);
      setGpsReady(false);
      setLiveSyncIssue('Konum servisi başlatılamadı. Cihaz konum ayarlarını kontrol edin.');
    }
  }

  function handleLocation(location: Location.LocationObject) {
    const coords = location.coords;
    const rawSpeedKmh = typeof coords.speed === 'number' && Number.isFinite(coords.speed)
      ? coords.speed * 3.6
      : 0;
    if (
      !Number.isFinite(coords.latitude) || coords.latitude < -90 || coords.latitude > 90 ||
      !Number.isFinite(coords.longitude) || coords.longitude < -180 || coords.longitude > 180 ||
      coords.accuracy == null || !Number.isFinite(coords.accuracy) ||
      coords.accuracy < 0 || coords.accuracy > 100 ||
      !Number.isFinite(rawSpeedKmh) || rawSpeedKmh < 0 || rawSpeedKmh > 250
    ) {
      if (!isDemo) setLiveSyncIssue('GPS verisi doğrulama sınırlarını aşıyor; bu konum kaydedilmedi.');
      return;
    }
    gpsFixRef.current = true;
    setGpsReady(true);
    const nextSpeed = clamp(rawSpeedKmh, 0, 250);

    setSpeed(nextSpeed);
    speedRef.current = nextSpeed;
    setPosition({ latitude: coords.latitude, longitude: coords.longitude });

    if (nextSpeed > maxSpeedRef.current) {
      maxSpeedRef.current = nextSpeed;
      setMaxSpeed(nextSpeed);
    }

    const previous = previousLocationRef.current;
    if (previous) {
      const step = haversineKm(
        previous.coords.latitude,
        previous.coords.longitude,
        coords.latitude,
        coords.longitude,
      );
      if (step >= 0 && step < 1) {
        distanceRef.current += step;
        setDistance(distanceRef.current);
      }
    }
    previousLocationRef.current = location;

    if (pathRef.current.length === 0 || Date.now() % 2 === 0) {
      pathRef.current = [...pathRef.current.slice(-MAX_GPS_POINTS), [coords.latitude, coords.longitude]];
      setPath([...pathRef.current]);
    }

    const diff = nextSpeed - previousSpeedRef.current;
    if (diff < -18 && Math.abs(diff) < 100) {
      pushEvent('hard_brake', 'Sert fren', Math.abs(Math.round(diff)));
    }
    if (diff > 18 && diff < 100) {
      pushEvent('hard_acceleration', 'Sert hızlanma', Math.round(diff));
    }
    if (nextSpeed > SPEED_LIMIT && previousSpeedRef.current <= SPEED_LIMIT) {
      pushEvent('speeding', 'GPS hız eşiği aşıldı', Math.round(nextSpeed));
      if (Date.now() - lastSpeedingRef.current > 60_000) {
        lastSpeedingRef.current = Date.now();
        sendNotification({
          kind: 'violation',
          title: 'GPS hız uyarısı',
          body: `${user?.name ?? 'Sürücü'} • ${myVehicle?.plate ?? 'Araç'} cihaz GPS’ine göre ${Math.round(nextSpeed)} km/s. Bu değer doğrulanmış trafik ihlali değildir.`,
          severity: 'danger',
        });
      }
    }
    previousSpeedRef.current = nextSpeed;

    if (isDemo && myVehicle) {
      setLiveDrivers((current) =>
        current.map((driver) =>
          driver.id === `live_${user?.id ?? 'me'}`
            ? {
                ...driver,
                latitude: coords.latitude,
                longitude: coords.longitude,
                speedKmh: Math.round(nextSpeed),
                status: nextSpeed > SPEED_LIMIT ? 'speeding' : 'driving',
                updatedAt: Date.now(),
                score: scoreFromEvents(eventsRef.current),
                temperature: coldChain ? temperature : undefined,
              }
            : driver,
        ),
      );
    }

    if (!isDemo && user?.role === 'driver' && user.companyCode) {
      const accuracyMeters = coords.accuracy;
      const liveLocation: LiveLocationInput = {
        driverId: user.id,
        companyCode: user.companyCode,
        driverName: user.name,
        tripId: activeTripIdRef.current ?? 'unknown',
        latitude: coords.latitude,
        longitude: coords.longitude,
        speedKmh: Math.round(nextSpeed),
        heading: coords.heading != null && coords.heading >= 0 ? Math.round(coords.heading) : null,
        accuracyMeters: Math.round(accuracyMeters),
        status: onBreakRef.current ? 'break' : nextSpeed > SPEED_LIMIT ? 'speeding' : 'driving',
        score: scoreFromEvents(eventsRef.current),
        route: `${routeFrom} → ${routeTo}`,
        vehicleId: myVehicle?.id ?? null,
        plate: myVehicle?.plate ?? '—',
        vehicleLabel: myVehicle ? `${myVehicle.brand} ${myVehicle.model}` : 'Araç ataması yok',
      };
      liveLocationRef.current = liveLocation;
      const now = Date.now();
      if (now - lastLiveWriteRef.current >= 15_000) {
        lastLiveWriteRef.current = now;
        const writePromise = publishLiveLocation(liveLocation).then(() => {
          liveDocumentWrittenRef.current = true;
          setLiveSyncIssue(null);
        }).catch(() => {
          setLiveSyncIssue('GPS açık; şirket bağlantısına canlı konum iletilemedi.');
        });
        liveWritePromiseRef.current = writePromise;
      }
    }
  }

  async function capturePhoto(target: 'pre' | 'post') {
    if (!cameraPermission?.granted) {
      const permission = await requestCameraPermission();
      if (!permission.granted) {
        Alert.alert('Kamera izni gerekli', 'Araç fotoğrafı için kamera izni vermelisiniz.', [
          { text: 'Vazgeç', style: 'cancel' },
          target === 'pre'
            ? { text: 'Fotoğrafsız başlat', onPress: () => void startDriving() }
            : { text: 'Fotoğrafsız devam', onPress: () => setStage('delivery') },
        ]);
        return;
      }
    }

    try {
      const photo = await captureTripPhoto(cameraRef.current);
      tap();
      if (target === 'pre') {
        await startDriving(photo.uri);
      } else {
        setPostPhoto(photo.uri);
        setStage('delivery');
      }
    } catch (photoError) {
      console.warn('[trip] fotoğraf hatası', photoError);
      Alert.alert('Fotoğraf alınamadı', 'Kamera hazır değil. Fotoğrafsız devam edebilirsiniz.', [
        { text: 'Tekrar dene', onPress: () => void capturePhoto(target) },
        target === 'pre'
          ? { text: 'Fotoğrafsız başlat', onPress: () => void startDriving() }
          : { text: 'Fotoğrafsız devam', onPress: () => setStage('delivery') },
      ]);
    }
  }

  function finishDriving() {
    if (!isDemo && !gpsFixRef.current) {
      Alert.alert('GPS konumu alınmadı', 'Doğrulanabilir bir GPS noktası olmadan seferi bitiremezsiniz. Konum iznini ve cihaz GPS’ini kontrol edin.');
      return;
    }
    locationSessionRef.current += 1;
    locationSubscription.current?.remove();
    locationSubscription.current = null;
    stopSensors();
    void markLiveLocationIdle();
    setFinishing(false);
    setStage('postPhoto');
  }

  async function markLiveLocationIdle() {
    const wasBackgroundLocationStarted = backgroundLocationStartedRef.current;
    try {
      await stopBackgroundLiveLocation();
      backgroundLocationStartedRef.current = false;
    } catch {
      setLiveSyncIssue('Arka plan GPS durdurulamadı; lütfen sefer ekranını açık tutup yeniden deneyin.');
    }
    const lastLocation = liveLocationRef.current;
    if (isDemo || !lastLocation || (!liveDocumentWrittenRef.current && !wasBackgroundLocationStarted)) return;
    await liveWritePromiseRef.current?.catch(() => undefined);
    try {
      await publishLiveLocation({
        ...lastLocation,
        speedKmh: 0,
        status: 'idle',
      });
      liveDocumentWrittenRef.current = false;
      setLiveSyncIssue(null);
    } catch {
      setLiveSyncIssue('Canlı konum durumu sunucuya güncellenemedi; son konum zaman aşımıyla gizlenecek.');
    }
  }

  function cancelTrip() {
    Alert.alert('Sefer iptal edilsin mi?', 'Bu sefer kaydedilmeyecek ve canlı takip durdurulacak.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'İptal et',
        style: 'destructive',
        onPress: () => {
          locationSessionRef.current += 1;
          locationSubscription.current?.remove();
          locationSubscription.current = null;
          stopSensors();
          void markLiveLocationIdle();
          onCancel();
        },
      },
    ]);
  }

  function takeBreak() {
    tap();
    setHealth((current) => ({
      ...current,
      onBreak: !current.onBreak,
      minutesToBreak: current.onBreak ? 90 : Math.max(0, current.minutesToBreak),
      breaks: current.onBreak ? current.breaks : current.breaks + 1,
      fatigue: current.onBreak ? Math.max(0, current.fatigue - 16) : current.fatigue,
    }));
    if (!health.onBreak) {
      pushEvent('break', 'Mola başlatıldı');
    }
  }

  function triggerEmergencySos() {
    if (!user?.id || !user.companyCode || !myVehicle || !gpsReady) {
      Alert.alert('GPS gerekli', 'SOS bildirimi için sürücü oturumu, atanmış araç ve doğrulanmış GPS konumu gerekli.');
      return;
    }
    Alert.alert(
      'Acil durum bildirimi',
      'Filo yöneticisine mevcut GPS konumunuz ve araç bilgileriniz gönderilecek. Gerçek bir acil durumda yerel acil yardım hattını da arayın.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'SOS GÖNDER',
          style: 'destructive',
          onPress: () => {
            void EmergencySosDispatcher.triggerSosIncident({
              companyCode: user.companyCode,
              vehicleId: myVehicle.id,
              plate: myVehicle.plate,
              driverId: user.id,
              driverName: user.name,
              incidentType: 'accident',
              latitude: position.latitude,
              longitude: position.longitude,
              speedAtTriggerKmh: speed,
              notes: 'Sürücü tarafından sefer ekranından gönderildi.',
            }, sendNotification).then(() => {
              Alert.alert('SOS bildirimi oluşturuldu', 'Bildirim filo bildirim merkezine eklendi. Push teslimatı cihaz/servis yapılandırmasına bağlıdır.');
            }).catch((error) => {
              Alert.alert('SOS gönderilemedi', error instanceof Error ? error.message : 'Bildirim oluşturulamadı.');
            });
          },
        },
      ],
    );
  }

  function notifyViolation() {
    sendNotification({
      kind: 'violation',
      title: 'Sürücü ihlal bildirimi',
      body: `${user?.name ?? 'Sürücü'} • ${myVehicle?.plate ?? 'Araç'} • ${routeFrom} → ${routeTo}. Hız: ${Math.round(speed)} km/s, skor: ${score}.`,
      severity: 'warning',
    });
    Alert.alert(
      'Bildirim oluşturuldu',
      'Bildirim cihazdaki merkeze eklendi. Filo cihazlarına push iletimi henüz etkin değil.',
    );
  }

  function notifyFuel() {
    const station = fuelStations[0];
    if (!station) {
      Alert.alert('Yakıt verisi yok', 'Bu hesap için doğrulanmış yakıt istasyonu verisi bağlı değil.');
      return;
    }
    sendNotification({
      kind: 'fuel',
      title: 'Yakıt istasyonu bildirimi',
      body: `${station.name} • ${station.distanceKm} km ileride • Motorin ₺${station.dieselPrice.toFixed(2)}/L. Tahmini yakıt ihtiyacı ${fuel.liters.toFixed(1)} L.`,
      severity: 'info',
    });
    Alert.alert('Yakıt bilgisi eklendi', `${station.name} bilgisi cihazdaki bildirim merkezine eklendi.`);
  }

  async function finalizeTrip() {
    if (!startTimeRef.current && !tripDraftRef.current) return;
    if (routeFrom.trim().length > 160 || routeTo.trim().length > 160 || deliveryNote.trim().length > 1000 || recipientName.trim().length > 120) {
      Alert.alert('Bilgi alanı çok uzun', 'Çıkış ve varış en fazla 160, teslim alan kişi 120, teslim notu 1.000 karakter olabilir.');
      return;
    }
    if (trailerSealed && !sealNo.trim()) {
      Alert.alert('Mühür numarası gerekli', 'Mühür uygulandı olarak işaretlediğinizde gerçek mühür numarasını girin.');
      return;
    }
    if (saveInFlightRef.current) return;
    saveInFlightRef.current = true;
    setError(null);
    setStage('saving');
    let draftPersisted = false;

    try {
      let trip = tripDraftRef.current;
      if (!trip) {
        const end = Date.now();
        const tripStartTime = startTimeRef.current;
        if (tripStartTime === null) throw new Error('Sefer başlangıç zamanı bulunamadı.');
        const durationSeconds = Math.max(1, Math.floor((end - tripStartTime) / 1000));
        const finalEvents = eventsRef.current;
        const finalScore = scoreFromEvents(finalEvents);
        const finalFuel = estimateFuel(distanceRef.current, myVehicle?.fuelConsumption ?? 31.5);
        trip = {
          id: activeTripIdRef.current ?? createId('trip'),
          driverId: user?.id ?? 'unknown',
          driverName: user?.name ?? 'Sürücü',
          companyCode: user?.companyCode ?? '',
          vehicleId: myVehicle?.id ?? 'unassigned',
          plate: myVehicle?.plate ?? 'Araç atanmadı',
          vehicleLabel: myVehicle ? `${myVehicle.brand} ${myVehicle.model}` : 'Atanmamış araç',
          tripType,
          coDriver: tripType === 'shared' ? coDriver.trim() || undefined : undefined,
          routeFrom: routeFrom.trim() || 'Bilinmeyen çıkış',
          routeTo: routeTo.trim() || 'Bilinmeyen varış',
          plannedDistanceKm: routeEstimate?.distanceKm,
          plannedDurationMinutes: routeEstimate?.durationMinutes,
          plannedArrivalAt: routeEstimate ? new Date(Date.parse(routeEstimate.calculatedAt) + routeEstimate.durationMinutes * 60_000).toISOString() : undefined,
          startTime: new Date(tripStartTime).toISOString(),
          endTime: new Date(end).toISOString(),
          durationSeconds,
          distanceKm: Number(distanceRef.current.toFixed(2)),
          maxSpeedKmh: Number(maxSpeedRef.current.toFixed(1)),
          averageSpeedKmh: Number(
            (durationSeconds > 0 ? distanceRef.current / (durationSeconds / 3600) : 0).toFixed(1),
          ),
          preTripPhoto: prePhoto,
          postTripPhoto: postPhoto,
          trailerLocked,
          trailerSealed,
          sealNo: trailerSealed ? sealNo.trim() || undefined : undefined,
          coldChain,
          minTemp: coldChain && isDemo && tempMinRef.current !== 99 ? Number(tempMinRef.current.toFixed(1)) : undefined,
          maxTemp: coldChain && isDemo && tempMaxRef.current !== -99 ? Number(tempMaxRef.current.toFixed(1)) : undefined,
          fuelLiters: Number(finalFuel.liters.toFixed(1)),
          fuelCost: Number(finalFuel.cost.toFixed(2)),
          carbonKg: Number(finalFuel.carbon.toFixed(1)),
          drivingScore: finalScore,
          deliveryStatus,
          deliveryNote: deliveryNote.trim() || undefined,
          recipientName: recipientName.trim() || undefined,
          deliveryLatitude: gpsReady && Number.isFinite(position.latitude) ? position.latitude : undefined,
          deliveryLongitude: gpsReady && Number.isFinite(position.longitude) ? position.longitude : undefined,
          deliveryRecordedAt: new Date(end).toISOString(),
          events: finalEvents,
          signature: '',
          createdAt: new Date().toISOString(),
        };
        const sealPayload = Object.fromEntries(
          Object.entries(trip).filter(([key]) => !['signature', 'preTripPhoto', 'postTripPhoto', 'createdAt'].includes(key)),
        );
        const seal = await createSeal(sealPayload);
        trip = { ...trip, signature: seal.signature };
        tripDraftRef.current = trip;
      } else {
        // A recovered draft may be edited before retry; reapply the latest
        // delivery fields and regenerate its local integrity digest.
        const updatedTrip: TripRecord = {
          ...trip,
          deliveryStatus,
          deliveryNote: deliveryNote.trim() || undefined,
          recipientName: recipientName.trim() || undefined,
          deliveryLatitude: gpsReady ? position.latitude : trip.deliveryLatitude,
          deliveryLongitude: gpsReady ? position.longitude : trip.deliveryLongitude,
        };
        const updatedPayload = Object.fromEntries(
          Object.entries(updatedTrip).filter(([key]) => !['signature', 'preTripPhoto', 'postTripPhoto', 'createdAt'].includes(key)),
        );
        const updatedSeal = await createSeal(updatedPayload);
        trip = { ...updatedTrip, signature: updatedSeal.signature };
        tripDraftRef.current = trip;
      }

      if (!pendingTripStorageKey) throw new Error('Sefer taslağı için kullanıcı oturumu bulunamadı.');
      // Persist the signed draft before the remote transaction so a failed or
      // interrupted save can be resumed after the screen/app is reopened.
      await AsyncStorage.setItem(pendingTripStorageKey, JSON.stringify(trip));
      draftPersisted = true;
      await addTrip(trip);
      if (trip.deliveryLatitude !== undefined && trip.deliveryLongitude !== undefined && trip.signature) {
        try {
          const proof = DigitalDeliveryProofService.createDeliveryProof({
            tripId: trip.id,
            companyCode: trip.companyCode,
            plate: trip.plate,
            driverName: trip.driverName,
            receiverFullName: trip.recipientName ?? 'Alıcı belirtilmedi',
            deliveryLatitude: trip.deliveryLatitude,
            deliveryLongitude: trip.deliveryLongitude,
            deliveredAtIso: trip.deliveryRecordedAt,
            signature: trip.signature,
            sealVerified: trip.trailerSealed,
          });
          Alert.alert(
            'GPS + imza teslimat kanıtı hazır',
            `Doğrulama kodu: ${proof.verificationHash}\nTarih: ${new Date(proof.deliveredAtIso).toLocaleString('tr-TR')}\nKonum: ${proof.deliveryLatitude.toFixed(5)}, ${proof.deliveryLongitude.toFixed(5)}\n\nBu kod mevcut sefer imzası ve GPS verilerinin görüntüleme özetidir; bağımsız hukuki e-İrsaliye doğrulaması değildir.`,
          );
        } catch (proofError) {
          console.warn('[delivery-proof] kanıt özeti oluşturulamadı', proofError);
        }
      }
      setSavedTrip(trip);
      void AsyncStorage.removeItem(pendingTripStorageKey).catch((storageError) => {
        console.warn('[trip] tamamlanan taslak yerel depodan temizlenemedi', storageError);
      });
      setStage('done');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);

      if (trip.deliveryStatus === 'damaged' || trip.deliveryStatus === 'missing') {
        sendNotification({
          kind: 'status',
          title: 'Teslim durumu bildirimi',
          body: `${trip.plate} • ${trip.routeFrom} → ${trip.routeTo} • ${trip.deliveryStatus === 'damaged' ? 'Hasarlı teslim' : 'Eksik teslim'}. ${trip.deliveryNote ?? ''}`,
          severity: 'warning',
        });
      }
    } catch (saveError) {
      console.error('[trip] kayıt hatası', saveError);
      setError(draftPersisted
        ? 'Sefer tamamlanamadı. Taslak bu cihazda korundu; bağlantıyı kontrol edip aynı kaydı yeniden deneyin.'
        : 'Sefer taslağı hazırlanamadı. İşlem tamamlanmadı; tekrar denemeden önce depolama alanını kontrol edin.');
      setStage('delivery');
    } finally {
      saveInFlightRef.current = false;
    }
  }

  const fuel = useMemo(
    () => estimateFuel(distance, myVehicle?.fuelConsumption ?? 31.5),
    [distance, myVehicle?.fuelConsumption],
  );
  const averageSpeed = elapsed > 0 ? distance / (elapsed / 3600) : 0;
  const score = useMemo(() => scoreFromEvents(events), [events]);
  const markers = useMemo<MapMarker[]>(
    () => [
      {
        id: 'me',
        latitude: position.latitude,
        longitude: position.longitude,
        label: myVehicle?.plate ?? 'Ben',
        sublabel: `${Math.round(speed)} km/s`,
        speedKmh: speed,
        selected: true,
        tone: speed > SPEED_LIMIT ? 'danger' : 'turquoise',
      },
    ],
    [myVehicle?.plate, position.latitude, position.longitude, speed],
  );

  if (stage === 'prePhoto' || stage === 'postPhoto') {
    const isPre = stage === 'prePhoto';
    return (
      <View style={styles.cameraScreen}>
        {cameraPermission?.granted ? (
          <CameraView ref={cameraRef} facing="back" style={StyleSheet.absoluteFill} />
        ) : (
          <LinearGradient colors={gradients.app} style={StyleSheet.absoluteFill} />
        )}
        <View style={[styles.cameraOverlay, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 18 }]}>
          <View style={styles.cameraTop}>
            <View style={styles.cameraTopRow}>
              <Pill label={isPre ? 'SEFER ÖNCESİ' : 'SEFER SONRASI'} tone="turquoise" dot />
              <Pressable onPress={cancelTrip} style={styles.cameraClose} hitSlop={10}>
                <Ionicons color={colors.text} name="close" size={22} />
              </Pressable>
            </View>
            <Text style={styles.cameraTitle}>{isPre ? 'Araç durumunu\nbelgeleyin.' : 'Teslim öncesi\nson fotoğraf.'}</Text>
            <Text style={styles.cameraSubtitle}>
              {isPre
                ? 'Plaka, dorse ve mevcut hasar durumunu tek karede görün.'
                : 'Araç ve teslim durumunu belgeleyerek seferi mühürleyin.'}
            </Text>
          </View>

          <View style={styles.cameraBottom}>
            {!cameraPermission?.granted ? (
              <GlassCard padding={16} style={styles.permissionCard}>
                <Text style={styles.permissionTitle}>Kamera izni gerekli</Text>
                <Text style={styles.permissionText}>
                  Fotoğraflı teslim kaydı için kamera erişimine izin verin.
                </Text>
                <PrimaryButton
                  compact
                  icon="camera-outline"
                  onPress={() => void requestCameraPermission()}
                  style={styles.permissionButton}
                  title="Kameraya izin ver"
                />
              </GlassCard>
            ) : null}

            <View style={styles.photoFrame}>
              <View style={[styles.corner, styles.cornerTopLeft]} />
              <View style={[styles.corner, styles.cornerTopRight]} />
              <View style={[styles.corner, styles.cornerBottomLeft]} />
              <View style={[styles.corner, styles.cornerBottomRight]} />
              <Text style={styles.photoFrameText}>Araç • Plaka • Dorse</Text>
            </View>

            <View style={styles.captureRow}>
              <View style={styles.captureSpacer} />
              <Pressable onPress={() => void capturePhoto(isPre ? 'pre' : 'post')} style={styles.captureButton}>
                <View style={styles.captureInner} />
              </Pressable>
              <Pressable
                onPress={isPre ? () => void startDriving() : () => setStage('delivery')}
                style={styles.captureSpacer}
                hitSlop={10}
              >
                <Text style={styles.skipText}>Atla</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (stage === 'saving') {
    return (
      <ScreenBackground>
        <View style={styles.savingWrap}>
          <View style={styles.savingIcon}>
            <LinearGradient colors={gradients.primary} style={StyleSheet.absoluteFill} />
            <Ionicons color={colors.backgroundDeep} name="shield-checkmark" size={34} />
          </View>
          <Text style={styles.savingTitle}>Sefer kaydediliyor</Text>
          <Text style={styles.savingText}>
            Sefer özeti kaydediliyor ve içerik için cihazda SHA-256 kontrol özeti hesaplanıyor.
          </Text>
          <ActivityIndicator color={colors.turquoise} size="small" style={styles.savingSpinner} />
        </View>
      </ScreenBackground>
    );
  }

  if (stage === 'done' && savedTrip) {
    return (
      <ScreenBackground>
        <ScrollView
          contentContainerStyle={{
            paddingTop: insets.top + 30,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 30,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.doneIcon}>
            <LinearGradient colors={gradients.success} style={StyleSheet.absoluteFill} />
            <Ionicons color={colors.backgroundDeep} name="checkmark" size={32} />
          </View>
          <Text style={styles.doneTitle}>Sefer tamamlandı</Text>
          <Text style={styles.doneSubtitle}>
            Sefer özeti kaydedildi. Fotoğraflar buluta yüklenmedi; SHA-256 özeti sunucu imzası değildir.
          </Text>

          <GlassCard padding={20} style={styles.doneCard}>
            <View style={styles.doneHeader}>
              <View>
                <Text style={styles.donePlate}>{savedTrip.plate}</Text>
                <Text style={styles.doneRoute}>{savedTrip.routeFrom} → {savedTrip.routeTo}</Text>
              </View>
              <Pill
                label={`${savedTrip.drivingScore}/100`}
                tone={scoreTone(savedTrip.drivingScore)}
                icon="speedometer-outline"
              />
            </View>
            <Divider />
            <InfoRow icon="time-outline" label="Süre" value={formatDuration(savedTrip.durationSeconds, true)} />
            <InfoRow icon="navigate-outline" label="Ölçülen mesafe" value={`${formatNumber(savedTrip.distanceKm, 1)} km`} />
            {savedTrip.plannedDistanceKm != null ? (
              <InfoRow
                icon="map-outline"
                label="Planlanan rota / tahmini varış"
                value={`${formatNumber(savedTrip.plannedDistanceKm, 1)} km • ${savedTrip.plannedArrivalAt ? formatClock(savedTrip.plannedArrivalAt) : '—'}`}
              />
            ) : null}
            <InfoRow icon="water-outline" label="Yakıt maliyeti" value={formatMoney(savedTrip.fuelCost)} />
            <InfoRow icon="leaf-outline" label="Karbon" value={`${savedTrip.carbonKg.toFixed(1)} kg`} />
            <InfoRow icon="person-outline" label="Teslim alan" value={savedTrip.recipientName ?? 'Belirtilmedi'} />
            <InfoRow icon="location-outline" label="Teslim GPS" value={savedTrip.deliveryLatitude != null && savedTrip.deliveryLongitude != null ? `${savedTrip.deliveryLatitude.toFixed(5)}, ${savedTrip.deliveryLongitude.toFixed(5)}` : 'Kaydedilmedi'} />
            <InfoRow icon="calendar-outline" label="Teslim zamanı" value={savedTrip.deliveryRecordedAt ? formatClock(savedTrip.deliveryRecordedAt) : formatClock(savedTrip.endTime)} />
            <InfoRow
              icon="lock-closed-outline"
              label="Dorse mührü"
              value={savedTrip.trailerSealed ? savedTrip.sealNo ?? 'Mühürlendi' : 'Mühürsüz'}
            />
            <InfoRow
              icon="snow-outline"
              label="Sıcaklık aralığı"
              last
              value={
                savedTrip.coldChain && savedTrip.minTemp != null
                  ? `${savedTrip.minTemp.toFixed(1)}°C – ${savedTrip.maxTemp?.toFixed(1)}°C`
                  : 'Uygulanmıyor'
              }
            />
            <View style={styles.sealBox}>
              <View style={styles.sealHeader}>
                <Ionicons color={colors.turquoise} name="finger-print-outline" size={16} />
                <Text style={styles.sealLabel}>SHA-256 İÇERİK ÖZETİ</Text>
              </View>
              <Text style={styles.sealValue}>{savedTrip.signature}</Text>
              <Text style={styles.sealHint}>
                {formatClock(savedTrip.createdAt)} • Cihazda hesaplandı; sunucu imzası veya değiştirilemezlik kanıtı değildir.
              </Text>
            </View>
          </GlassCard>

          <PrimaryButton icon="checkmark-done-outline" onPress={onFinish} style={styles.doneButton} title="SEFERLERİME DÖN" />
        </ScrollView>
      </ScreenBackground>
    );
  }

  if (stage === 'delivery') {
    return (
      <ScreenBackground>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
          <ScrollView
            contentContainerStyle={{
              paddingTop: insets.top + 16,
              paddingHorizontal: 20,
              paddingBottom: insets.bottom + 30,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.setupHeader}>
              <Pressable onPress={() => setStage('postPhoto')} style={styles.backButton} hitSlop={8}>
                <Ionicons color={colors.textSecondary} name="arrow-back" size={18} />
              </Pressable>
              <View style={styles.setupHeaderText}>
                <Text style={styles.eyebrow}>TESLİM KAYDI</Text>
                <Text style={styles.setupTitle}>Teslim durumu</Text>
              </View>
              <Pill label="SON ADIM" tone="turquoise" />
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons color={colors.danger} name="alert-circle-outline" size={16} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <GlassCard padding={18} style={styles.deliveryCard}>
              <Text style={styles.fieldLabel}>TESLİM DURUMU</Text>
              <View style={styles.deliveryGrid}>
                {deliveryOptions.map((option) => {
                  const active = deliveryStatus === option.key;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => {
                        tap();
                        setDeliveryStatus(option.key);
                      }}
                      style={[styles.deliveryOption, active && styles.deliveryOptionActive]}
                    >
                      <Ionicons
                        color={active ? colors.turquoise : colors.textMuted}
                        name={option.icon}
                        size={18}
                      />
                      <Text style={[styles.deliveryOptionText, active && styles.deliveryOptionTextActive]}>
                        {option.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextField
                autoCapitalize="words"
                icon="person-outline"
                label="Teslim alan kişi (isteğe bağlı)"
                maxLength={120}
                onChangeText={setRecipientName}
                placeholder="Ad soyad"
                value={recipientName}
              />
              <TextField
                icon="create-outline"
                label="Teslim notu"
                maxLength={1000}
                multiline
                onChangeText={setDeliveryNote}
                placeholder="Hasarlı, eksik veya özel durum notu…"
                style={styles.deliveryNoteField}
                value={deliveryNote}
              />
            </GlassCard>

            <GlassCard padding={18} style={styles.deliverySummary}>
              <Text style={styles.summaryTitle}>Sefer özeti</Text>
              <InfoRow icon="speedometer-outline" label="Sürüş skoru" value={`${score}/100 • ${scoreLabel(score)}`} />
              <InfoRow icon="timer-outline" label="Süre" value={formatDuration(elapsed, true)} />
              <InfoRow icon="navigate-outline" label="Mesafe" value={`${formatNumber(distance, 1)} km`} />
              <InfoRow icon="cash-outline" label="Yakıt tahmini" value={`${formatMoney(fuel.cost)} • ${fuel.liters.toFixed(1)} L`} />
              <InfoRow icon="leaf-outline" label="Karbon" value={`${fuel.carbon.toFixed(1)} kg CO₂`} />
              <InfoRow icon="person-outline" label="Teslim alan" value={recipientName.trim() || 'Belirtilmedi'} />
              <InfoRow icon="location-outline" label="Teslim GPS" value={gpsReady ? `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}` : 'GPS alınamadı'} />
              <InfoRow
                icon="lock-closed-outline"
                label="Mühür"
                last
                value={trailerSealed ? sealNo : 'Mühür uygulanmadı'}
              />
              <PrimaryButton
                icon="lock-closed-outline"
                loading={false}
                onPress={() => void finalizeTrip()}
                style={styles.saveButton}
                title="SEFERİ MÜHÜRLE VE KAYDET"
              />
            </GlassCard>
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenBackground>
    );
  }

  if (stage === 'driving') {
    return (
      <ScreenBackground>
        <ScrollView
          contentContainerStyle={{
            paddingTop: insets.top + 12,
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 30,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.liveTop}>
            <View>
              <Text style={styles.eyebrow}>AKTİF SEFER</Text>
              <Text style={styles.livePlate}>{myVehicle?.plate ?? 'Araç atanmadı'}</Text>
              <Text style={styles.liveRoute} numberOfLines={1}>{routeFrom} → {routeTo}</Text>
            </View>
            <Pressable onPress={cancelTrip} style={styles.cancelButton} hitSlop={8}>
              <Ionicons color={colors.danger} name="close" size={18} />
            </Pressable>
          </View>

          <GlassCard padding={0} style={styles.mapCard}>
            <LiveMap height={214} markers={markers} mode="driver" path={path} />
            <View style={styles.mapOverlayTop}>
              <Pill dot label={gpsReady ? (isDemo ? 'GPS · DEMO' : 'GPS AKTİF') : 'GPS BEKLENİYOR'} tone={gpsReady ? 'success' : 'warning'} />
              <View style={styles.mapSpeed}>
                <Text style={styles.mapSpeedValue}>{Math.round(speed)}</Text>
                <Text style={styles.mapSpeedUnit}>km/s</Text>
              </View>
            </View>
            <View style={styles.mapFooter}>
              <View style={styles.mapFooterItem}>
                <Ionicons color={colors.turquoise} name="time-outline" size={13} />
                <Text style={styles.mapFooterText}>{formatDuration(elapsed)}</Text>
              </View>
              <View style={styles.mapFooterItem}>
                <Ionicons color={colors.info} name="navigate-outline" size={13} />
                <Text style={styles.mapFooterText}>{formatNumber(distance, 2)} km</Text>
              </View>
              <View style={styles.mapFooterItem}>
                <Ionicons color={colors.warning} name="speedometer-outline" size={13} />
                <Text style={styles.mapFooterText}>{Math.round(maxSpeed)} km/s maks.</Text>
              </View>
            </View>
          </GlassCard>

          {!isDemo && (gpsReady || liveSyncIssue) ? (
            <Text style={{ color: liveSyncIssue ? colors.warning : colors.textMuted, fontSize: 10, marginTop: -4, marginBottom: 10 }}>
              {liveSyncIssue ?? (liveDocumentWrittenRef.current ? 'Canlı konum şirket yöneticisine aktarılıyor.' : 'Şirket canlı bağlantısı hazırlanıyor…')}
            </Text>
          ) : null}

          <View style={styles.timerRow}>
            <GlassCard padding={16} style={styles.timerCard}>
              <Text style={styles.metricLabel}>SEFER SÜRESİ</Text>
              <Text style={styles.timerValue}>{formatDuration(elapsed, true)}</Text>
              <Text style={styles.timerHint}>{health.onBreak ? 'Mola aktif' : 'Saniye bazlı canlı sayaç'}</Text>
            </GlassCard>
            <GlassCard padding={16} style={styles.scoreCard}>
              <View style={styles.scoreTop}>
                <Text style={styles.metricLabel}>SÜRÜŞ SKORU</Text>
                <Ionicons
                  color={colors[scoreTone(score)]}
                  name="shield-checkmark-outline"
                  size={17}
                />
              </View>
              <Text style={[styles.scoreValue, { color: colors[scoreTone(score)] }]}>{score}</Text>
              <ProgressBar tone={scoreTone(score)} value={score} />
            </GlassCard>
          </View>

          <View style={styles.metricRow}>
            <GlassCard padding={14} style={styles.smallMetric}>
              <Text style={styles.metricLabel}>ORT. HIZ</Text>
              <Text style={styles.smallMetricValue}>{averageSpeed > 0 ? Math.round(averageSpeed) : 0}<Text style={styles.smallMetricUnit}> km/s</Text></Text>
            </GlassCard>
            <GlassCard padding={14} style={styles.smallMetric}>
              <Text style={styles.metricLabel}>YAKIT</Text>
              <Text style={styles.smallMetricValue}>{formatMoney(fuel.cost, true)}</Text>
              <Text style={styles.smallMetricHint}>{fuel.liters.toFixed(1)} L</Text>
            </GlassCard>
            <GlassCard padding={14} style={styles.smallMetric}>
              <Text style={styles.metricLabel}>KARBON</Text>
              <Text style={styles.smallMetricValue}>{fuel.carbon.toFixed(0)}<Text style={styles.smallMetricUnit}> kg</Text></Text>
            </GlassCard>
          </View>

          <GlassCard padding={16} style={styles.healthCard}>
            <View style={styles.healthHeader}>
              <View style={styles.healthTitleRow}>
                <View style={styles.healthIcon}>
                  <Ionicons color={colors.danger} name="heart" size={16} />
                </View>
                <View>
                  <Text style={styles.healthTitle}>Sürücü sağlığı</Text>
                <Text style={styles.healthHint}>{isDemo ? 'Demo simülasyonu; sağlık sensörü bağlı değil' : 'Sağlık sensörü bağlı değil'}</Text>
                </View>
              </View>
              <Pill label={isDemo ? (health.onBreak ? 'MOLADA' : `${Math.round(health.bpm)} BPM · DEMO`) : (health.onBreak ? 'MOLADA' : 'SENSÖR YOK')} tone={isDemo && health.bpm > 110 ? 'warning' : health.onBreak ? 'info' : 'neutral'} dot />
            </View>

            {isDemo ? <View style={styles.bpmRow}>
              {health.bpmSeries.slice(-16).map((value, index) => (
                <View
                  key={`${index}-${value}`}
                  style={[
                    styles.bpmBar,
                    {
                      height: clamp((value - 55) * 0.55, 5, 40),
                      backgroundColor: value > 110 ? colors.warning : colors.danger,
                      opacity: 0.35 + (index / 16) * 0.65,
                    },
                  ]}
                />
              ))}
            </View> : null}

            <View style={styles.fatigueRow}>
              <View style={styles.fatigueText}>
                <Text style={styles.fatigueLabel}>YORGUNLUK</Text>
                <Text style={styles.fatigueValue}>{isDemo ? `${Math.round(health.fatigue)}% · DEMO` : 'ÖLÇÜM YOK'}</Text>
              </View>
              <ProgressBar
                height={5}
                style={styles.fatigueBar}
                tone={isDemo ? health.fatigue > 65 ? 'danger' : health.fatigue > 40 ? 'warning' : 'success' : 'info'}
                value={isDemo ? health.fatigue : 0}
              />
            </View>

            <View style={styles.breakRow}>
              <View style={styles.breakInfo}>
                <Ionicons color={colors.turquoise} name="cafe-outline" size={15} />
                <Text style={styles.breakText}>
                  {health.onBreak
                    ? 'Mola sürüyor — dinlenme kaydedildi'
                    : health.minutesToBreak <= 0
                      ? 'Mola penceresi doldu'
                      : `Sonraki mola: ${Math.ceil(health.minutesToBreak)} dk`}
                </Text>
              </View>
              <GhostButton
                icon={health.onBreak ? 'play-outline' : 'cafe-outline'}
                onPress={takeBreak}
                title={health.onBreak ? 'Sürüşe dön' : 'Mola ver'}
                tone={health.onBreak ? 'success' : 'default'}
              />
            </View>
          </GlassCard>

          {coldChain ? (
            <GlassCard padding={16} style={styles.coldCard}>
              <View style={styles.coldHeader}>
                <View style={styles.coldLeft}>
                  <View style={styles.snowIcon}>
                    <Ionicons color={colors.info} name="snow" size={16} />
                  </View>
                  <View>
                    <Text style={styles.coldTitle}>Soğuk zincir konteyneri</Text>
                <Text style={styles.coldHint}>{isDemo ? 'Simüle sıcaklık; araç sensörü bağlı değil' : 'Araç sıcaklık sensörü bağlı değil'}</Text>
                  </View>
                </View>
                <Text
                  style={[
                    styles.temperature,
                    temperature > 8 || temperature < 2 ? styles.temperatureDanger : null,
                  ]}
                >
                  {isDemo ? `${temperature.toFixed(1)}°C · DEMO` : 'ÖLÇÜM YOK'}
                </Text>
              </View>
              {isDemo ? <ProgressBar
                tone={temperature > 8 || temperature < 2 ? 'danger' : 'info'}
                value={clamp(((temperature - 0) / 10) * 100, 2, 100)}
              /> : null}
              {isDemo ? <View style={styles.tempScale}>
                <Text style={styles.tempScaleText}>0°C</Text>
                <Text style={styles.tempScaleSafe}>Güvenli 2–8°C</Text>
                <Text style={styles.tempScaleText}>10°C</Text>
              </View> : null}
            </GlassCard>
          ) : null}

          <GlassCard padding={16} style={styles.opsCard}>
            <View style={styles.opsHeader}>
              <Text style={styles.opsTitle}>Operasyon bildirimleri</Text>
              <Pill label="UTTS BAĞLI DEĞİL" tone="neutral" />
            </View>
            {fuelStations[0] ? <View style={styles.fuelStationRow}>
              <View style={styles.fuelIcon}>
                <Ionicons color={colors.warning} name="water-outline" size={15} />
              </View>
              <View style={styles.fuelText}>
                <Text style={styles.fuelName}>{fuelStations[0].name}</Text>
                <Text style={styles.fuelMeta}>
                  {fuelStations[0].distanceKm} km ileride • ₺{fuelStations[0].dieselPrice.toFixed(2)}/L
                </Text>
              </View>
              <Pressable onPress={notifyFuel} style={styles.miniAction}>
                <Ionicons color={colors.turquoise} name="notifications-outline" size={15} />
              </Pressable>
            </View> : <Text style={styles.fuelMeta}>Doğrulanmış yakıt istasyonu verisi yok.</Text>}
            <View style={styles.opsActions}>
              <GhostButton icon="alert-circle-outline" onPress={triggerEmergencySos} title="ACİL SOS" tone="danger" />
              <GhostButton icon="warning-outline" onPress={notifyViolation} title="İhlal bildir" tone="danger" />
              <GhostButton
                icon={health.onBreak ? 'play-outline' : 'cafe-outline'}
                onPress={takeBreak}
                title={health.onBreak ? 'Sürüşe dön' : 'Mola ver'}
              />
            </View>
          </GlassCard>

          <GlassCard padding={15} style={styles.sensorCard}>
            <View style={styles.sensorRow}>
              <Ionicons color={colors.turquoise} name="pulse-outline" size={16} />
              <Text style={styles.sensorLabel}>Sensör ivmesi</Text>
              <Text style={styles.sensorValue}>{sensorMagnitude.toFixed(2)} g</Text>
            </View>
            <View style={styles.sensorRow}>
              <Ionicons color={colors.textMuted} name="analytics-outline" size={16} />
              <Text style={styles.sensorLabel}>Sürüş olayı</Text>
              <Text style={styles.sensorValue}>{events.length} kayıt</Text>
            </View>
            <View style={styles.sensorRow}>
              <Ionicons color={colors.textMuted} name="cloud-offline-outline" size={16} />
              <Text style={styles.sensorLabel}>GPS noktası</Text>
              <Text style={styles.sensorValue}>{path.length} nokta</Text>
            </View>
          </GlassCard>

          <PrimaryButton
            disabled={finishing}
            icon="stop-circle-outline"
            onPress={() => {
              setFinishing(true);
              finishDriving();
            }}
            style={styles.finishButton}
            title="SEFERİ BİTİR"
          />
          <Text style={styles.liveFooter}>SEFERÎ • CANLI SEFER MODU</Text>
        </ScrollView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView
          contentContainerStyle={{
            paddingTop: insets.top + 16,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 34,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.setupHeader}>
            <Pressable onPress={cancelTrip} style={styles.backButton} hitSlop={8}>
              <Ionicons color={colors.textSecondary} name="close" size={19} />
            </Pressable>
            <View style={styles.setupHeaderText}>
              <Text style={styles.eyebrow}>YENİ SEFER</Text>
              <Text style={styles.setupTitle}>Sefer hazırlığı</Text>
            </View>
            <Pill label={tripType === 'shared' ? 'PAYLAŞIMLI' : 'TEK SÜRÜCÜ'} tone="turquoise" />
          </View>

          {assignment ? (
            <GlassCard padding={16} style={styles.assignmentCard} tint={gradients.hero}>
              <View style={styles.assignmentTop}>
                <Pill icon="calendar-outline" label="ATANAN SEFER" tone="info" />
                <Text style={styles.assignmentTime}>
                  {new Date(assignment.plannedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
              <Text style={styles.assignmentRoute}>{assignment.routeFrom} → {assignment.routeTo}</Text>
              <Text style={styles.assignmentMeta}>{assignment.plate} • {assignment.vehicleLabel}</Text>
              {assignment.note ? <Text style={styles.assignmentNote}>{assignment.note}</Text> : null}
            </GlassCard>
          ) : null}

          <GlassCard padding={18} style={styles.setupCard}>
            <Text style={styles.sectionLabel}>SEFER TÜRÜ</Text>
            <View style={styles.tripTypeRow}>
              {[
                { key: 'solo' as const, title: 'Tek sürücü', icon: 'person-outline' as IconName },
                { key: 'shared' as const, title: 'Araç paylaşımı', icon: 'people-outline' as IconName },
              ].map((option) => {
                const active = tripType === option.key;
                return (
                  <Pressable
                    key={option.key}
                    onPress={() => {
                      tap();
                      setTripType(option.key);
                    }}
                    style={[styles.tripTypeCard, active && styles.tripTypeCardActive]}
                  >
                    <Ionicons color={active ? colors.turquoise : colors.textMuted} name={option.icon} size={19} />
                    <Text style={[styles.tripTypeText, active && styles.tripTypeTextActive]}>{option.title}</Text>
                    {active ? <Ionicons color={colors.turquoise} name="checkmark-circle" size={16} style={styles.tripTypeCheck} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <TextField
              icon="radio-button-on-outline"
              label="Çıkış noktası"
              maxLength={160}
              onChangeText={(value) => { setRouteFrom(value); setRouteEstimate(null); setRouteEstimateError(null); }}
              placeholder="Örn. İstanbul, Hadımköy"
              value={routeFrom}
            />
            <TextField
              icon="location-outline"
              label="Varış noktası"
              maxLength={160}
              onChangeText={(value) => { setRouteTo(value); setRouteEstimate(null); setRouteEstimateError(null); }}
              placeholder="Örn. Ankara, Sincan"
              value={routeTo}
            />
            <View style={styles.routeEstimatePanel}>
              <View style={styles.routeEstimateHeading}>
                <View style={styles.routeEstimateCopy}>
                  <Text style={styles.routeEstimateTitle}>AKILLI ROTA TAHMİNİ</Text>
                  <Text style={styles.routeEstimateHint}>Harita rotasına göre yaklaşık mesafe ve sürüş süresi.</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={routeEstimateLoading}
                  onPress={() => void calculateRouteEstimate()}
                  style={[styles.routeEstimateButton, routeEstimateLoading && styles.routeEstimateButtonDisabled]}
                >
                  {routeEstimateLoading
                    ? <ActivityIndicator color={colors.turquoise} size="small" />
                    : <Ionicons color={colors.turquoise} name="navigate-outline" size={17} />}
                  <Text style={styles.routeEstimateButtonText}>{routeEstimateLoading ? 'HESAPLANIYOR' : 'ROTA HESAPLA'}</Text>
                </Pressable>
              </View>
              {routeEstimate ? (
                <View style={styles.routeEstimateResult}>
                  <View style={styles.routeEstimateMetric}>
                    <Text style={styles.routeEstimateValue}>{formatNumber(routeEstimate.distanceKm, 1)} km</Text>
                    <Text style={styles.routeEstimateLabel}>TAHMİNİ MESAFE</Text>
                  </View>
                  <View style={styles.routeEstimateDivider} />
                  <View style={styles.routeEstimateMetric}>
                    <Text style={styles.routeEstimateValue}>{new Date(Date.parse(routeEstimate.calculatedAt) + routeEstimate.durationMinutes * 60_000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</Text>
                    <Text style={styles.routeEstimateLabel}>ŞİMDİ ÇIKILIRSA VARIŞ</Text>
                  </View>
                </View>
              ) : null}
              {routeEstimateError ? <Text style={styles.routeEstimateError}>{routeEstimateError}</Text> : null}
              <Text style={styles.routeEstimateDisclaimer}>Bilgilendirme amaçlı tahmindir; trafik, mola ve yol koşullarını içermez.</Text>
            </View>
            {tripType === 'shared' ? (
              <TextField
                icon="people-outline"
                label="İkinci sürücü"
                onChangeText={setCoDriver}
                placeholder="Ad soyad"
                value={coDriver}
              />
            ) : null}
          </GlassCard>

          <GlassCard padding={18} style={styles.setupCard}>
            <View style={styles.setupCardHeader}>
              <View>
                <Text style={styles.sectionLabel}>DORSE GÜVENLİĞİ</Text>
                <Text style={styles.sectionHint}>Kapı kilidi ve mühür zaman damgasıyla kaydedilir.</Text>
              </View>
              <Pill label={trailerSealed ? 'MÜHÜRLÜ' : 'AÇIK'} tone={trailerSealed ? 'success' : 'warning'} icon="lock-closed-outline" />
            </View>
            <ToggleRow
              description="Dorse kapıları sefer öncesi kilitlendi."
              icon="lock-closed-outline"
              onValueChange={setTrailerLocked}
              title="Kapı kilidi"
              value={trailerLocked}
            />
            <ToggleRow
              description="Mühür numarası sefer kaydına işlenir."
              icon="shield-checkmark-outline"
              onValueChange={setTrailerSealed}
              title="Mühür uygulandı"
              value={trailerSealed}
            />
            {trailerSealed ? (
              <TextField
                autoCapitalize="characters"
                icon="pricetag-outline"
                label="Mühür numarası"
                maxLength={64}
                onChangeText={setSealNo}
                placeholder="ML-000000"
                value={sealNo}
              />
            ) : null}
          </GlassCard>

          <GlassCard padding={18} style={styles.setupCard}>
            <ToggleRow
              description={
                myVehicle?.coldChain
                  ? isDemo
                    ? 'Demo ortamında sıcaklık simüle edilir; gerçek sensör verisi değildir.'
                    : 'Araçta sensör entegrasyonu bağlı değil; gerçek sıcaklık ölçümü yapılamaz.'
                  : 'Atanan araçta soğuk zincir donanımı bulunmuyor.'
              }
              disabled={!myVehicle?.coldChain}
              icon="snow-outline"
              onValueChange={setColdChain}
              title="Soğuk zincir takibi"
              tone="info"
              value={coldChain}
            />
            {coldChain ? (
              <View style={styles.coldPreview}>
                <View>
                  <Text style={styles.coldPreviewLabel}>BAŞLANGIÇ SICAKLIĞI</Text>
                  <Text style={styles.coldPreviewValue}>{isDemo ? `${temperature.toFixed(1)}°C · DEMO` : 'Sensör bağlı değil'}</Text>
                </View>
                <View style={styles.coldPreviewRange}>
                  <Ionicons color={colors.info} name="thermometer-outline" size={15} />
                  <Text style={styles.coldPreviewRangeText}>{isDemo ? 'Simülasyon aralığı 2°C – 8°C' : 'Sıcaklık ölçümü yapılmıyor'}</Text>
                </View>
              </View>
            ) : null}
          </GlassCard>

          <GlassCard padding={16} style={styles.startInfo}>
            <View style={styles.startInfoRow}>
              <Ionicons color={colors.turquoise} name="camera-outline" size={16} />
              <Text style={styles.startInfoText}>Sefer öncesi araç fotoğrafı</Text>
              <Ionicons color={colors.success} name="checkmark-circle" size={15} />
            </View>
            <View style={styles.startInfoRow}>
              <Ionicons color={colors.turquoise} name="navigate-outline" size={16} />
              <Text style={styles.startInfoText}>Canlı GPS, hız ve mesafe</Text>
              <Ionicons color={colors.success} name="checkmark-circle" size={15} />
            </View>
            <View style={styles.startInfoRow}>
              <Ionicons color={colors.turquoise} name="pulse-outline" size={16} />
              <Text style={styles.startInfoText}>Sensör, sağlık ve mola takibi</Text>
              <Ionicons color={colors.success} name="checkmark-circle" size={15} />
            </View>
          </GlassCard>
          {!isDemo ? (
            <Text style={{ color: colors.textMuted, fontSize: 10, lineHeight: 15, marginHorizontal: 4, marginTop: -4, marginBottom: 12 }}>
              Sefer sırasında GPS konumunuz şirket yöneticileriyle yaklaşık 15 saniyede bir paylaşılır. Arka planda takip için ek izin istenir; reddederseniz paylaşım uygulama açıkken sürer.
            </Text>
          ) : null}

          <PrimaryButton
            icon="camera-outline"
            disabled={!isDemo && (!myVehicle || myVehicle.status !== 'idle')}
            onPress={() => setStage('prePhoto')}
            style={styles.startButton}
            title={!isDemo && !myVehicle ? 'ARAÇ ATAMASI BEKLENİYOR' : !isDemo && myVehicle?.status === 'maintenance' ? 'ARAÇ BAKIMDA' : !isDemo && myVehicle?.status === 'active' ? 'ARAÇ ZATEN SEFERDE' : 'SEFER ÖNCESİ FOTOĞRAF ÇEK'}
          />
          <Text style={styles.setupFooter}>SEFERÎ • GÜVENLİ SEFER PROTOKOLÜ</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  eyebrow: {
    color: colors.turquoise,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 2,
  },
  setupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  setupHeaderText: { flex: 1 },
  setupTitle: {
    color: colors.text,
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: -0.8,
    marginTop: 3,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(122, 183, 199, 0.08)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  routeEstimatePanel: {
    marginTop: 8,
    padding: 13,
    borderRadius: 16,
    backgroundColor: 'rgba(79, 211, 205, 0.055)',
    borderWidth: 1,
    borderColor: 'rgba(79, 211, 205, 0.18)',
    gap: 10,
  },
  routeEstimateHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  routeEstimateCopy: { flex: 1, gap: 3 },
  routeEstimateTitle: { color: colors.turquoise, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  routeEstimateHint: { color: colors.textMuted, fontSize: 10, lineHeight: 14 },
  routeEstimateButton: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 9,
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(79, 211, 205, 0.35)',
  },
  routeEstimateButtonDisabled: { opacity: 0.6 },
  routeEstimateButtonText: { color: colors.turquoise, fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  routeEstimateResult: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 5 },
  routeEstimateMetric: { flex: 1, gap: 3 },
  routeEstimateValue: { color: colors.text, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
  routeEstimateLabel: { color: colors.textMuted, fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  routeEstimateDivider: { width: 1, height: 30, backgroundColor: colors.border },
  routeEstimateError: { color: colors.danger, fontSize: 10, lineHeight: 14 },
  routeEstimateDisclaimer: { color: colors.textFaint, fontSize: 8, lineHeight: 12 },
  assignmentCard: { marginBottom: 12 },
  assignmentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assignmentTime: {
    color: colors.ice,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  assignmentRoute: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 12,
  },
  assignmentMeta: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 5,
  },
  assignmentNote: {
    color: colors.textFaint,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 8,
  },
  setupCard: {
    marginBottom: 12,
    gap: 12,
  },
  setupCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  sectionHint: {
    color: colors.textFaint,
    fontSize: 9,
    marginTop: 4,
    lineHeight: 14,
  },
  tripTypeRow: {
    flexDirection: 'row',
    gap: 9,
  },
  tripTypeCard: {
    flex: 1,
    minHeight: 72,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(5, 25, 36, 0.5)',
    padding: 13,
    justifyContent: 'center',
    gap: 7,
  },
  tripTypeCardActive: {
    borderColor: 'rgba(53, 224, 232, 0.36)',
    backgroundColor: 'rgba(22, 72, 87, 0.42)',
  },
  tripTypeText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  tripTypeTextActive: { color: colors.text },
  tripTypeCheck: { position: 'absolute', top: 10, right: 10 },
  coldPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(120, 200, 255, 0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(120, 200, 255, 0.14)',
    padding: 11,
  },
  coldPreviewLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  coldPreviewValue: {
    color: colors.info,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 2,
  },
  coldPreviewRange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  coldPreviewRangeText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  startInfo: {
    marginBottom: 14,
    gap: 9,
  },
  startInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  startInfoText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  startButton: { width: '100%' },
  setupFooter: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: 14,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  cameraScreen: {
    flex: 1,
    backgroundColor: colors.backgroundDeep,
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    backgroundColor: 'rgba(2, 14, 20, 0.34)',
  },
  cameraTop: { gap: 12, paddingTop: 8 },
  cameraTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cameraClose: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(3, 20, 28, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  cameraTitle: {
    color: colors.white,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '900',
    letterSpacing: -0.9,
    marginTop: 14,
  },
  cameraSubtitle: {
    color: 'rgba(237, 249, 253, 0.72)',
    fontSize: 11,
    lineHeight: 17,
    maxWidth: 300,
  },
  cameraBottom: { gap: 16, paddingBottom: 10 },
  permissionCard: { backgroundColor: 'rgba(5, 24, 34, 0.84)' },
  permissionTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  permissionText: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  permissionButton: { marginTop: 10, alignSelf: 'flex-start' },
  photoFrame: {
    height: 190,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderColor: colors.turquoise,
  },
  cornerTopLeft: { top: -1, left: -1, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 18 },
  cornerTopRight: { top: -1, right: -1, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 18 },
  cornerBottomLeft: { bottom: -1, left: -1, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 18 },
  cornerBottomRight: { bottom: -1, right: -1, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 18 },
  photoFrameText: {
    color: 'rgba(237, 249, 253, 0.48)',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: 10,
  },
  captureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  captureSpacer: {
    width: 70,
    alignItems: 'center',
  },
  captureButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 5,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.white,
  },
  skipText: {
    color: 'rgba(237, 249, 253, 0.66)',
    fontSize: 10,
    fontWeight: '700',
  },
  liveTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  livePlate: {
    color: colors.white,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 4,
  },
  liveRoute: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 3,
    maxWidth: 260,
  },
  cancelButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(255, 118, 149, 0.2)',
  },
  mapCard: { marginBottom: 10, overflow: 'hidden' },
  mapOverlayTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mapSpeed: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    backgroundColor: 'rgba(4, 33, 44, 0.82)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  mapSpeedValue: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  mapSpeedUnit: {
    color: colors.turquoise,
    fontSize: 8,
    fontWeight: '700',
  },
  mapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(4, 26, 36, 0.94)',
  },
  mapFooterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mapFooterText: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  timerRow: { flexDirection: 'row', gap: 9, marginBottom: 9 },
  timerCard: { flex: 1.24 },
  scoreCard: { flex: 1, justifyContent: 'space-between' },
  scoreTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricLabel: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
  },
  timerValue: {
    color: colors.white,
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 0.4,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  timerHint: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 3,
  },
  scoreValue: {
    fontSize: 27,
    fontWeight: '900',
    marginTop: 2,
  },
  metricRow: { flexDirection: 'row', gap: 8, marginBottom: 9 },
  smallMetric: { flex: 1, minHeight: 76 },
  smallMetricValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
    marginTop: 6,
  },
  smallMetricUnit: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
  },
  smallMetricHint: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 1,
  },
  healthCard: { marginBottom: 9 },
  healthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  healthTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  healthIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  healthTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  healthHint: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  bpmRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 43,
    marginTop: 12,
    marginBottom: 8,
  },
  bpmBar: { flex: 1, borderRadius: 3 },
  fatigueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 3,
  },
  fatigueText: {
    width: 74,
  },
  fatigueLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  fatigueValue: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
  fatigueBar: { flex: 1 },
  breakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.08)',
  },
  breakInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  breakText: {
    color: colors.textSecondary,
    fontSize: 9,
    flex: 1,
  },
  coldCard: { marginBottom: 9 },
  coldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  coldLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  snowIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: colors.infoSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coldTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  coldHint: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  temperature: {
    color: colors.info,
    fontSize: 24,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  temperatureDanger: { color: colors.danger },
  tempScale: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  tempScaleText: {
    color: colors.textFaint,
    fontSize: 7,
  },
  tempScaleSafe: {
    color: colors.info,
    fontSize: 7,
    fontWeight: '700',
  },
  opsCard: { marginBottom: 9 },
  opsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  opsTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  fuelStationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: 'rgba(247, 200, 103, 0.05)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(247, 200, 103, 0.12)',
    padding: 10,
  },
  fuelIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fuelText: { flex: 1 },
  fuelName: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  fuelMeta: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  miniAction: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(53, 224, 232, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.14)',
  },
  opsActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 11,
  },
  sensorCard: { marginBottom: 14, gap: 8 },
  sensorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sensorLabel: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 9,
  },
  sensorValue: {
    color: colors.text,
    fontSize: 9,
    fontWeight: '800',
  },
  finishButton: { width: '100%' },
  liveFooter: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: 13,
  },
  deliveryCard: { marginBottom: 12, gap: 12 },
  deliveryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  deliveryOption: {
    width: '48.5%',
    minHeight: 62,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(5, 25, 36, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  deliveryOptionActive: {
    borderColor: 'rgba(53, 224, 232, 0.36)',
    backgroundColor: 'rgba(22, 72, 87, 0.42)',
  },
  deliveryOptionText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  deliveryOptionTextActive: { color: colors.text },
  deliveryNoteField: { marginTop: 2 },
  deliverySummary: { marginBottom: 12 },
  summaryTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 4,
  },
  saveButton: { marginTop: 12, width: '100%' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(255, 118, 149, 0.2)',
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
  },
  errorText: {
    color: '#FFB3C4',
    fontSize: 10,
    lineHeight: 15,
    flex: 1,
  },
  savingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  savingIcon: {
    width: 82,
    height: 82,
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    ...shadow,
  },
  savingTitle: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '900',
  },
  savingText: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
    maxWidth: 300,
    marginTop: 8,
  },
  savingSpinner: { marginTop: 18 },
  doneIcon: {
    width: 74,
    height: 74,
    borderRadius: 25,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  doneTitle: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  doneSubtitle: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 7,
    maxWidth: 320,
  },
  doneCard: { marginTop: 20 },
  doneHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  donePlate: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '900',
  },
  doneRoute: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 4,
  },
  sealBox: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.16)',
    backgroundColor: 'rgba(53, 224, 232, 0.05)',
    padding: 12,
    marginTop: 10,
  },
  sealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sealLabel: {
    color: colors.turquoise,
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  sealValue: {
    color: colors.ice,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 5,
  },
  sealHint: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 4,
  },
  doneButton: { marginTop: 16, width: '100%' },
});
