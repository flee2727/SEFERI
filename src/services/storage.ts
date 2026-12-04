import AsyncStorage from '@react-native-async-storage/async-storage';

export const storageKeys = {
  users: '@seferi/users:v2',
  companies: '@seferi/companies:v2',
  session: '@seferi/session:v2',
  vehicles: '@seferi/vehicles:v2',
  trips: '@seferi/trips:v2',
  notifications: '@seferi/notifications:v2',
  assignments: '@seferi/assignments:v2',
} as const;

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (error) {
    console.warn(`[storage] ${key} okunamadı`, error);
    return fallback;
  }
}

export async function writeJson<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`[storage] ${key} yazılamadı`, error);
  }
}

export async function removeKey(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch (error) {
    console.warn(`[storage] ${key} silinemedi`, error);
  }
}
