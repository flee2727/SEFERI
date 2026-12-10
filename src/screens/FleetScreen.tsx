import { Ionicons } from '@expo/vector-icons';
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
    vehiclesSyncError,
    addVehicle,
    assignDriver,
    assignTrip,
    completeAssignment,
  } = useFleet();

  const [mode, setMode] = useState<ModalMode>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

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
            await rejectDriver(driver.id, user?.companyCode ?? '');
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

        <GlassCard padding={16} style={{ marginBottom: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <View style={styles.unassignedIcon}>
                <Ionicons color={colors.turquoise} name="business-outline" size={18} />
              </View>
              <View>
                <Text style={styles.pendingName}>Şirket bilgileri</Text>
                <Text style={styles.pendingEmail}>Yönetici hesabı ve şirket kodu</Text>
              </View>
            </View>
            <Pill label="AKTİF" tone="success" />
          </View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 10 }}>
            {user?.companyName ?? 'Şirket adı bulunamadı'}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryLabel}>ŞİRKET KODU</Text>
              <Text selectable style={{ color: colors.turquoise, fontSize: 15, fontWeight: '800', letterSpacing: 1.1 }}>
                {user?.companyCode ?? '—'}
              </Text>
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={styles.summaryLabel}>YETKİLİ</Text>
              <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                {user?.name ?? '—'}
              </Text>
            </View>
          </View>
        </GlassCard>

        {vehiclesSyncError ? (
          <GlassCard padding={14} style={styles.syncErrorCard}>
            <Text style={styles.syncErrorText}>{vehiclesSyncError}</Text>
          </GlassCard>
        ) : null}

        <SectionHeading
          subtitle={pendingDrivers.length > 0
            ? `${pendingDrivers.length} sürücü onay bekliyor`
            : 'Başvurular burada görüntülenir'}
          title="Sürücü Başvuruları"
        />
        {pendingDrivers.length > 0 ? pendingDrivers.map((driver) => (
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
        )) : (
          <GlassCard padding={14} style={styles.pendingCard}>
            <View style={styles.pendingTop}>
              <View style={styles.unassignedIcon}>
                <Ionicons color={colors.turquoise} name="people-outline" size={18} />
              </View>
              <View style={styles.pendingText}>
                <Text style={styles.pendingName}>Bekleyen başvuru yok</Text>
                <Text style={styles.pendingEmail}>Yeni sürücü katılım talepleri geldiğinde burada onaylayabilirsiniz.</Text>
              </View>
              <Pill label="GÜNCEL" tone="success" />
            </View>
          </GlassCard>
        )}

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