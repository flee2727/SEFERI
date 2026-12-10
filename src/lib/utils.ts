import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { estimateDieselAndCarbon } from '../services/operations';

export const DIESEL_PRICE_PER_LITER = 54.9;
export const CO2_KG_PER_LITER = 2.68;

export function createId(prefix = 'id'): string {
  const random = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatDuration(totalSeconds: number, forceHours = false): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0 || forceHours) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatMinutes(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h <= 0) return `${m} dk`;
  return `${h} sa ${String(m).padStart(2, '0')} dk`;
}

export function formatMoney(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '₺0';
  if (compact && Math.abs(value) >= 1000) {
    return `₺${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}b`;
  }
  const rounded = Math.round(value).toString();
  return `₺${rounded.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDateLong(date: Date | string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  return value.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  });
}

export function formatDateShort(date: Date | string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  return value.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
}

export function formatDateTime(date: Date | string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  return `${formatDateShort(value)} • ${value.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function formatClock(date: Date | string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  return value.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export function relativeTime(date: Date | string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  const diff = Date.now() - value.getTime();
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return 'şimdi';
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} gün önce`;
  return formatDateShort(value);
}

export function addDays(days: number, from = new Date()): string {
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export function daysUntil(date: Date | string): number {
  const value = typeof date === 'string' ? new Date(date) : date;
  return Math.ceil((value.getTime() - Date.now()) / 86_400_000);
}

export function isSameMonth(date: Date | string, reference = new Date()): boolean {
  const value = typeof date === 'string' ? new Date(date) : date;
  return value.getFullYear() === reference.getFullYear() && value.getMonth() === reference.getMonth();
}

export function isThisWeek(date: Date | string): boolean {
  const value = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);
  return value >= weekAgo && value <= now;
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function estimateFuel(distance: number, consumptionPer100Km = 31.5) {
  const estimate = estimateDieselAndCarbon(
    distance,
    consumptionPer100Km,
    DIESEL_PRICE_PER_LITER,
    CO2_KG_PER_LITER,
  );
  return {
    liters: estimate.liters,
    cost: estimate.cost,
    carbon: estimate.carbonKg,
  };
}

export function drivingScoreFromTrip(input: {
  overspeedCount: number;
  harshBrakeCount: number;
  temperatureAlerts: number;
  maxSpeedKmh: number;
}): number {
  let score = 100;
  score -= input.overspeedCount * 4;
  score -= input.harshBrakeCount * 3;
  score -= input.temperatureAlerts * 4;
  if (input.maxSpeedKmh > 110) score -= 4;
  if (input.maxSpeedKmh > 125) score -= 8;
  return clamp(Math.round(score), 0, 100);
}

export function scoreTone(score: number): 'success' | 'warning' | 'danger' {
  if (score >= 85) return 'success';
  if (score >= 70) return 'warning';
  return 'danger';
}

export function scoreLabel(score: number): string {
  if (score >= 85) return 'Mükemmel';
  if (score >= 70) return 'İyi';
  if (score >= 55) return 'Gelişmeli';
  return 'Riskli';
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase('tr-TR'))
    .join('');
}

export function maskPlate(plate: string): string {
  if (plate.length < 4) return plate;
  return plate;
}

export function generateOtpCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function generateCompanyCode(companyName: string): string {
  const slug = companyName
    .toLocaleUpperCase('tr-TR')
    .replace(/[^A-ZÇĞİÖŞÜ0-9]/g, '')
    .replace(/[ÇĞİÖŞÜ]/g, (letter) => {
      const map: Record<string, string> = {
        Ç: 'C',
        Ğ: 'G',
        İ: 'I',
        Ö: 'O',
        Ş: 'S',
        Ü: 'U',
      };
      return map[letter] ?? letter;
    })
    .slice(0, 6);
  const suffix = String(Math.floor(10000000 + Math.random() * 90000000));
  return `${slug || 'FILO'}${suffix}`;
}

export async function sha256(value: string): Promise<string> {
  try {
    return await digestStringAsync(CryptoDigestAlgorithm.SHA256, value);
  } catch {
    return fallbackHash(value);
  }
}

function fallbackHash(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < value.length; i += 1) {
    const char = value.charCodeAt(i);
    h1 ^= char;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ char, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function createSeal(payload: unknown): Promise<{ hash: string; signature: string }> {
  const raw = JSON.stringify(payload);
  const hash = await sha256(raw);
  const signature = `SFR-SHA256-${hash.toUpperCase()}`;
  return { hash, signature };
}

export function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return 'İyi geceler';
  if (hour < 12) return 'Günaydın';
  if (hour < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

export function companyWordmark(code: string): string {
  return code.trim().toLocaleUpperCase('tr-TR');
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
