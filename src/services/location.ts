import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type TripLocationOptions = {
  accuracy?: Location.LocationAccuracy;
  timeInterval?: number;
  distanceInterval?: number;
};

/** Ask for foreground GPS access before a driver starts a trip. */
export async function requestTripLocationPermission() {
  if (Platform.OS === 'web') {
    return { granted: false, status: 'denied' as const };
  }

  const permission = await Location.requestForegroundPermissionsAsync();
  return {
    granted: permission.status === 'granted',
    status: permission.status,
    canAskAgain: permission.canAskAgain,
  };
}

/** Start a foreground GPS stream and return its removable subscription. */
export async function watchTripLocation(
  onLocation: (location: Location.LocationObject) => void,
  options: TripLocationOptions = {},
): Promise<Location.LocationSubscription> {
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('Sefer GPS takibi için konum izni verilmedi.');
  }

  return Location.watchPositionAsync(
    {
      accuracy: options.accuracy ?? Location.Accuracy.High,
      timeInterval: options.timeInterval ?? 1000,
      distanceInterval: options.distanceInterval ?? 3,
    },
    onLocation,
  );
}

/** Read one validated GPS fix for setup screens and diagnostics. */
export async function getTripLocationOnce() {
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('Konum izni gerekli.');
  }

  const location = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });

  const { latitude, longitude, accuracy } = location.coords;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    accuracy == null ||
    !Number.isFinite(accuracy) ||
    accuracy > 100
  ) {
    throw new Error('GPS doğruluğu yeterli değil; konum kaydedilmedi.');
  }

  return location;
}
