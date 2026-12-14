import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Avatar,
  EmptyState,
  GhostButton,
  GlassCard,
  PageScroll,
  Pill,
  PrimaryButton,
  ScreenBackground,
  ScreenHeader,
  SectionHeading,
  TextField,
  ToggleRow,
} from '../components/ui';
import { VEHICLE_CATALOG, type VehicleTypeOption } from '../data/vehicleCatalog';
import { demoLiveDrivers } from '../data/seed';
import { colors, radius } from '../design/theme';
import {
  addDays,
  clamp,
  daysUntil,
  formatDateShort,
  formatDateTime,
  formatNumber,
} from '../lib/utils';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import { createCompanyServiceRecord, watchCompanyServiceRecords, type ServiceRecord } from '../services/serviceRecords';
import { createCompanyFuelRecord, watchCompanyFuelRecords, type FuelRecord } from '../services/fuelRecords';
import { createCompanyRevenueRecord, updateCompanyRevenuePaidAmount, watchCompanyRevenueRecords, type RevenueRecord } from '../services/revenueRecords';
import { demoFramesToLiveDrivers, JuryLiveDemoSimulator } from '../services/juryInnovationSuite';
import {
  approveDriver,
  rejectDriver,
  watchPendingDrivers,
  type PendingDriver,
} from '../services/companies';
import type { Vehicle, VehicleStatus } from '../types';

type ModalMode = 'add' | 'assign' | 'trip' | null;

const statusLabels: Record<VehicleStatus, string> = {
  idle: 'HAZIR',
  active: 'SEFERDE',
  maintenance: 'BAKIMDA',
};

const statusTones: Record<VehicleStatus, 'success' | 'turquoise' | 'warning'> = {
  idle: 'success',
  active: 'turquoise',
  maintenance: 'warning',
};

function offsetLabel(offset: number) {
  if (offset === 0) return 'Bugün 18:00';
  if (offset === 1) return 'Yarın 08:00';
  if (offset === 2) return 'Yarın 14:00';
  return '48 saat içinde';
}

function plannedAtFor(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(offset === 1 ? 8 : offset === 2 ? 14 : 18, 0, 0, 0);
  return date.toISOString();
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidOptionalDate(value: string) {
  if (!value.trim()) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const parsed = new Date(`${value.trim()}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value.trim();
}

export function FleetScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    vehicles,
    drivers,
    assignments,
    liveDrivers,
    trips,
    vehiclesSyncError,
    addVehicle,
    assignDriver,
    assignTrip,
    completeAssignment,
    setLiveDrivers,
    sendNotification,
  } = useFleet();

  const [mode, setMode] = useState<ModalMode>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [serviceRecords, setServiceRecords] = useState<ServiceRecord[]>([]);
  const [fuelRecords, setFuelRecords] = useState<FuelRecord[]>([]);
  const [revenueRecords, setRevenueRecords] = useState<RevenueRecord[]>([]);
  const [revenueSyncError, setRevenueSyncError] = useState<string | null>(null);
  const [invoiceTripId, setInvoiceTripId] = useState('');
  const [invoiceCustomer, setInvoiceCustomer] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceIssueDate, setInvoiceIssueDate] = useState(localDateKey());
  const [invoiceDueDate, setInvoiceDueDate] = useState(localDateKey(new Date(Date.now() + 30 * 86400000)));
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [invoiceNote, setInvoiceNote] = useState('');
  const [paymentRecordId, setPaymentRecordId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [fuelVehicleId, setFuelVehicleId] = useState('');
  const [fuelDate, setFuelDate] = useState(localDateKey());
  const [fuelLiters, setFuelLiters] = useState('');
  const [fuelCost, setFuelCost] = useState('');
  const [fuelOdometer, setFuelOdometer] = useState('');
  const [fuelFullTank, setFuelFullTank] = useState(true);
  const [fuelSyncError, setFuelSyncError] = useState<string | null>(null);
  const [serviceSyncError, setServiceSyncError] = useState<string | null>(null);
  const [serviceVehicleId, setServiceVehicleId] = useState('');
  const [serviceTitle, setServiceTitle] = useState('Periyodik bakım');
  const [serviceProvider, setServiceProvider] = useState('');
  const [serviceDate, setServiceDate] = useState(new Date().toISOString().slice(0,10));
  const [serviceCost, setServiceCost] = useState('');
  const [serviceOdometer, setServiceOdometer] = useState('');
  const [serviceNote, setServiceNote] = useState('');
  const [jurySimulationRunning, setJurySimulationRunning] = useState(false);

  const [plate, setPlate] = useState('');
  const [selectedType, setSelectedType] = useState<VehicleTypeOption>('Çekici');
  const [selectedBrand, setSelectedBrand] = useState('Ford Trucks');
  const [selectedModel, setSelectedModel] = useState('F-MAX 500');
  const [fuelConsumption, setFuelConsumption] = useState('31.5');
  const [odometer, setOdometer] = useState('');
  const [coldChain, setColdChain] = useState(false);
  const [newStatus, setNewStatus] = useState<VehicleStatus>('idle');
  const [maintenanceDue, setMaintenanceDue] = useState('');
  const [inspectionDue, setInspectionDue] = useState('');
  const [insuranceDue, setInsuranceDue] = useState('');
  const isDemo = user?.id.startsWith('usr_demo_') ?? false;

  useEffect(() => () => {
    JuryLiveDemoSimulator.stopSimulation();
    if (isDemo) setLiveDrivers(demoLiveDrivers);
  }, [isDemo, setLiveDrivers]);

  function toggleJurySimulation() {
    if (!isDemo || user?.role !== 'manager') return;
    if (JuryLiveDemoSimulator.isRunning()) {
      JuryLiveDemoSimulator.stopSimulation();
      setJurySimulationRunning(false);
      setLiveDrivers(demoLiveDrivers);
      return;
    }
    try {
      JuryLiveDemoSimulator.startSimulation(
        (frames) => setLiveDrivers(demoFramesToLiveDrivers(frames)),
        (notification) => sendNotification({
          kind: notification.kind,
          title: notification.title,
          body: notification.body,
          severity: notification.severity,
        }),
      );
      setJurySimulationRunning(true);
    } catch (error) {
      Alert.alert('Demo başlatılamadı', error instanceof Error ? error.message : 'Demo modu doğrulanamadı.');
    }
  }
  const serviceStorageKey = `@seferi/service-history:${encodeURIComponent(user?.companyCode ?? user?.id ?? 'unknown')}:v1`;
  const fuelStorageKey = `@seferi/fuel-history:${encodeURIComponent(user?.companyCode ?? user?.id ?? 'unknown')}:v1`;
  const revenueStorageKey = `@seferi/revenue-history:${encodeURIComponent(user?.companyCode ?? user?.id ?? 'unknown')}:v1`;
  useEffect(() => {
    if (isDemo) {
      let active = true;
      AsyncStorage.getItem(serviceStorageKey).then((raw) => {
        if (!active || !raw) return;
        try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) setServiceRecords(parsed); } catch { /* ignore invalid local cache */ }
      }).catch(() => undefined);
      return () => { active = false; };
    }

    if (!user?.companyCode) {
      setServiceRecords([]);
      return;
    }

    setServiceSyncError(null);
    return watchCompanyServiceRecords(
      user.companyCode,
      setServiceRecords,
      (error) => setServiceSyncError(error.code === 'permission-denied'
        ? 'Bulut kayıtları için güncel Firestore güvenlik kuralları henüz etkin değil.'
        : 'Servis kayıtları Firebase ile eşitlenemedi. Bağlantınızı kontrol edin.'),
    );
  }, [isDemo, serviceStorageKey, user?.companyCode]);

  useEffect(() => {
    setFuelRecords([]);
    if (isDemo) {
      let active = true;
      AsyncStorage.getItem(fuelStorageKey).then((raw) => {
        if (!active || !raw) return;
        try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) setFuelRecords(parsed); } catch { /* ignore invalid local cache */ }
      }).catch(() => undefined);
      return () => { active = false; };
    }

    if (!user?.companyCode) {
      setFuelRecords([]);
      return;
    }

    setFuelSyncError(null);
    return watchCompanyFuelRecords(
      user.companyCode,
      setFuelRecords,
      (error) => setFuelSyncError(error.code === 'permission-denied'
        ? 'Yakıt kayıtları için güncel Firestore güvenlik kuralları henüz etkin değil.'
        : 'Yakıt kayıtları Firebase ile eşitlenemedi. Bağlantınızı kontrol edin.'),
    );
  }, [fuelStorageKey, isDemo, user?.companyCode]);

  useEffect(() => {
    setRevenueRecords([]);
    if (isDemo) {
      let active = true;
      AsyncStorage.getItem(revenueStorageKey).then((raw) => {
        if (!active || !raw) return;
        try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) setRevenueRecords(parsed); } catch { /* ignore invalid local cache */ }
      }).catch(() => undefined);
      return () => { active = false; };
    }
    if (!user?.companyCode) return;
    setRevenueSyncError(null);
    return watchCompanyRevenueRecords(
      user.companyCode,
      setRevenueRecords,
      (error) => setRevenueSyncError(error.code === 'permission-denied'
        ? 'Fatura kayıtları için V13 Firestore kuralları henüz etkin değil.'
        : 'Fatura kayıtları Firebase ile eşitlenemedi. Bağlantınızı kontrol edin.'),
    );
  }, [isDemo, revenueStorageKey, user?.companyCode]);

  async function saveFuelRecord() {
    const vehicle = vehicles.find((item) => item.id === fuelVehicleId) ?? vehicles[0];
    const liters = Number(fuelLiters.replace(',', '.'));
    const cost = Number(fuelCost.replace(',', '.'));
    const meter = Number(fuelOdometer.replace(',', '.'));
    if (!vehicle) { Alert.alert('Araç bulunamadı', 'Önce filoya araç ekleyin.'); return; }
    if (!isValidOptionalDate(fuelDate) || !fuelDate.trim() || !Number.isFinite(liters) || liters <= 0 || !Number.isFinite(cost) || cost < 0 || !Number.isFinite(meter) || meter <= 0) {
      Alert.alert('Bilgileri kontrol edin', 'Geçerli tarih, litre, tutar ve kilometre bilgilerini girin.'); return;
    }
    if (liters > 10000 || cost > 1000000000 || meter > 1000000000) {
      Alert.alert('Değer sınırı aşıldı', 'Litre, tutar veya kilometre değeri izin verilen sınırın üzerinde.'); return;
    }
    const record: Omit<FuelRecord, 'id'> = { vehicleId: vehicle.id, plate: vehicle.plate, date: fuelDate.trim(), liters, cost, odometer: meter, fullTank: fuelFullTank };
    try {
      if (isDemo) {
        const localRecord: FuelRecord = { ...record, id: `${Date.now()}` };
        const next = [localRecord, ...fuelRecords].slice(0, 200);
        await AsyncStorage.setItem(fuelStorageKey, JSON.stringify(next));
        setFuelRecords(next);
      } else {
        if (!user?.companyCode || !user.id) throw new Error('Şirket oturumu bulunamadı.');
        await createCompanyFuelRecord(user.companyCode, user.id, record);
      }
      setFuelLiters(''); setFuelCost(''); setFuelOdometer('');
      Alert.alert('Yakıt kaydı eklendi', isDemo
        ? `${vehicle.plate} yakıt geçmişine demo cihazında kaydedildi.`
        : `${vehicle.plate} yakıt geçmişine şirket bulutuna kaydedildi.`);
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      Alert.alert('Kaydedilemedi', code === 'permission-denied'
        ? 'Firebase güvenlik kuralları bu kayda henüz izin vermiyor. Yerel firestore.rules güncellemesi uygulanmalı.'
        : 'Yakıt kaydı kaydedilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.');
    }
  }

  async function saveRevenueRecord() {
    const completedTrips = trips.filter((trip) => Boolean(trip.endTime));
    const trip = completedTrips.find((item) => item.id === invoiceTripId) ?? completedTrips[0];
    const amount = Number(invoiceAmount.replace(',', '.'));
    if (!trip) { Alert.alert('Tamamlanan sefer yok', 'Önce en az bir seferi tamamlayın.'); return; }
    if (!invoiceCustomer.trim() || !invoiceNo.trim() || !isValidOptionalDate(invoiceIssueDate) || !invoiceIssueDate.trim() || !isValidOptionalDate(invoiceDueDate) || !invoiceDueDate.trim() || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
      Alert.alert('Fatura bilgilerini kontrol edin', 'Müşteri, fatura numarası, geçerli tarihler ve 0–1.000.000.000 ₺ aralığında tutar girin.'); return;
    }
    if (invoiceDueDate < invoiceIssueDate) { Alert.alert('Vade tarihi geçersiz', 'Vade tarihi fatura tarihinden önce olamaz.'); return; }
    const record: Omit<RevenueRecord, 'id'> = {
      tripId: trip.id, vehicleId: trip.vehicleId, plate: trip.plate,
      routeLabel: `${trip.routeFrom} → ${trip.routeTo}`,
      customerName: invoiceCustomer.trim(), invoiceNo: invoiceNo.trim(),
      issueDate: invoiceIssueDate.trim(), dueDate: invoiceDueDate.trim(),
      amount, paidAmount: 0, note: invoiceNote.trim(),
    };
    try {
      if (isDemo) {
        const localRecord: RevenueRecord = { ...record, id: `${Date.now()}` };
        const next = [localRecord, ...revenueRecords].slice(0, 200);
        await AsyncStorage.setItem(revenueStorageKey, JSON.stringify(next));
        setRevenueRecords(next);
      } else {
        if (!user?.companyCode || !user.id) throw new Error('Şirket oturumu bulunamadı.');
        await createCompanyRevenueRecord(user.companyCode, user.id, record);
      }
      setInvoiceCustomer(''); setInvoiceNo(''); setInvoiceAmount(''); setInvoiceNote('');
      Alert.alert('Fatura kaydedildi', isDemo ? 'Demo fatura yalnızca bu cihazda saklandı.' : 'Fatura şirket bulutuna kaydedildi.');
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      Alert.alert('Fatura kaydedilemedi', code === 'permission-denied'
        ? 'Firebase güvenlik kuralları için V13 firestore.rules dosyası henüz uygulanmamış olabilir.'
        : 'Fatura kaydı tamamlanamadı. Bilgileri ve bağlantıyı kontrol edin.');
    }
  }

  async function saveRevenuePayment(record: RevenueRecord) {
    const addition = Number(paymentAmount.replace(',', '.'));
    const nextPaid = record.paidAmount + addition;
    if (!Number.isFinite(addition) || addition <= 0 || nextPaid > record.amount) {
      Alert.alert('Tahsilat tutarını kontrol edin', `Kalan alacak ${formatNumber(Math.max(0, record.amount - record.paidAmount))} ₺. Girilen tutar bunu aşamaz.`); return;
    }
    try {
      if (isDemo) {
        const next = revenueRecords.map((item) => item.id === record.id ? { ...item, paidAmount: nextPaid } : item);
        await AsyncStorage.setItem(revenueStorageKey, JSON.stringify(next));
        setRevenueRecords(next);
      } else {
        if (!user?.companyCode || !user.id) throw new Error('Şirket oturumu bulunamadı.');
        await updateCompanyRevenuePaidAmount(user.companyCode, record.id, user.id, nextPaid);
      }
      setPaymentAmount(''); setPaymentRecordId(null);
      Alert.alert('Tahsilat kaydedildi', `${formatNumber(addition)} ₺ ödeme işlendi.`);
    } catch {
      Alert.alert('Tahsilat kaydedilemedi', 'Firebase iznini ve internet bağlantısını kontrol edin.');
    }
  }

  const fuelAnalytics = useMemo(() => {
    const totalCost = fuelRecords.reduce((sum, record) => sum + record.cost, 0);
    const totalLiters = fuelRecords.reduce((sum, record) => sum + record.liters, 0);
    const byVehicle = vehicles.map((vehicle) => {
      const rows = fuelRecords.filter((record) => record.vehicleId === vehicle.id).sort((a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date));
      const fullTanks = rows.filter((record) => record.fullTank);
      let measuredKm = 0;
      let measuredLiters = 0;
      let measuredCost = 0;
      for (let index = 1; index < fullTanks.length; index += 1) {
        const previous = fullTanks[index - 1];
        const current = fullTanks[index];
        const distance = current.odometer - previous.odometer;
        if (distance > 0) {
          measuredKm += distance;
          measuredLiters += current.liters;
          measuredCost += current.cost;
        }
      }
      return {
        id: vehicle.id,
        plate: vehicle.plate,
        totalCost: rows.reduce((sum, record) => sum + record.cost, 0),
        totalLiters: rows.reduce((sum, record) => sum + record.liters, 0),
        recordCount: rows.length,
        measuredKm,
        consumption: measuredKm > 0 ? (measuredLiters / measuredKm) * 100 : null,
        fuelCostPerKm: measuredKm > 0 ? measuredCost / measuredKm : null,
      };
    }).filter((item) => item.recordCount > 0).sort((a, b) => b.totalCost - a.totalCost);
    const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const currentMonthCost = fuelRecords.filter((record) => record.date.slice(0, 7) === currentMonth).reduce((sum, record) => sum + record.cost, 0);
    const measured = byVehicle.filter((item) => item.measuredKm > 0);
    const measuredKm = measured.reduce((sum, item) => sum + item.measuredKm, 0);
    const measuredLiters = measured.reduce((sum, item) => sum + (item.consumption ?? 0) * item.measuredKm / 100, 0);
    const measuredCost = measured.reduce((sum, item) => sum + (item.fuelCostPerKm ?? 0) * item.measuredKm, 0);
    return {
      totalCost,
      totalLiters,
      currentMonthCost,
      averagePrice: totalLiters > 0 ? totalCost / totalLiters : null,
      consumption: measuredKm > 0 ? measuredLiters / measuredKm * 100 : null,
      costPerKm: measuredKm > 0 ? measuredCost / measuredKm : null,
      vehicleTotals: byVehicle.slice(0, 5),
      recordCount: fuelRecords.length,
    };
  }, [fuelRecords, vehicles]);

  async function saveServiceRecord() {
    const vehicle = vehicles.find((item) => item.id === serviceVehicleId) ?? vehicles[0];
    if (!vehicle) { Alert.alert('Araç bulunamadı', 'Önce filoya araç ekleyin.'); return; }
    if (!serviceTitle.trim() || !isValidOptionalDate(serviceDate) || !serviceDate.trim()) {
      Alert.alert('Bilgileri kontrol edin', 'İşlem adı ve YYYY-AA-GG biçiminde servis tarihi gerekli.'); return;
    }
    const record = { vehicleId: vehicle.id, plate: vehicle.plate, title: serviceTitle.trim(), provider: serviceProvider.trim(), date: serviceDate.trim(), cost: Math.max(0, Number(serviceCost) || 0), odometer: Math.max(0, Number(serviceOdometer) || vehicle.odometerKm), note: serviceNote.trim() };
    try {
      if (isDemo) {
        const localRecord: ServiceRecord = { ...record, id: `${Date.now()}` };
        const next = [localRecord, ...serviceRecords].slice(0, 100);
        await AsyncStorage.setItem(serviceStorageKey, JSON.stringify(next));
        setServiceRecords(next);
      } else {
        if (!user?.companyCode || !user.id) throw new Error('Şirket oturumu bulunamadı.');
        await createCompanyServiceRecord(user.companyCode, user.id, record);
      }
      setServiceProvider(''); setServiceCost(''); setServiceNote('');
      Alert.alert('Servis kaydı eklendi', isDemo
        ? `${vehicle.plate} bakım geçmişine demo cihazında kaydedildi.`
        : `${vehicle.plate} bakım geçmişine şirket bulutuna kaydedildi.`);
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      Alert.alert('Kaydedilemedi', code === 'permission-denied'
        ? 'Firebase güvenlik kuralları bu kayda henüz izin vermiyor. Yerel firestore.rules güncellemesi uygulanmalı.'
        : 'Servis kaydı kaydedilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.');
    }
  }

  const serviceCostAnalytics = useMemo(() => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const totalCost = serviceRecords.reduce((sum, record) => sum + record.cost, 0);
    const currentMonthCost = serviceRecords
      .filter((record) => record.date.slice(0, 7) === currentMonth)
      .reduce((sum, record) => sum + record.cost, 0);
    const vehicleTotals = vehicles.map((vehicle) => {
      const records = serviceRecords.filter((record) => record.vehicleId === vehicle.id);
      return {
        id: vehicle.id,
        plate: vehicle.plate,
        cost: records.reduce((sum, record) => sum + record.cost, 0),
        count: records.length,
      };
    }).filter((item) => item.count > 0).sort((a, b) => b.cost - a.cost);
    const monthly = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return {
        key,
        label: date.toLocaleDateString('tr-TR', { month: 'short' }).replace('.', ''),
        cost: serviceRecords
          .filter((record) => record.date.slice(0, 7) === key)
          .reduce((sum, record) => sum + record.cost, 0),
      };
    });
    return {
      totalCost,
      currentMonthCost,
      averageCost: serviceRecords.length ? totalCost / serviceRecords.length : 0,
      recordCount: serviceRecords.length,
      vehicleTotals: vehicleTotals.slice(0, 3),
      monthly,
      maxMonthlyCost: Math.max(1, ...monthly.map((item) => item.cost)),
    };
  }, [serviceRecords, vehicles]);

  const operatingCostAnalytics = useMemo(() => {
    const completedTrips = trips.filter((trip) => trip.endTime && Number.isFinite(trip.distanceKm) && trip.distanceKm > 0);
    const totalDistanceKm = completedTrips.reduce((sum, trip) => sum + trip.distanceKm, 0);
    const totalFuelCost = fuelRecords.reduce((sum, record) => sum + record.cost, 0);
    const totalServiceCost = serviceRecords.reduce((sum, record) => sum + record.cost, 0);
    const totalRecordedCost = totalFuelCost + totalServiceCost;
    const vehicleRows = vehicles.map((vehicle) => {
      const distanceKm = completedTrips.filter((trip) => trip.vehicleId === vehicle.id)
        .reduce((sum, trip) => sum + trip.distanceKm, 0);
      const fuelCost = fuelRecords.filter((record) => record.vehicleId === vehicle.id)
        .reduce((sum, record) => sum + record.cost, 0);
      const serviceCost = serviceRecords.filter((record) => record.vehicleId === vehicle.id)
        .reduce((sum, record) => sum + record.cost, 0);
      const recordedCost = fuelCost + serviceCost;
      return { id: vehicle.id, plate: vehicle.plate, distanceKm, fuelCost, serviceCost, recordedCost,
        costPerKm: distanceKm > 0 ? recordedCost / distanceKm : null };
    }).filter((item) => item.distanceKm > 0 || item.recordedCost > 0)
      .sort((a, b) => b.recordedCost - a.recordedCost);
    return { totalDistanceKm, totalFuelCost, totalServiceCost, totalRecordedCost,
      costPerKm: totalDistanceKm > 0 ? totalRecordedCost / totalDistanceKm : null,
      completedTripCount: completedTrips.length, vehicleRows };
  }, [trips, vehicles, fuelRecords, serviceRecords]);

  const revenueAnalytics = useMemo(() => {
    const totalInvoiced = revenueRecords.reduce((sum, item) => sum + item.amount, 0);
    const totalCollected = revenueRecords.reduce((sum, item) => sum + item.paidAmount, 0);
    const receivable = Math.max(0, totalInvoiced - totalCollected);
    const today = localDateKey();
    const overdue = revenueRecords.filter((item) => item.dueDate < today && item.paidAmount < item.amount)
      .reduce((sum, item) => sum + (item.amount - item.paidAmount), 0);
    // The report is explicitly month-to-date. Do not silently combine every month
    // between the oldest and newest invoice into one misleading 'period' figure.
    const currentMonth = today.slice(0, 7);
    const periodStart = `${currentMonth}-01`;
    const inPeriod = (date: string) => date >= periodStart && date <= today;
    const periodFuel = fuelRecords.filter((item) => inPeriod(item.date)).reduce((sum, item) => sum + item.cost, 0);
    const periodService = serviceRecords.filter((item) => inPeriod(item.date)).reduce((sum, item) => sum + item.cost, 0);
    const periodRevenue = revenueRecords.filter((item) => inPeriod(item.issueDate)).reduce((sum, item) => sum + item.amount, 0);
    const periodExpenses = periodFuel + periodService;
    const vehicleRows = vehicles.map((vehicle) => {
      const revenue = revenueRecords.filter((item) => item.vehicleId === vehicle.id && inPeriod(item.issueDate)).reduce((sum, item) => sum + item.amount, 0);
      const fuel = fuelRecords.filter((item) => item.vehicleId === vehicle.id && inPeriod(item.date)).reduce((sum, item) => sum + item.cost, 0);
      const service = serviceRecords.filter((item) => item.vehicleId === vehicle.id && inPeriod(item.date)).reduce((sum, item) => sum + item.cost, 0);
      return { id: vehicle.id, plate: vehicle.plate, revenue, fuel, service, net: revenue - fuel - service };
    }).filter((item) => item.revenue > 0 || item.fuel > 0 || item.service > 0).sort((a, b) => b.net - a.net);
    return {
      totalInvoiced, totalCollected, receivable, overdue, invoiceCount: revenueRecords.length,
      periodStart, periodRevenue, periodFuel, periodService, periodExpenses,
      periodNet: periodRevenue - periodExpenses, vehicleRows,
    };
  }, [revenueRecords, fuelRecords, serviceRecords, vehicles]);

  const driverAnalytics = drivers.map((driver) => {
    const rows = trips.filter((trip) => trip.driverId === driver.id);
    const score = rows.length ? Math.round(rows.reduce((sum, trip) => sum + trip.drivingScore, 0) / rows.length) : null;
    const distance = rows.reduce((sum, trip) => sum + trip.distanceKm, 0);
    const incidents = rows.reduce((sum, trip) => sum + trip.events.filter((event) => ['hard_brake','hard_acceleration','speeding','collision'].includes(event.type)).length, 0);
    return { ...driver, tripCount: rows.length, score, distance, incidents };
  }).sort((a,b) => (b.score ?? -1) - (a.score ?? -1));

  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [tripFrom, setTripFrom] = useState('');
  const [tripTo, setTripTo] = useState('');
  const [tripOffset, setTripOffset] = useState(1);
  const [tripNote, setTripNote] = useState('');
  const [pendingDrivers, setPendingDrivers] = useState<PendingDriver[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (isDemo || !user?.companyCode || user.role !== 'manager') return;
    return watchPendingDrivers(
      user.companyCode,
      setPendingDrivers,
      (err) => console.warn('[fleet] bekleyen sürücüler dinlenemedi', err),
    );
  }, [isDemo, user]);

  const currentTypeConfig = useMemo(
    () => VEHICLE_CATALOG.find((cat) => cat.type === selectedType) ?? VEHICLE_CATALOG[0],
    [selectedType],
  );

  const currentBrandConfig = useMemo(
    () => currentTypeConfig.brands.find((b) => b.name === selectedBrand) ?? currentTypeConfig.brands[0],
    [currentTypeConfig, selectedBrand],
  );

  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? null;
  const selectedDriver = drivers.find((driver) => driver.id === selectedDriverId) ?? null;

  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('tr-TR');
    if (!search) return vehicles;
    return vehicles.filter(
      (vehicle) =>
        vehicle.plate.toLocaleLowerCase('tr-TR').includes(search) ||
        `${vehicle.brand} ${vehicle.model}`.toLocaleLowerCase('tr-TR').includes(search) ||
        (vehicle.driverName ?? '').toLocaleLowerCase('tr-TR').includes(search),
    );
  }, [query, vehicles]);

  const activeAssignments = assignments.filter((assignment) => assignment.status === 'assigned');
  const upcomingDeadlines = useMemo(() => {
    const fields = [
      { key: 'maintenanceDue' as const, label: 'Bakım' },
      { key: 'inspectionDue' as const, label: 'Muayene' },
      { key: 'insuranceDue' as const, label: 'Sigorta' },
    ];
    return vehicles.flatMap((vehicle) => fields.flatMap((field) => {
      const due = vehicle[field.key];
      if (!due) return [];
      const days = daysUntil(due);
      return days <= 30
        ? [{ id: `${vehicle.id}-${field.key}`, plate: vehicle.plate, label: field.label, due, days }]
        : [];
    })).sort((a, b) => a.days - b.days).slice(0, 6);
  }, [vehicles]);

  function openAdd() {
    setPlate('');
    setSelectedType('Çekici');
    setSelectedBrand('Ford Trucks');
    setSelectedModel('F-MAX 500');
    setFuelConsumption('31.5');
    setOdometer('');
    setColdChain(false);
    setNewStatus('idle');
    setMaintenanceDue(isDemo ? addDays(30).slice(0, 10) : '');
    setInspectionDue(isDemo ? addDays(180).slice(0, 10) : '');
    setInsuranceDue(isDemo ? addDays(365).slice(0, 10) : '');
    setMode('add');
  }

  function handleTypeChange(type: VehicleTypeOption) {
    setSelectedType(type);
    const cat = VEHICLE_CATALOG.find((c) => c.type === type) ?? VEHICLE_CATALOG[0];
    const firstBrand = cat.brands[0];
    setSelectedBrand(firstBrand.name);
    const firstModel = firstBrand.models[0];
    setSelectedModel(firstModel.name);
    setFuelConsumption(String(firstModel.defaultFuelConsumption));
  }

  function handleBrandChange(brandName: string) {
    setSelectedBrand(brandName);
    const brandObj = currentTypeConfig.brands.find((b) => b.name === brandName) ?? currentTypeConfig.brands[0];
    const firstModel = brandObj.models[0];
    setSelectedModel(firstModel.name);
    setFuelConsumption(String(firstModel.defaultFuelConsumption));
  }

  function handleModelChange(modelName: string) {
    setSelectedModel(modelName);
    const modelObj = currentBrandConfig.models.find((m) => m.name === modelName);
    if (modelObj) {
      setFuelConsumption(String(modelObj.defaultFuelConsumption));
    }
  }

  function openAssign(vehicle: Vehicle) {
    setSelectedVehicleId(vehicle.id);
    setSelectedDriverId(vehicle.driverId ?? null);
    setMode('assign');
  }

  function openTrip(vehicle: Vehicle) {
    setSelectedVehicleId(vehicle.id);
    setSelectedDriverId(vehicle.driverId ?? null);
    setTripFrom('');
    setTripTo('');
    setTripOffset(1);
    setTripNote('');
    setMode('trip');
  }

  function closeModal() {
    setMode(null);
    setSelectedVehicleId(null);
    setSelectedDriverId(null);
  }

  async function submitVehicle() {
    if (savingRef.current) return;
    if (plate.trim().length < 5 || selectedBrand.trim().length < 2 || selectedModel.trim().length < 1) {
      Alert.alert('Eksik araç bilgisi', 'Plaka, marka ve model alanlarını doldurun.');
      return;
    }
    if (![maintenanceDue, inspectionDue, insuranceDue].every(isValidOptionalDate)) {
      Alert.alert('Tarih biçimi geçersiz', 'Belge ve bakım tarihlerini YYYY-AA-GG biçiminde girin.');
      return;
    }
    savingRef.current = true;
    try {
      const vehicle = await addVehicle({
        plate: plate.trim().toLocaleUpperCase('tr-TR'),
        brand: selectedBrand.trim(),
        model: selectedModel.trim(),
        type: selectedType,
        coldChain,
        fuelConsumption: clamp(Number(fuelConsumption) || 30, 5, 90),
        odometerKm: Math.max(0, Math.round(Number(odometer) || 0)),
        status: newStatus,
        maintenanceDue: maintenanceDue.trim(),
        inspectionDue: inspectionDue.trim(),
        insuranceDue: insuranceDue.trim(),
        driverId: undefined,
        driverName: undefined,
      });
      closeModal();
      Alert.alert('Araç eklendi', `${vehicle.plate} şirkete kaydedildi. Sürücü ataması yapabilirsiniz.`);
    } catch {
      Alert.alert('Araç kaydedilemedi', 'Firebase bağlantısını ve şirket yöneticisi yetkisini kontrol edin.');
    } finally {
      savingRef.current = false;
    }
  }

  async function submitAssign() {
    if (savingRef.current) return;
    if (!selectedVehicle || !selectedDriver) {
      Alert.alert('Seçim eksik', 'Araç ve sürücü seçin.');
      return;
    }
    savingRef.current = true;
    try {
      await assignDriver(selectedVehicle.id, selectedDriver.id, selectedDriver.name);
      closeModal();
      Alert.alert('Atama tamamlandı', `${selectedDriver.name} → ${selectedVehicle.plate}`);
    } catch {
      Alert.alert('Atama kaydedilemedi', 'Şirket erişimini, sürücü hesabını ve bağlantıyı kontrol edin.');
    } finally {
      savingRef.current = false;
    }
  }

  async function submitTrip() {
    if (savingRef.current) return;
    if (!selectedVehicle || !selectedDriver) {
      Alert.alert('Seçim eksik', 'Araç ve sürücü seçin.');
      return;
    }
    if (tripFrom.trim().length < 3 || tripTo.trim().length < 3) {
      Alert.alert('Güzergâh eksik', 'Çıkış ve varış noktalarını girin.');
      return;
    }
    savingRef.current = true;
    try {
      await assignTrip({
        driverId: selectedDriver.id,
        driverName: selectedDriver.name,
        vehicleId: selectedVehicle.id,
        plate: selectedVehicle.plate,
        vehicleLabel: `${selectedVehicle.brand} ${selectedVehicle.model}`,
        routeFrom: tripFrom.trim(),
        routeTo: tripTo.trim(),
        plannedAt: plannedAtFor(tripOffset),
        note: tripNote.trim() || undefined,
        companyCode: user?.companyCode ?? '',
      });
      closeModal();
      Alert.alert(
        'Sefer atandı',
        `${selectedDriver.name} • ${selectedVehicle.plate}\n${tripFrom.trim()} → ${tripTo.trim()}\n${offsetLabel(tripOffset)}`,
      );
    } catch {
      Alert.alert('Sefer atanamadı', 'Araç-sürücü atamasını ve şirket yetkisini kontrol edip yeniden deneyin.');
    } finally {
      savingRef.current = false;
    }
  }

  async function handleApproveDriver(driver: PendingDriver) {
    if (!user?.companyCode || !user?.companyName) return;
    setApprovingId(driver.id);
    try {
      await approveDriver({
        driverUid: driver.id,
        companyCode: user.companyCode,
        companyName: user.companyName,
      });
      Alert.alert('Sürücü onaylandı', `${driver.name} başarıyla filoya kabul edildi.`);
    } catch (err) {
      Alert.alert('Hata', err instanceof Error ? err.message : 'Sürücü onaylanamadı.');
    } finally {
      setApprovingId(null);
    }
  }

  async function handleRejectDriver(driver: PendingDriver) {
    Alert.alert('Başvuruyu Reddet', `${driver.name} adlı sürücünün şirket katılım talebini reddetmek istiyor musunuz?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Reddet',
        style: 'destructive',
        onPress: async () => {
          try {
            await rejectDriver(driver.id);
          } catch {
            Alert.alert('Hata', 'İşlem gerçekleştirilemedi.');
          }
        },
      },
    ]);
  }

  const activeCount = vehicles.filter((vehicle) => vehicle.status === 'active').length;
  const maintenanceCount = vehicles.filter((vehicle) => vehicle.status === 'maintenance').length;
  const unassignedCount = vehicles.filter((vehicle) => !vehicle.driverId).length;

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow="FİLO YÖNETİMİ"
          right={
            <Pressable onPress={openAdd} style={styles.addHeaderButton} hitSlop={6}>
              <Ionicons color={colors.backgroundDeep} name="add" size={20} />
            </Pressable>
          }
          subtitle={`${user?.companyName ?? 'Filo'} • araç tanımlama, atama ve bakım takibi.`}
          title="Filo"
        />

        {isDemo && user?.role === 'manager' ? (
          <GlassCard padding={14} style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.turquoise, fontSize: 10, fontWeight: '900', letterSpacing: 1 }}>JÜRİ SUNUM MODU</Text>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', marginTop: 5 }}>Canlı Jüri Simülasyonu</Text>
                <Text style={{ color: colors.textMuted, fontSize: 10, marginTop: 3 }}>3 demo araç • hareketli GPS • senaryo uyarısı</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={toggleJurySimulation}
                style={{ backgroundColor: jurySimulationRunning ? colors.dangerSoft : 'rgba(53, 224, 232, 0.12)', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11 }}
              >
                <Text style={{ color: jurySimulationRunning ? colors.danger : colors.turquoise, fontSize: 10, fontWeight: '900' }}>
                  {jurySimulationRunning ? 'DURDUR' : 'JÜRİ SİMÜLASYONUNU BAŞLAT'}
                </Text>
              </Pressable>
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 9, marginTop: 8 }}>Gösterilen konumlar ve sıcaklıklar tamamen sentetiktir; gerçek araç takibi değildir.</Text>
          </GlassCard>
        ) : null}

        {vehiclesSyncError ? (
          <GlassCard padding={14} style={styles.syncErrorCard}>
            <Text style={styles.syncErrorText}>{vehiclesSyncError}</Text>
          </GlassCard>
        ) : null}

        {pendingDrivers.length > 0 ? (
          <>
            <SectionHeading
              subtitle={`${pendingDrivers.length} sürücü onay bekliyor`}
              title="Bekleyen Katılım Başvuruları"
            />
            {pendingDrivers.map((driver) => (
              <GlassCard key={driver.id} padding={14} style={styles.pendingCard}>
                <View style={styles.pendingTop}>
                  <Avatar name={driver.name} size={36} tone="warning" />
                  <View style={styles.pendingText}>
                    <Text style={styles.pendingName}>{driver.name}</Text>
                    <Text style={styles.pendingEmail}>{driver.email}</Text>
                  </View>
                  <Pill label="ONAY BEKLİYOR" tone="warning" />
                </View>
                <View style={styles.pendingActions}>
                  <PrimaryButton
                    compact
                    icon="checkmark"
                    loading={approvingId === driver.id}
                    onPress={() => void handleApproveDriver(driver)}
                    title="ONAYLA"
                  />
                  <GhostButton
                    icon="close"
                    onPress={() => void handleRejectDriver(driver)}
                    title="Reddet"
                    tone="danger"
                  />
                </View>
              </GlassCard>
            ))}
          </>
        ) : null}

        <View style={styles.summaryRow}>
          <GlassCard padding={14} style={styles.summaryTile}>
            <Text style={styles.summaryLabel}>TOPLAM ARAÇ</Text>
            <Text style={styles.summaryValue}>{vehicles.length}</Text>
            <Text style={styles.summaryHint}>{unassignedCount} atanmamış</Text>
          </GlassCard>
          <GlassCard padding={14} style={styles.summaryTile}>
            <Text style={styles.summaryLabel}>SEFERDE</Text>
            <Text style={[styles.summaryValue, { color: colors.turquoise }]}>{activeCount}</Text>
            <Text style={styles.summaryHint}>Canlı takipte</Text>
          </GlassCard>
          <GlassCard padding={14} style={styles.summaryTile}>
            <Text style={styles.summaryLabel}>BAKIMDA</Text>
            <Text style={[styles.summaryValue, { color: colors.warning }]}>{maintenanceCount}</Text>
            <Text style={styles.summaryHint}>Servis planı</Text>
          </GlassCard>
        </View>

        {upcomingDeadlines.length > 0 ? (
          <>
            <SectionHeading
              subtitle="30 gün içinde yaklaşan veya geciken kayıtlar"
              title="Bakım ve belge takvimi"
            />
            <GlassCard padding={14} style={styles.deadlineCard}>
              {upcomingDeadlines.map((item, index) => (
                <View
                  key={item.id}
                  style={[styles.deadlineRow, index < upcomingDeadlines.length - 1 && styles.deadlineDivider]}
                >
                  <View style={styles.deadlineIcon}>
                    <Ionicons
                      color={item.days < 0 ? colors.danger : item.days <= 7 ? colors.warning : colors.info}
                      name={item.label === 'Bakım' ? 'construct-outline' : item.label === 'Muayene' ? 'document-text-outline' : 'shield-checkmark-outline'}
                      size={16}
                    />
                  </View>
                  <View style={styles.deadlineText}>
                    <Text style={styles.deadlineTitle}>{item.plate} • {item.label}</Text>
                    <Text style={styles.deadlineDate}>{formatDateShort(item.due)}</Text>
                  </View>
                  <Pill
                    label={item.days < 0 ? `${Math.abs(item.days)} GÜN GECİKTİ` : item.days === 0 ? 'BUGÜN' : `${item.days} GÜN`}
                    tone={item.days < 0 ? 'danger' : item.days <= 7 ? 'warning' : 'info'}
                  />
                </View>
              ))}
            </GlassCard>
          </>
        ) : null}

        <View style={styles.quickActions}>
          <Pressable onPress={openAdd} style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}>
            <View style={[styles.quickIcon, { backgroundColor: 'rgba(53, 224, 232, 0.1)' }]}>
              <Ionicons color={colors.turquoise} name="add-circle-outline" size={18} />
            </View>
            <View style={styles.quickText}>
              <Text style={styles.quickTitle}>Araç ekle</Text>
              <Text style={styles.quickSubtitle}>Plaka ve katalogdan model seç</Text>
            </View>
            <Ionicons color={colors.textFaint} name="chevron-forward" size={14} />
          </Pressable>
          <Pressable
            onPress={() => {
              const vehicle = vehicles.find((item) => item.driverId) ?? vehicles[0];
              if (vehicle) {
                openTrip(vehicle);
              } else {
                Alert.alert('Araç yok', 'Önce filoya bir araç ekleyin.');
              }
            }}
            style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}
          >
            <View style={[styles.quickIcon, { backgroundColor: colors.violetSoft }]}>
              <Ionicons color={colors.violet} name="calendar-outline" size={18} />
            </View>
            <View style={styles.quickText}>
              <Text style={styles.quickTitle}>Sefer ata</Text>
              <Text style={styles.quickSubtitle}>{activeAssignments.length} aktif atama</Text>
            </View>
            <Ionicons color={colors.textFaint} name="chevron-forward" size={14} />
          </Pressable>
        </View>

        <GlassCard padding={12} style={styles.searchCard}>
          <Ionicons color={colors.textFaint} name="search-outline" size={16} />
          <TextField
            autoCapitalize="none"
            inputStyle={styles.searchInput}
            onChangeText={setQuery}
            placeholder="Plaka, araç veya sürücü ara…"
            value={query}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons color={colors.textMuted} name="close-circle" size={16} />
            </Pressable>
          ) : null}
        </GlassCard>

        <SectionHeading subtitle="Litre, tutar ve kilometre fişlerinden hesaplanır" title="Yakıt takibi" />
        <GlassCard padding={14} style={{ gap: 9 }}>
          <Text style={styles.fieldLabel}>ARAÇ</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {vehicles.map((item) => <Pressable key={item.id} onPress={() => setFuelVehicleId(item.id)} style={[styles.selectorChip, (fuelVehicleId || vehicles[0]?.id) === item.id && styles.selectorChipActive]}><Text style={[styles.selectorText, (fuelVehicleId || vehicles[0]?.id) === item.id && styles.selectorTextActive]}>{item.plate}</Text></Pressable>)}
          </ScrollView>
          <View style={styles.fieldRow}>
            <View style={styles.flex}><TextField label="TARİH (YYYY-AA-GG)" onChangeText={setFuelDate} value={fuelDate} placeholder="2026-12-13" /></View>
            <View style={styles.flex}><TextField label="LİTRE" keyboardType="decimal-pad" onChangeText={setFuelLiters} value={fuelLiters} placeholder="250" /></View>
          </View>
          <View style={styles.fieldRow}>
            <View style={styles.flex}><TextField label="TUTAR (₺)" keyboardType="decimal-pad" onChangeText={setFuelCost} value={fuelCost} placeholder="15000" /></View>
            <View style={styles.flex}><TextField label="KM SAYACI" keyboardType="numeric" onChangeText={setFuelOdometer} value={fuelOdometer} placeholder="Araç km" /></View>
          </View>
          <ToggleRow icon="water-outline" title="Depo tam doldu" description="Tüketim hesabı için tam dolum kayıtlarını işaretleyin." value={fuelFullTank} onValueChange={setFuelFullTank} tone="info" />
          <PrimaryButton compact icon="add" onPress={() => void saveFuelRecord()} title="Yakıt fişini kaydet" />
          <Text style={{ color: colors.textFaint, fontSize: 9 }}>{isDemo ? 'Demo yakıt kayıtları yalnızca bu cihazda saklanır.' : 'Gerçek şirket yakıt kayıtları Firebase üzerinden aynı şirkette senkronize edilir.'}</Text>
          {fuelSyncError ? <Text style={{ color: colors.warning, fontSize: 10 }}>{fuelSyncError}</Text> : null}
        </GlassCard>

        <SectionHeading subtitle="Kaydedilmiş yakıt fişlerinden hesaplanır" title="Yakıt ve km maliyeti" />
        <View style={styles.summaryRow}>
          <GlassCard padding={12} style={styles.summaryTile}>
            <Text style={styles.summaryLabel}>TOPLAM YAKIT</Text>
            <Text style={[styles.summaryValue, { fontSize: 19 }]}>{formatNumber(fuelAnalytics.totalCost)} ₺</Text>
            <Text style={styles.summaryHint}>{formatNumber(fuelAnalytics.totalLiters)} L · {fuelAnalytics.recordCount} fiş</Text>
          </GlassCard>
          <GlassCard padding={12} style={styles.summaryTile}>
            <Text style={styles.summaryLabel}>BU AY</Text>
            <Text style={[styles.summaryValue, { color: colors.turquoise, fontSize: 19 }]}>{formatNumber(fuelAnalytics.currentMonthCost)} ₺</Text>
            <Text style={styles.summaryHint}>Yakıt gideri</Text>
          </GlassCard>
        </View>
        <GlassCard padding={14} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flex: 1, gap: 3 }}><Text style={styles.summaryLabel}>ORTALAMA LİTRE FİYATI</Text><Text style={{ color: colors.text, fontSize: 17, fontWeight: '900' }}>{fuelAnalytics.averagePrice === null ? '—' : `${formatNumber(fuelAnalytics.averagePrice)} ₺/L`}</Text></View>
            <View style={{ flex: 1, gap: 3 }}><Text style={styles.summaryLabel}>YAKIT MALİYETİ / KM</Text><Text style={{ color: colors.turquoise, fontSize: 17, fontWeight: '900' }}>{fuelAnalytics.costPerKm === null ? '—' : `${formatNumber(fuelAnalytics.costPerKm)} ₺/km`}</Text></View>
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Text style={styles.fieldLabel}>TAM DEPO ARASI ORTALAMA TÜKETİM</Text>
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: '900' }}>{fuelAnalytics.consumption === null ? 'Yeterli veri yok' : `${formatNumber(fuelAnalytics.consumption)} L/100 km`}</Text>
          <Text style={{ color: colors.textFaint, fontSize: 9 }}>Tüketim yalnızca artan kilometreyle eşleşen ardışık tam depo kayıtlarından hesaplanır. İlk tam depo kaydı başlangıç referansıdır; tek başına tüketim üretmez.</Text>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Text style={styles.fieldLabel}>ARAÇ BAZINDA YAKIT GİDERİ</Text>
          {fuelAnalytics.vehicleTotals.length ? fuelAnalytics.vehicleTotals.map((item) => (
            <View key={item.id} style={{ paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{item.plate}</Text><Text style={{ color: colors.text, fontSize: 11, fontWeight: '900' }}>{formatNumber(item.totalCost)} ₺</Text></View>
              <Text style={{ color: colors.textFaint, fontSize: 9 }}>{item.recordCount} fiş · {formatNumber(item.totalLiters)} L · {item.consumption === null ? 'Tüketim için 2 tam depo kaydı gerekli' : `${formatNumber(item.consumption)} L/100 km · ${formatNumber(item.fuelCostPerKm ?? 0)} ₺/km`}</Text>
            </View>
          )) : <Text style={{ color: colors.textFaint, fontSize: 10 }}>Yakıt analizi için ilk fişi kaydedin.</Text>}
        </GlassCard>

        <SectionHeading subtitle="Bakım, onarım ve servis geçmişi" title="Servis kayıtları" />
        <GlassCard padding={14} style={{ gap: 9 }}>
          <Text style={styles.fieldLabel}>ARAÇ</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {vehicles.map((item) => <Pressable key={item.id} onPress={() => setServiceVehicleId(item.id)} style={[styles.selectorChip, (serviceVehicleId || vehicles[0]?.id) === item.id && styles.selectorChipActive]}><Text style={[styles.selectorText, (serviceVehicleId || vehicles[0]?.id) === item.id && styles.selectorTextActive]}>{item.plate}</Text></Pressable>)}
          </ScrollView>
          <TextField label="İŞLEM" onChangeText={setServiceTitle} value={serviceTitle} placeholder="Periyodik bakım / lastik / onarım" />
          <View style={styles.fieldRow}>
            <View style={styles.flex}><TextField label="SERVİS" onChangeText={setServiceProvider} value={serviceProvider} placeholder="Servis adı" /></View>
            <View style={styles.flex}><TextField label="TARİH (YYYY-AA-GG)" onChangeText={setServiceDate} value={serviceDate} placeholder="2026-12-13" /></View>
          </View>
          <View style={styles.fieldRow}>
            <View style={styles.flex}><TextField label="TUTAR (₺)" keyboardType="numeric" onChangeText={setServiceCost} value={serviceCost} placeholder="0" /></View>
            <View style={styles.flex}><TextField label="KM" keyboardType="numeric" onChangeText={setServiceOdometer} value={serviceOdometer} placeholder="Mevcut km" /></View>
          </View>
          <TextField label="NOT" onChangeText={setServiceNote} value={serviceNote} placeholder="Yapılan işlem ve değişen parçalar" />
          <PrimaryButton compact icon="add" onPress={() => void saveServiceRecord()} title="Servis kaydını ekle" />
          {serviceRecords.length ? serviceRecords.slice(0,5).map((record) => <View key={record.id} style={{ paddingTop:9, borderTopWidth:1, borderTopColor:colors.border, gap:3 }}><Text style={{ color:colors.text, fontSize:12, fontWeight:'800' }}>{record.plate} • {record.title}</Text><Text style={{ color:colors.textMuted, fontSize:10 }}>{formatDateShort(record.date)} · {record.provider || 'Servis belirtilmedi'} · {formatNumber(record.odometer)} km {record.cost ? `· ${formatNumber(record.cost)} ₺` : ''}</Text>{record.note ? <Text style={{ color:colors.textFaint, fontSize:10 }}>{record.note}</Text> : null}</View>) : <Text style={{ color:colors.textFaint, fontSize:10 }}>Henüz servis geçmişi yok. İlk kaydı yukarıdan ekleyin.</Text>}
          <Text style={{ color:colors.textFaint, fontSize:9 }}>{isDemo ? 'Demo kayıtları yalnızca bu cihazda saklanır; gerçek şirket verileriyle paylaşılmaz.' : 'Gerçek şirket kayıtları Firebase üzerinden aynı şirketteki yöneticilerle senkronize edilir.'}</Text>
          {serviceSyncError ? <Text style={{ color:colors.warning, fontSize:10 }}>{serviceSyncError}</Text> : null}
        </GlassCard>

        <SectionHeading subtitle="Kayıtlı servis faturalarından hesaplanır" title="Bakım maliyet analizi" />
        <View style={styles.summaryRow}>
          <GlassCard padding={12} style={styles.summaryTile}>
            <Text style={styles.summaryLabel}>TOPLAM SERVİS</Text>
            <Text style={[styles.summaryValue, { fontSize: 19 }]}>{formatNumber(serviceCostAnalytics.totalCost)} ₺</Text>
            <Text style={styles.summaryHint}>{serviceCostAnalytics.recordCount} kayıt</Text>
          </GlassCard>
          <GlassCard padding={12} style={styles.summaryTile}>
            <Text style={styles.summaryLabel}>BU AY</Text>
            <Text style={[styles.summaryValue, { color: colors.turquoise, fontSize: 19 }]}>{formatNumber(serviceCostAnalytics.currentMonthCost)} ₺</Text>
            <Text style={styles.summaryHint}>Servis gideri</Text>
          </GlassCard>
        </View>
        <GlassCard padding={14} style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ gap: 3 }}>
              <Text style={styles.summaryLabel}>KAYIT BAŞINA ORTALAMA</Text>
              <Text style={{ color: colors.text, fontSize: 20, fontWeight: '900' }}>{formatNumber(serviceCostAnalytics.averageCost)} ₺</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 3 }}>
              <Text style={styles.summaryLabel}>EN YÜKSEK ARAÇ GİDERİ</Text>
              <Text style={{ color: colors.turquoise, fontSize: 13, fontWeight: '900' }}>{serviceCostAnalytics.vehicleTotals[0]?.plate ?? '—'}</Text>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Text style={styles.fieldLabel}>SON 6 AYIN SERVİS GİDERİ</Text>
          {serviceCostAnalytics.monthly.map((month) => (
            <View key={month.key} style={{ gap: 5 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '700' }}>{month.label}</Text>
                <Text style={{ color: colors.text, fontSize: 10, fontWeight: '800' }}>{formatNumber(month.cost)} ₺</Text>
              </View>
              <View style={{ height: 6, borderRadius: 6, backgroundColor: 'rgba(148, 207, 221, 0.10)', overflow: 'hidden' }}>
                <View style={{ width: `${Math.min(100, (month.cost / serviceCostAnalytics.maxMonthlyCost) * 100)}%`, height: 6, borderRadius: 6, backgroundColor: colors.turquoise }} />
              </View>
            </View>
          ))}
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Text style={styles.fieldLabel}>ARAÇ BAZINDA EN YÜKSEK GİDER</Text>
          {serviceCostAnalytics.vehicleTotals.length ? serviceCostAnalytics.vehicleTotals.map((item) => (
            <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ gap: 2 }}>
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{item.plate}</Text>
                <Text style={{ color: colors.textFaint, fontSize: 9 }}>{item.count} servis kaydı</Text>
              </View>
              <Text style={{ color: colors.text, fontSize: 11, fontWeight: '900' }}>{formatNumber(item.cost)} ₺</Text>
            </View>
          )) : <Text style={{ color: colors.textFaint, fontSize: 10 }}>Masraf analizi için tutar içeren servis kaydı ekleyin.</Text>}
          <Text style={{ color: colors.textFaint, fontSize: 9 }}>Rapor yalnızca kaydedilmiş servis tutarlarını kapsar; yakıt ve diğer işletme giderleri dahil değildir.</Text>
        </GlassCard>

        <SectionHeading subtitle="Kaydedilmiş yakıt + servis giderleri / tamamlanan sefer kilometresi" title="Filo işletme maliyeti" />
        <GlassCard padding={14} style={{ gap: 11 }}>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryTile, { flex: 1 }]}>
              <Text style={styles.summaryLabel}>KAYITLI TOPLAM GİDER</Text>
              <Text style={[styles.summaryValue, { fontSize: 19 }]}>{formatNumber(operatingCostAnalytics.totalRecordedCost)} ₺</Text>
              <Text style={styles.summaryHint}>Yakıt + servis</Text>
            </View>
            <View style={[styles.summaryTile, { flex: 1 }]}>
              <Text style={styles.summaryLabel}>GİDER / SEFER KM</Text>
              <Text style={[styles.summaryValue, { color: colors.turquoise, fontSize: 19 }]}>{operatingCostAnalytics.costPerKm === null ? '—' : `${formatNumber(operatingCostAnalytics.costPerKm)} ₺`}</Text>
              <Text style={styles.summaryHint}>Kayıtlı gider / toplam km</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={styles.summaryHint}>{operatingCostAnalytics.completedTripCount} tamamlanan sefer</Text>
            <Text style={styles.summaryHint}>{formatNumber(operatingCostAnalytics.totalDistanceKm)} km</Text>
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.summaryHint}>Yakıt gideri</Text><Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{formatNumber(operatingCostAnalytics.totalFuelCost)} ₺</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.summaryHint}>Servis gideri</Text><Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{formatNumber(operatingCostAnalytics.totalServiceCost)} ₺</Text></View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Text style={styles.fieldLabel}>ARAÇ BAZINDA İŞLETME MALİYETİ</Text>
          {operatingCostAnalytics.vehicleRows.length ? operatingCostAnalytics.vehicleRows.slice(0, 6).map((item) => (
            <View key={item.id} style={{ paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 3 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{item.plate}</Text>
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '900' }}>{formatNumber(item.recordedCost)} ₺</Text>
              </View>
              <Text style={{ color: colors.textFaint, fontSize: 9 }}>{formatNumber(item.distanceKm)} km · {item.costPerKm === null ? 'km maliyeti için sefer verisi yok' : `${formatNumber(item.costPerKm)} ₺/km`} · Yakıt {formatNumber(item.fuelCost)} ₺ · Servis {formatNumber(item.serviceCost)} ₺</Text>
            </View>
          )) : <Text style={{ color: colors.textFaint, fontSize: 10 }}>Rapor için yakıt, servis ve tamamlanmış sefer kayıtları gerekli.</Text>}
          <Text style={{ color: colors.textFaint, fontSize: 9 }}>Bu gösterge yalnızca kaydedilmiş yakıt ve servis giderlerini kullanır. Gelir, personel, otoyol, sigorta ve diğer giderler kayıtlı olmadığından net kâr hesaplanmaz. Yakıt fişleri ile sefer kilometreleri farklı tarih aralıklarını kapsayabilir; sonuç yaklaşık işletme göstergesidir.</Text>
        </GlassCard>

        <SectionHeading subtitle="Tamamlanan seferlere bağlı fatura ve tahsilat yönetimi" title="Sefer geliri ve faturalar" />
        <GlassCard padding={14} style={{ gap: 9 }}>
          <Text style={styles.fieldLabel}>TAMAMLANAN SEFER</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {trips.filter((trip) => Boolean(trip.endTime)).slice(0, 30).map((trip) => (
              <Pressable key={trip.id} onPress={() => setInvoiceTripId(trip.id)} style={[styles.selectorChip, (invoiceTripId || trips.find((item) => item.endTime)?.id) === trip.id && styles.selectorChipActive]}>
                <Text style={[styles.selectorText, (invoiceTripId || trips.find((item) => item.endTime)?.id) === trip.id && styles.selectorTextActive]}>{trip.plate} · {trip.routeTo}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <TextField label="MÜŞTERİ / FİRMA" onChangeText={setInvoiceCustomer} value={invoiceCustomer} placeholder="Müşteri adı" />
          <View style={styles.fieldRow}>
            <View style={styles.flex}><TextField label="FATURA NUMARASI" onChangeText={setInvoiceNo} value={invoiceNo} placeholder="SF-2026-001" /></View>
            <View style={styles.flex}><TextField label="TUTAR (₺)" keyboardType="decimal-pad" onChangeText={setInvoiceAmount} value={invoiceAmount} placeholder="45000" /></View>
          </View>
          <View style={styles.fieldRow}>
            <View style={styles.flex}><TextField label="FATURA TARİHİ" onChangeText={setInvoiceIssueDate} value={invoiceIssueDate} placeholder="YYYY-AA-GG" /></View>
            <View style={styles.flex}><TextField label="SON ÖDEME" onChangeText={setInvoiceDueDate} value={invoiceDueDate} placeholder="YYYY-AA-GG" /></View>
          </View>
          <TextField label="NOT (İSTEĞE BAĞLI)" onChangeText={setInvoiceNote} value={invoiceNote} placeholder="Fatura açıklaması" />
          <PrimaryButton compact icon="receipt-outline" onPress={() => void saveRevenueRecord()} title="Sefer faturasını kaydet" />
          <Text style={{ color: colors.textFaint, fontSize: 9 }}>{isDemo ? 'Demo faturalar yalnızca bu cihazda saklanır.' : 'Şirket faturaları Firebase üzerinde şirket üyeleriyle senkronize edilir.'}</Text>
          {revenueSyncError ? <Text style={{ color: colors.warning, fontSize: 10 }}>{revenueSyncError}</Text> : null}
        </GlassCard>

        <View style={styles.summaryRow}>
          <GlassCard padding={12} style={styles.summaryTile}><Text style={styles.summaryLabel}>FATURALANAN</Text><Text style={[styles.summaryValue, { fontSize: 18 }]}>{formatNumber(revenueAnalytics.totalInvoiced)} ₺</Text><Text style={styles.summaryHint}>{revenueAnalytics.invoiceCount} fatura</Text></GlassCard>
          <GlassCard padding={12} style={styles.summaryTile}><Text style={styles.summaryLabel}>TAHSİL EDİLEN</Text><Text style={[styles.summaryValue, { color: colors.turquoise, fontSize: 18 }]}>{formatNumber(revenueAnalytics.totalCollected)} ₺</Text><Text style={styles.summaryHint}>Kaydedilen ödemeler</Text></GlassCard>
        </View>
        <View style={styles.summaryRow}>
          <GlassCard padding={12} style={styles.summaryTile}><Text style={styles.summaryLabel}>KALAN ALACAK</Text><Text style={[styles.summaryValue, { color: colors.warning, fontSize: 18 }]}>{formatNumber(revenueAnalytics.receivable)} ₺</Text></GlassCard>
          <GlassCard padding={12} style={styles.summaryTile}><Text style={styles.summaryLabel}>VADESİ GEÇEN</Text><Text style={[styles.summaryValue, { color: colors.danger, fontSize: 18 }]}>{formatNumber(revenueAnalytics.overdue)} ₺</Text></GlassCard>
        </View>
        <GlassCard padding={14} style={{ gap: 10 }}>
          <Text style={styles.fieldLabel}>FATURA VE TAHSİLAT DURUMLARI</Text>
          {revenueRecords.length ? revenueRecords.slice(0, 8).map((record) => {
            const remaining = Math.max(0, record.amount - record.paidAmount);
            const status = remaining <= 0 ? 'TAM TAHSİL' : record.paidAmount > 0 ? 'KISMİ TAHSİL' : record.dueDate < localDateKey() ? 'VADESİ GEÇTİ' : 'BEKLİYOR';
            const statusTone = remaining <= 0 ? colors.success : record.paidAmount > 0 ? colors.turquoise : record.dueDate < localDateKey() ? colors.danger : colors.warning;
            return <View key={record.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, gap: 5 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '900', flex: 1 }}>{record.plate} · {record.invoiceNo}</Text><Text style={{ color: statusTone, fontSize: 9, fontWeight: '900' }}>{status}</Text></View>
              <Text style={{ color: colors.textMuted, fontSize: 10 }}>{record.customerName} · {record.routeLabel}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.summaryHint}>Fatura {formatNumber(record.amount)} ₺</Text><Text style={styles.summaryHint}>Kalan {formatNumber(remaining)} ₺</Text></View>
              {remaining > 0 ? <>
                {paymentRecordId === record.id ? <View style={styles.fieldRow}><View style={styles.flex}><TextField label="YENİ TAHSİLAT (₺)" keyboardType="decimal-pad" onChangeText={setPaymentAmount} value={paymentAmount} placeholder={formatNumber(remaining)} /></View><View style={{ justifyContent: 'flex-end' }}><PrimaryButton compact onPress={() => void saveRevenuePayment(record)} title="Kaydet" /></View></View> : <GhostButton icon="wallet-outline" onPress={() => { setPaymentRecordId(record.id); setPaymentAmount(''); }} title="Tahsilat ekle" />}
              </> : null}
            </View>;
          }) : <Text style={{ color: colors.textFaint, fontSize: 10 }}>Henüz fatura kaydı yok. Tamamlanan bir sefer seçerek başlayın.</Text>}
        </GlassCard>

        <SectionHeading subtitle="Yalnızca içinde bulunulan ayın bugüne kadarki kayıtları" title="Aylık net işletme sonucu" />
        <GlassCard padding={14} style={{ gap: 10 }}>
          <Text style={{ color: colors.textFaint, fontSize: 9 }}>{`${formatDateShort(revenueAnalytics.periodStart)} – ${formatDateShort(localDateKey())}`}</Text>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryTile, { flex: 1 }]}><Text style={styles.summaryLabel}>DÖNEM GELİRİ</Text><Text style={[styles.summaryValue, { fontSize: 18 }]}>{formatNumber(revenueAnalytics.periodRevenue)} ₺</Text></View>
            <View style={[styles.summaryTile, { flex: 1 }]}><Text style={styles.summaryLabel}>KAYITLI GİDER</Text><Text style={[styles.summaryValue, { color: colors.warning, fontSize: 18 }]}>{formatNumber(revenueAnalytics.periodExpenses)} ₺</Text></View>
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Text style={styles.summaryLabel}>TAHMİNİ NET İŞLETME SONUCU</Text>
          <Text style={{ color: revenueAnalytics.periodNet >= 0 ? colors.success : colors.danger, fontSize: 25, fontWeight: '900' }}>{formatNumber(revenueAnalytics.periodNet)} ₺</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.summaryHint}>Yakıt gideri</Text><Text style={{ color: colors.text, fontSize: 10, fontWeight: '800' }}>{formatNumber(revenueAnalytics.periodFuel)} ₺</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.summaryHint}>Servis gideri</Text><Text style={{ color: colors.text, fontSize: 10, fontWeight: '800' }}>{formatNumber(revenueAnalytics.periodService)} ₺</Text></View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Text style={styles.fieldLabel}>ARAÇ BAZINDA DÖNEM SONUCU</Text>
          {revenueAnalytics.vehicleRows.length ? revenueAnalytics.vehicleRows.slice(0, 6).map((item) => <View key={item.id} style={{ paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 3 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{item.plate}</Text><Text style={{ color: item.net >= 0 ? colors.success : colors.danger, fontSize: 11, fontWeight: '900' }}>{formatNumber(item.net)} ₺</Text></View><Text style={{ color: colors.textFaint, fontSize: 9 }}>Gelir {formatNumber(item.revenue)} ₺ · Yakıt {formatNumber(item.fuel)} ₺ · Servis {formatNumber(item.service)} ₺</Text></View>) : <Text style={{ color: colors.textFaint, fontSize: 10 }}>Araç sonucu için fatura ve gider kayıtları gerekli.</Text>}
          <Text style={{ color: colors.textFaint, fontSize: 9 }}>Bu bir muhasebe kârı değildir. İçinde bulunulan ayın bugüne kadarki faturalanan gelirinden aynı tarih aralığında kaydedilmiş yakıt ve servis giderleri düşülür. Tahsilat esaslı değil, fatura esaslıdır; personel, otoyol, vergi, sigorta ve diğer giderler dahil değildir. Seferle birebir maliyet dağıtımı yapılmaz.</Text>
        </GlassCard>

        <SectionHeading subtitle="Tamamlanan seferlerden hesaplanır" title="Sürücü performansı" />
        {driverAnalytics.length ? driverAnalytics.slice(0,6).map((driver) => <GlassCard key={driver.id} padding={12} style={{ gap:6 }}><View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between' }}><Text style={{ color:colors.text, fontSize:12, fontWeight:'800' }}>{driver.name}</Text><Pill label={driver.score === null ? 'VERİ YOK' : `${driver.score}/100`} tone={driver.score === null ? 'neutral' : driver.score >= 85 ? 'success' : driver.score >= 70 ? 'info' : 'warning'} /></View><Text style={{ color:colors.textMuted, fontSize:10 }}>{driver.tripCount} sefer · {formatNumber(driver.distance)} km · {driver.incidents} sürüş olayı</Text></GlassCard>) : <GlassCard padding={12}><Text style={{ color:colors.textMuted, fontSize:10 }}>Performans analizi için tamamlanmış sefer verisi gerekli.</Text></GlassCard>}

        <SectionHeading
          subtitle={`${drivers.length} onaylı sürücü • ${drivers.filter((driver) => vehicles.some((vehicle) => vehicle.driverId === driver.id)).length} araç atanmış`}
          title="Sürücü kadrosu"
        />

        {drivers.length === 0 ? (
          <GlassCard padding={14} style={styles.driverRosterEmpty}>
            <Ionicons color={colors.textFaint} name="people-outline" size={20} />
            <Text style={styles.emptyAssignmentText}>
              Henüz onaylı sürücü bulunmuyor. Katılım başvuruları onaylandığında sürücüler burada listelenir.
            </Text>
          </GlassCard>
        ) : (
          drivers.map((driver) => {
            const assignedVehicle = vehicles.find((vehicle) => vehicle.driverId === driver.id);
            const live = liveDrivers.find((item) => item.id === driver.id);
            const liveStatus = live?.status === 'speeding'
              ? { label: 'HIZ UYARISI', tone: 'warning' as const }
              : live?.status === 'driving'
                ? { label: 'SÜRÜŞTE', tone: 'turquoise' as const }
                : live?.status === 'break'
                  ? { label: 'MOLADA', tone: 'info' as const }
                  : live?.status === 'idle'
                    ? { label: 'BEKLEMEDE', tone: 'neutral' as const }
                    : { label: 'ÇEVRİMDIŞI', tone: 'neutral' as const };
            return (
              <GlassCard key={driver.id} padding={13} style={styles.driverRosterCard}>
                <View style={styles.driverRosterTop}>
                  <Avatar name={driver.name} size={36} tone="turquoise" />
                  <View style={styles.driverRosterIdentity}>
                    <Text style={styles.driverRosterName}>{driver.name}</Text>
                    <Text style={styles.driverRosterEmail}>{driver.email}</Text>
                  </View>
                  <Pill dot label={liveStatus.label} tone={liveStatus.tone} />
                </View>
                <View style={styles.driverRosterFooter}>
                  <View style={styles.driverRosterVehicle}>
                    <Ionicons color={colors.textMuted} name="bus-outline" size={13} />
                    <Text style={styles.driverRosterVehicleText}>
                      {assignedVehicle ? `${assignedVehicle.plate} • ${assignedVehicle.brand} ${assignedVehicle.model}` : 'Araç atanmamış'}
                    </Text>
                  </View>
                  {live ? (
                    <Text style={styles.driverRosterSpeed}>{Math.round(live.speedKmh)} km/sa</Text>
                  ) : (
                    <Text style={styles.driverRosterOffline}>GPS verisi yok</Text>
                  )}
                </View>
              </GlassCard>
            );
          })
        )}

        <SectionHeading
          subtitle={`${filtered.length} araç listeleniyor`}
          title="Araçlar"
        />

        {filtered.length === 0 ? (
          <EmptyState
            description="Arama kriterinize uyan araç bulunamadı veya filo henüz boş."
            icon="bus-outline"
            title="Araç bulunamadı"
            action="Araç ekle"
            onAction={openAdd}
          />
        ) : (
          filtered.map((vehicle) => {
            const live = liveDrivers.find((driver) => driver.plate === vehicle.plate);
            const maintenanceDays = vehicle.maintenanceDue ? daysUntil(vehicle.maintenanceDue) : null;
            return (
              <GlassCard key={vehicle.id} padding={16} style={styles.vehicleCard}>
                <View style={styles.vehicleHeader}>
                  <View style={styles.plateBadge}>
                    <View style={styles.plateStrip}>
                      <Text style={styles.plateStripText}>TR</Text>
                    </View>
                    <Text style={styles.plateText}>{vehicle.plate}</Text>
                  </View>
                  <Pill
                    dot
                    label={statusLabels[vehicle.status]}
                    tone={statusTones[vehicle.status]}
                  />
                </View>

                <Text style={styles.vehicleName}>{vehicle.brand} {vehicle.model}</Text>
                <Text style={styles.vehicleMeta}>{vehicle.type} • {formatNumber(vehicle.odometerKm)} km • {vehicle.fuelConsumption.toFixed(1)} L/100km</Text>

                <View style={styles.driverRow}>
                  {vehicle.driverId ? (
                    <>
                      <Avatar name={vehicle.driverName ?? 'Sürücü'} size={28} tone="turquoise" />
                      <Text style={styles.driverName}>{vehicle.driverName}</Text>
                      <Pill label="ATANDI" tone="success" icon="checkmark-circle-outline" />
                    </>
                  ) : (
                    <>
                      <View style={styles.unassignedIcon}>
                        <Ionicons color={colors.warning} name="person-add-outline" size={14} />
                      </View>
                      <Text style={styles.unassignedText}>Sürücü atanmadı</Text>
                      <Pill label="ATAMA BEKLİYOR" tone="warning" />
                    </>
                  )}
                </View>

                <View style={styles.vehicleStats}>
                  <View style={styles.vehicleStat}>
                    <Text style={styles.vehicleStatLabel}>BAKIM</Text>
                    <Text
                      style={[
                        styles.vehicleStatValue,
                        { color: maintenanceDays == null ? colors.textMuted : maintenanceDays < 7 ? colors.danger : maintenanceDays < 30 ? colors.warning : colors.info },
                      ]}
                    >
                      {maintenanceDays == null ? 'Tarih yok' : maintenanceDays < 0 ? 'GECİKTİ' : `${maintenanceDays} gün`}
                    </Text>
                  </View>
                  <View style={styles.vehicleStatDivider} />
                  <View style={styles.vehicleStat}>
                    <Text style={styles.vehicleStatLabel}>MUAYENE</Text>
                    <Text style={styles.vehicleStatValue}>{vehicle.inspectionDue ? formatDateShort(vehicle.inspectionDue) : 'Tarih yok'}</Text>
                  </View>
                  <View style={styles.vehicleStatDivider} />
                  <View style={styles.vehicleStat}>
                    <Text style={styles.vehicleStatLabel}>SOĞUK ZİNCİR</Text>
                    <Text style={[styles.vehicleStatValue, vehicle.coldChain && { color: colors.info }]}>
                      {vehicle.coldChain
                        ? live?.temperature != null
                          ? `${live.temperature.toFixed(1)}°C`
                          : 'Donanımlı'
                        : 'Yok'}
                    </Text>
                  </View>
                </View>

                <View style={styles.vehicleActions}>
                  <GhostButton
                    icon="person-add-outline"
                    onPress={() => openAssign(vehicle)}
                    title={vehicle.driverId ? 'Sürücü değiştir' : 'Sürücü ata'}
                  />
                  <GhostButton
                    icon="calendar-outline"
                    onPress={() => openTrip(vehicle)}
                    title="Sefer ata"
                    tone="success"
                  />
                </View>
              </GlassCard>
            );
          })
        )}

        <SectionHeading
          subtitle="Sürücülere atanan planlı seferler"
          title="Aktif sefer atamaları"
        />

        {activeAssignments.length === 0 ? (
          <GlassCard padding={16}>
            <Text style={styles.emptyAssignmentText}>
              Aktif sefer ataması yok. Araç kartından “Sefer ata” ile yeni görev oluşturabilirsiniz.
            </Text>
          </GlassCard>
        ) : (
          activeAssignments.map((assignment) => (
            <GlassCard key={assignment.id} padding={15} style={styles.assignmentCard}>
              <View style={styles.assignmentTop}>
                <View style={styles.assignmentDriver}>
                  <Avatar name={assignment.driverName} size={34} tone="violet" />
                  <View>
                    <Text style={styles.assignmentName}>{assignment.driverName}</Text>
                    <Text style={styles.assignmentVehicle}>{assignment.plate} • {assignment.vehicleLabel}</Text>
                  </View>
                </View>
                <Pill label="ATANDI" tone="turquoise" icon="calendar-outline" />
              </View>
              <Text style={styles.assignmentRoute}>{assignment.routeFrom} → {assignment.routeTo}</Text>
              <View style={styles.assignmentFooter}>
                <View style={styles.assignmentTimeRow}>
                  <Ionicons color={colors.textMuted} name="time-outline" size={13} />
                  <Text style={styles.assignmentTime}>{formatDateTime(assignment.plannedAt)}</Text>
                </View>
                <GhostButton
                  icon="checkmark-outline"
                  onPress={() => {
                    if (savingRef.current) return;
                    savingRef.current = true;
                    void completeAssignment(assignment.id).catch(() => {
                      Alert.alert('Sefer tamamlanamadı', 'Şirket yöneticisi yetkisini ve bağlantıyı kontrol edin.');
                    }).finally(() => {
                      savingRef.current = false;
                    });
                  }}
                  title="Tamamla"
                  tone="success"
                />
              </View>
            </GlassCard>
          ))
        )}

        <GlassCard padding={15} style={styles.infoCard}>
          <Ionicons color={colors.turquoise} name="information-circle-outline" size={17} />
          <Text style={styles.infoText}>
            Araç kimliği, sürücü ataması ve planlı seferler filo genelinde paylaşılır. Sürücü seferi
            başlattığında atama otomatik olarak tamamlanır.
          </Text>
        </GlassCard>
      </PageScroll>

      <Modal animationType="slide" onRequestClose={closeModal} transparent visible={mode !== null}>
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalKeyboard}
          >
            <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 18 }]}>
              <View style={styles.modalHandle} />
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalEyebrow}>
                    {mode === 'add' ? 'YENİ ARAÇ' : mode === 'assign' ? 'SÜRÜCÜ ATAMASI' : 'SEFER ATAMASI'}
                  </Text>
                  <Text style={styles.modalTitle}>
                    {mode === 'add'
                      ? 'Araç tanımla'
                      : mode === 'assign'
                        ? 'Sürücü seç'
                        : 'Görev oluştur'}
                  </Text>
                </View>
                <Pressable onPress={closeModal} style={styles.modalClose} hitSlop={8}>
                  <Ionicons color={colors.textMuted} name="close" size={19} />
                </Pressable>
              </View>

              <ScrollView
                contentContainerStyle={styles.modalContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {mode === 'add' ? (
                  <>
                    <TextField
                      autoCapitalize="characters"
                      icon="car-outline"
                      label="Plaka"
                      onChangeText={setPlate}
                      placeholder="34 ABC 128"
                      value={plate}
                    />

                    <Text style={styles.fieldLabel}>GÖVDE TİPİ</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectorScroll}>
                      {VEHICLE_CATALOG.map((cat) => (
                        <Pressable
                          key={cat.type}
                          onPress={() => handleTypeChange(cat.type)}
                          style={[styles.selectorChip, selectedType === cat.type && styles.selectorChipActive]}
                        >
                          <Text style={[styles.selectorText, selectedType === cat.type && styles.selectorTextActive]}>
                            {cat.type}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>

                    <Text style={styles.fieldLabel}>MARKA</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectorScroll}>
                      {currentTypeConfig.brands.map((b) => (
                        <Pressable
                          key={b.name}
                          onPress={() => handleBrandChange(b.name)}
                          style={[styles.selectorChip, selectedBrand === b.name && styles.selectorChipActive]}
                        >
                          <Text style={[styles.selectorText, selectedBrand === b.name && styles.selectorTextActive]}>
                            {b.name}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>

                    <Text style={styles.fieldLabel}>MODEL</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectorScroll}>
                      {currentBrandConfig.models.map((m) => (
                        <Pressable
                          key={m.name}
                          onPress={() => handleModelChange(m.name)}
                          style={[styles.selectorChip, selectedModel === m.name && styles.selectorChipActive]}
                        >
                          <Text style={[styles.selectorText, selectedModel === m.name && styles.selectorTextActive]}>
                            {m.name}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>

                    <Text style={styles.fieldLabel}>BELGE VE BAKIM TARİHLERİ (İSTEĞE BAĞLI)</Text>
                    <TextField
                      icon="construct-outline"
                      label="Sonraki bakım • YYYY-AA-GG"
                      onChangeText={setMaintenanceDue}
                      placeholder="Tarih girilmedi"
                      value={maintenanceDue}
                    />
                    <View style={styles.fieldRow}>
                      <TextField
                        icon="document-text-outline"
                        label="Muayene • YYYY-AA-GG"
                        onChangeText={setInspectionDue}
                        placeholder="Tarih girilmedi"
                        style={styles.flex}
                        value={inspectionDue}
                      />
                      <TextField
                        icon="shield-checkmark-outline"
                        label="Sigorta • YYYY-AA-GG"
                        onChangeText={setInsuranceDue}
                        placeholder="Tarih girilmedi"
                        style={styles.flex}
                        value={insuranceDue}
                      />
                    </View>

                    <View style={styles.fieldRow}>
                      <TextField
                        icon="water-outline"
                        keyboardType="decimal-pad"
                        label="Fabrika Tüketimi (L/100km)"
                        onChangeText={setFuelConsumption}
                        placeholder="31.5"
                        style={styles.flex}
                        value={fuelConsumption}
                      />
                      <TextField
                        icon="speedometer-outline"
                        keyboardType="number-pad"
                        label="Kilometre"
                        onChangeText={setOdometer}
                        placeholder="0"
                        style={styles.flex}
                        value={odometer}
                      />
                    </View>

                    <ToggleRow
                      description="Konteyner sıcaklığı canlı izlenir"
                      icon="snow-outline"
                      onValueChange={setColdChain}
                      title="Soğuk zincir donanımı"
                      tone="info"
                      value={coldChain}
                    />

                    <View>
                      <Text style={styles.fieldLabel}>BAŞLANGIÇ DURUMU</Text>
                      <View style={styles.statusRow}>
                        {(['idle', 'maintenance'] as VehicleStatus[]).map((status) => {
                          const active = newStatus === status;
                          return (
                            <Pressable
                              key={status}
                              onPress={() => setNewStatus(status)}
                              style={[styles.statusChip, active && styles.statusChipActive]}
                            >
                              <Text style={[styles.statusText, active && styles.statusTextActive]}>
                                {status === 'idle' ? 'Hazır' : 'Bakımda'}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <PrimaryButton icon="add-circle-outline" onPress={() => void submitVehicle()} title="ARACI FİLOYA EKLE" />
                  </>
                ) : null}

                {mode === 'assign' && selectedVehicle ? (
                  <>
                    <GlassCard padding={14} style={styles.modalVehicleCard}>
                      <Text style={styles.modalVehiclePlate}>{selectedVehicle.plate}</Text>
                      <Text style={styles.modalVehicleMeta}>{selectedVehicle.brand} {selectedVehicle.model} • {selectedVehicle.type}</Text>
                    </GlassCard>
                    <Text style={styles.fieldLabel}>SÜRÜCÜ SEÇİN</Text>
                    <View style={styles.driverList}>
                      {drivers.length === 0 ? (
                        <Text style={styles.emptyAssignmentText}>Bu şirkette kayıtlı onaylı sürücü bulunmuyor.</Text>
                      ) : (
                        drivers.map((driver) => {
                          const active = selectedDriverId === driver.id;
                          return (
                            <Pressable
                              key={driver.id}
                              onPress={() => setSelectedDriverId(driver.id)}
                              style={[styles.driverOption, active && styles.driverOptionActive]}
                            >
                              <Avatar name={driver.name} size={36} tone={active ? 'turquoise' : 'neutral'} />
                              <View style={styles.driverOptionText}>
                                <Text style={[styles.driverOptionName, active && styles.driverOptionNameActive]}>{driver.name}</Text>
                                <Text style={styles.driverOptionEmail}>{driver.email}</Text>
                              </View>
                              {active ? <Ionicons color={colors.turquoise} name="checkmark-circle" size={20} /> : null}
                            </Pressable>
                          );
                        })
                      )}
                    </View>
                    <PrimaryButton icon="person-add-outline" onPress={() => void submitAssign()} title="SÜRÜCÜYÜ ATA" />
                    {selectedVehicle.driverId ? (
                      <GhostButton
                        icon="person-remove-outline"
                        onPress={() => {
                          if (savingRef.current) return;
                          savingRef.current = true;
                          void assignDriver(selectedVehicle.id).then(() => {
                            closeModal();
                            Alert.alert('Atama kaldırıldı', `${selectedVehicle.plate} artık bir sürücüye atanmadı.`);
                          }).catch(() => {
                            Alert.alert('Atama kaldırılamadı', 'Şirket erişimini ve bağlantıyı kontrol edin.');
                          }).finally(() => {
                            savingRef.current = false;
                          });
                        }}
                        title="Mevcut atamayı kaldır"
                        tone="danger"
                      />
                    ) : null}
                  </>
                ) : null}

                {mode === 'trip' && selectedVehicle ? (
                  <>
                    <GlassCard padding={14} style={styles.modalVehicleCard}>
                      <Text style={styles.modalVehiclePlate}>{selectedVehicle.plate}</Text>
                      <Text style={styles.modalVehicleMeta}>{selectedVehicle.brand} {selectedVehicle.model} • {selectedVehicle.type}</Text>
                    </GlassCard>

                    <Text style={styles.fieldLabel}>SÜRÜCÜ</Text>
                    <View style={styles.driverChips}>
                      {drivers.map((driver) => {
                        const active = selectedDriverId === driver.id;
                        return (
                          <Pressable
                            key={driver.id}
                            onPress={() => setSelectedDriverId(driver.id)}
                            style={[styles.driverChip, active && styles.driverChipActive]}
                          >
                            <Text style={[styles.driverChipText, active && styles.driverChipTextActive]}>
                              {driver.name.split(' ')[0]}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <TextField
                      icon="radio-button-on-outline"
                      label="Çıkış noktası"
                      onChangeText={setTripFrom}
                      placeholder="İstanbul, Hadımköy"
                      value={tripFrom}
                    />
                    <TextField
                      icon="location-outline"
                      label="Varış noktası"
                      onChangeText={setTripTo}
                      placeholder="Ankara, Sincan"
                      value={tripTo}
                    />
                    <Text style={styles.fieldLabel}>PLANLANAN ZAMAN</Text>
                    <View style={styles.statusRow}>
                      {[0, 1, 2].map((offset) => {
                        const active = tripOffset === offset;
                        return (
                          <Pressable
                            key={offset}
                            onPress={() => setTripOffset(offset)}
                            style={[styles.statusChip, active && styles.statusChipActive]}
                          >
                            <Text style={[styles.statusText, active && styles.statusTextActive]}>
                              {offsetLabel(offset)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextField
                      icon="document-text-outline"
                      label="Sürücü notu"
                      multiline
                      onChangeText={setTripNote}
                      placeholder="Mühür, soğuk zincir veya teslim notu…"
                      value={tripNote}
                    />
                    <PrimaryButton icon="calendar-outline" onPress={() => void submitTrip()} title="SEFERİ ATA" />
                  </>
                ) : null}
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  syncErrorCard: {
    marginBottom: 12,
    borderColor: colors.warning,
  },
  syncErrorText: {
    color: colors.warning,
    fontSize: 13,
    lineHeight: 19,
  },
  addHeaderButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.turquoise,
  },
  pendingCard: {
    marginBottom: 10,
    borderColor: 'rgba(247, 200, 103, 0.28)',
  },
  pendingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pendingText: { flex: 1 },
  pendingName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  pendingEmail: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  pendingActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  summaryTile: { flex: 1 },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '900',
    marginTop: 5,
  },
  summaryHint: {
    color: colors.textFaint,
    fontSize: 7,
    marginTop: 2,
  },
  deadlineCard: { marginBottom: 16 },
  deadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  deadlineDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 207, 221, 0.08)',
  },
  deadlineIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(53, 224, 232, 0.08)',
  },
  deadlineText: { flex: 1, minWidth: 0 },
  deadlineTitle: { color: colors.text, fontSize: 11, fontWeight: '800' },
  deadlineDate: { color: colors.textFaint, fontSize: 9, marginTop: 3 },
  quickActions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  quickAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(8, 31, 43, 0.62)',
    padding: 10,
  },
  quickIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickText: { flex: 1 },
  quickTitle: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
  },
  quickSubtitle: {
    color: colors.textFaint,
    fontSize: 7,
    marginTop: 2,
  },
  pressed: { opacity: 0.84 },
  searchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  searchInput: {
    fontSize: 11,
    paddingVertical: 2,
  },
  driverRosterEmpty: {
    marginBottom: 10,
    alignItems: 'center',
    gap: 8,
  },
  driverRosterCard: { marginBottom: 8 },
  driverRosterTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  driverRosterIdentity: { flex: 1, minWidth: 0 },
  driverRosterName: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  driverRosterEmail: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 3,
  },
  driverRosterFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.08)',
  },
  driverRosterVehicle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  driverRosterVehicleText: {
    color: colors.textSecondary,
    fontSize: 8,
    flexShrink: 1,
  },
  driverRosterSpeed: {
    color: colors.turquoise,
    fontSize: 9,
    fontWeight: '800',
  },
  driverRosterOffline: {
    color: colors.textFaint,
    fontSize: 8,
  },
  vehicleCard: { marginBottom: 10 },
  vehicleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  plateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  plateStrip: {
    width: 18,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1D6FA8',
  },
  plateStripText: {
    color: colors.white,
    fontSize: 6,
    fontWeight: '900',
  },
  plateText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  vehicleName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 11,
  },
  vehicleMeta: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 3,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 11,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.07)',
  },
  driverName: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  unassignedIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.warningSoft,
  },
  unassignedText: {
    flex: 1,
    color: colors.warning,
    fontSize: 9,
    fontWeight: '700',
  },
  vehicleStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  vehicleStat: { flex: 1 },
  vehicleStatLabel: {
    color: colors.textFaint,
    fontSize: 6,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  vehicleStatValue: {
    color: colors.textSecondary,
    fontSize: 8,
    fontWeight: '800',
    marginTop: 2,
  },
  vehicleStatDivider: {
    width: 1,
    height: 20,
    backgroundColor: 'rgba(148, 207, 221, 0.08)',
    marginHorizontal: 8,
  },
  vehicleActions: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 11,
  },
  emptyAssignmentText: {
    color: colors.textMuted,
    fontSize: 9,
    lineHeight: 15,
    textAlign: 'center',
  },
  assignmentCard: {
    marginBottom: 8,
    gap: 10,
  },
  assignmentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  assignmentDriver: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  assignmentName: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
  },
  assignmentVehicle: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 2,
  },
  assignmentRoute: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  assignmentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.07)',
  },
  assignmentTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  assignmentTime: {
    color: colors.textFaint,
    fontSize: 8,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
  },
  infoText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 9,
    lineHeight: 15,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(1, 8, 12, 0.7)',
  },
  modalKeyboard: { maxHeight: '92%' },
  modalSheet: {
    backgroundColor: colors.backgroundSoft,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingTop: 8,
    paddingHorizontal: 20,
    maxHeight: '100%',
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 207, 221, 0.24)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  modalEyebrow: {
    color: colors.turquoise,
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginTop: 3,
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(148, 207, 221, 0.08)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalContent: {
    gap: 12,
    paddingBottom: 12,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: 9,
  },
  flex: { flex: 1 },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 7,
  },
  selectorScroll: {
    marginBottom: 6,
  },
  selectorChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(8, 31, 43, 0.5)',
    marginRight: 6,
  },
  selectorChipActive: {
    borderColor: colors.turquoise,
    backgroundColor: 'rgba(53, 224, 232, 0.14)',
  },
  selectorText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  selectorTextActive: {
    color: colors.white,
    fontWeight: '800',
  },
  statusRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 2,
  },
  statusChip: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(8, 31, 43, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  statusChipActive: {
    borderColor: 'rgba(53, 224, 232, 0.34)',
    backgroundColor: 'rgba(53, 224, 232, 0.1)',
  },
  statusText: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '700',
    textAlign: 'center',
  },
  statusTextActive: { color: colors.text },
  modalVehicleCard: {
    backgroundColor: 'rgba(7, 27, 39, 0.6)',
  },
  modalVehiclePlate: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  modalVehicleMeta: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 3,
  },
  driverList: { gap: 7 },
  driverOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(7, 27, 39, 0.5)',
    padding: 9,
  },
  driverOptionActive: {
    borderColor: 'rgba(53, 224, 232, 0.34)',
    backgroundColor: 'rgba(53, 224, 232, 0.08)',
  },
  driverOptionText: { flex: 1 },
  driverOptionName: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  driverOptionNameActive: { color: colors.text },
  driverOptionEmail: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  driverChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  driverChip: {
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(7, 27, 39, 0.5)',
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  driverChipActive: {
    borderColor: 'rgba(53, 224, 232, 0.34)',
    backgroundColor: 'rgba(53, 224, 232, 0.1)',
  },
  driverChipText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  driverChipTextActive: { color: colors.text },
});