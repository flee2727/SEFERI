import {
  Accelerometer,
  type AccelerometerMeasurement,
  Gyroscope,
  type GyroscopeMeasurement,
} from 'expo-sensors';
import { Platform } from 'react-native';

export type SensorState = {
  acceleration: AccelerometerMeasurement | null;
  rotation: GyroscopeMeasurement | null;
};

let accelerationSubscription: ReturnType<typeof Accelerometer.addListener> | null = null;
let gyroscopeSubscription: ReturnType<typeof Gyroscope.addListener> | null = null;

let latestAcceleration: AccelerometerMeasurement | null = null;
let latestRotation: GyroscopeMeasurement | null = null;

let sensorsSupported = Platform.OS !== 'web';

export function startSensors(onUpdate?: (state: SensorState) => void) {
  if (!sensorsSupported) return;

  // Avoid duplicate native listeners when a screen remounts or restarts a trip.
  stopSensors();

  try {
    Accelerometer.setUpdateInterval(250);
    Gyroscope.setUpdateInterval(250);

    accelerationSubscription = Accelerometer.addListener((data) => {
      latestAcceleration = data;
      onUpdate?.({
        acceleration: latestAcceleration,
        rotation: latestRotation,
      });
    });

    gyroscopeSubscription = Gyroscope.addListener((data) => {
      latestRotation = data;
      onUpdate?.({
        acceleration: latestAcceleration,
        rotation: latestRotation,
      });
    });
  } catch (error) {
    // Web ve sensör donanımı olmayan cihazlarda sefer akışı devam eder.
    sensorsSupported = false;
    stopSensors();
    console.warn('[sensors] ivmeölçer başlatılamadı', error);
  }
}

export function stopSensors() {
  try {
    accelerationSubscription?.remove();
    gyroscopeSubscription?.remove();
  } catch {
    // Abonelik zaten kaldırılmış olabilir.
  }

  accelerationSubscription = null;
  gyroscopeSubscription = null;
  latestAcceleration = null;
  latestRotation = null;
}

export function getAccelerationMagnitude() {
  if (!latestAcceleration) return 0;
  const { x, y, z } = latestAcceleration;
  return Math.sqrt(x * x + y * y + z * z);
}

export function getRotationMagnitude() {
  if (!latestRotation) return 0;
  const { x, y, z } = latestRotation;
  return Math.sqrt(x * x + y * y + z * z);
}
