import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  EmptyState,
  GhostButton,
  GlassCard,
  InfoRow,
  PageScroll,
  Pill,
  PrimaryButton,
  ProgressBar,
  ScreenBackground,
  ScreenHeader,
  SectionHeading,
} from '../components/ui';
import { colors, gradients } from '../design/theme';
import {
  clamp,
  daysUntil,
  formatDateShort,
  formatDateTime,
  formatNumber,
  scoreTone,
} from '../lib/utils';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import { evaluateTemperature, getVehicleMaintenanceReminders } from '../services/operations';

const inspectionItems = [
  { id: 'tires', label: 'Lastikler ve bijonlar', detail: 'Gözle kontrol, belirgin hasar veya basınç uyarısı yok', icon: 'disc-outline' as const },
  { id: 'lights', label: 'Farlar ve sinyaller', detail: 'Aydınlatma ve sinyal lambaları çalışıyor', icon: 'bulb-outline' as const },
  { id: 'brakes', label: 'Fren ve ikazlar', detail: 'Fren uyarısı veya olağan dışı belirti yok', icon: 'alert-circle-outline' as const },
  { id: 'mirrors', label: 'Aynalar ve camlar', detail: 'Görüş alanı açık, aynalar sağlam', icon: 'eye-outline' as const },
  { id: 'equipment', label: 'Zorunlu ekipman', detail: 'İlk yardım çantası, reflektör ve yangın söndürücü mevcut', icon: 'briefcase-outline' as const },
  { id: 'cargo', label: 'Yük ve kapı güvenliği', detail: 'Yük sabitleme, kapılar ve mühür kontrol edildi', icon: 'lock-closed-outline' as const },
] as const;

type InspectionState = { checked: string[]; completedAt: string | null };

type Props = {
  onStartTrip: () => void;
  onNavigateAlerts: () => void;
};

function displayDate(date: string) {
  return date && Number.isFinite(Date.parse(date)) ? formatDateShort(date) : 'Tarih girilmedi';
}

function dateTone(date: string, threshold: number): 'warning' | 'info' {
  if (!date || !Number.isFinite(Date.parse(date))) return 'warning';
  return daysUntil(date) < threshold ? 'warning' : 'info';
}

export function VehicleScreen({ onStartTrip, onNavigateAlerts }: Props) {
  const { user } = useAuth();
  const {
    vehicles,
    assignments,
    notifications,
    sendNotification,
    vehiclesSyncError,
    notificationsSyncError,
    trips,
  } = useFleet();
  const isDemo = user?.id.startsWith('usr_demo_') ?? false;
  const vehicle = vehicles.find((item) => item.driverId === user?.id);
  const [temperature, setTemperature] = useState(4.2);
  const [reported, setReported] = useState(false);
  const [now, setNow] = useState(0);
  const [inspection, setInspection] = useState<InspectionState>({ checked: [], completedAt: null });
  const [inspectionReady, setInspectionReady] = useState(false);
  const inspectionKey = useMemo(
    () => `@seferi/inspection:${encodeURIComponent(user?.id ?? 'guest')}:${encodeURIComponent(vehicle?.id ?? 'no-vehicle')}:v1`,
    [user?.id, vehicle?.id],
  );

  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setInspectionReady(false);
    AsyncStorage.getItem(inspectionKey).then((raw) => {
      if (!active) return;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<InspectionState>;
        const validIds = inspectionItems.map((item) => item.id);
        setInspection({
          checked: Array.isArray(parsed.checked) ? parsed.checked.filter((id): id is string => typeof id === 'string' && validIds.includes(id as typeof validIds[number])) : [],
          completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : null,
        });
      } else {
        setInspection({ checked: [], completedAt: null });
      }
      setInspectionReady(true);
    }).catch(() => {
      if (active) setInspectionReady(true);
    });
    return () => { active = false; };
  }, [inspectionKey]);

  async function toggleInspectionItem(itemId: string) {
    const checked = inspection.checked.includes(itemId)
      ? inspection.checked.filter((id) => id !== itemId)
      : [...inspection.checked, itemId];
    const next: InspectionState = {
      checked,
      completedAt: checked.length === inspectionItems.length ? new Date().toISOString() : null,
    };
    setInspection(next);
    try {
      await AsyncStorage.setItem(inspectionKey, JSON.stringify(next));
    } catch {
      Alert.alert('Kaydedilemedi', 'Kontrol listesi bu cihazda saklanamadı. Yeniden deneyin.');
    }
  }

  const hasPersistedReport = Boolean(
    vehicle &&
    now > 0 &&
    notifications.some(
      (item) =>
        item.kind === 'maintenance' &&
        item.title === 'Araç arıza bildirimi' &&
        item.body.startsWith(`${vehicle.plate} •`) &&
        now - new Date(item.createdAt).getTime() < 24 * 60 * 60 * 1000,
    ),
  );
  const isFaultReported = reported || hasPersistedReport;
  const assignment = assignments.find(
    (item) => item.driverId === user?.id && item.status === 'assigned',
  );
  const vehicleTrips = trips.filter((trip) => trip.vehicleId === vehicle?.id);
  const averageScore = vehicleTrips.length
    ? Math.round(vehicleTrips.reduce((total, trip) => total + trip.drivingScore, 0) / vehicleTrips.length)
    : null;
  const vehicleStatus = vehicle?.status;
  const vehicleStatusLabel = vehicleStatus === 'maintenance'
    ? 'BAKIMDA'
    : vehicleStatus === 'active' ? 'SEFERDE' : 'HAZIR';
  const vehicleStatusTone = vehicleStatus === 'maintenance'
    ? 'warning'
    : vehicleStatus === 'active' ? 'turquoise' : 'success';

  useEffect(() => {
    if (!isDemo || !vehicle?.coldChain) return;
    const timer = setInterval(() => {
      setTemperature((current) =>
        Number(clamp(current + (Math.random() * 0.8 - 0.42), 0.8, 9.6).toFixed(1)),
      );
    }, 5000);
    return () => clearInterval(timer);
  }, [isDemo, vehicle?.coldChain]);

  if (!vehicle) {
    return (
      <ScreenBackground>
        <PageScroll>
          <ScreenHeader
            eyebrow="ARAÇ MERKEZİ"
            subtitle="Filo yetkiliniz araç atadığında tüm detaylar burada görünür."
            title="Aracım"
          />
          <EmptyState
            description={vehiclesSyncError ?? 'Henüz size atanmış bir araç yok. Filo yetkilinizle iletişime geçin veya bildirim merkezini kontrol edin.'}
            icon="bus-outline"
            title={vehiclesSyncError ? 'Araç bilgisi alınamadı' : 'Araç ataması bekleniyor'}
            action="Bildirimlere git"
            onAction={onNavigateAlerts}
          />
        </PageScroll>
      </ScreenBackground>
    );
  }

  const reminders = [
    {
      key: 'maintenance',
      title: 'Periyodik bakım',
      subtitle: 'Yağ, filtre ve fren kontrolü',
      date: vehicle.maintenanceDue ?? '',
      icon: 'construct-outline' as const,
      interval: 90,
    },
    {
      key: 'inspection',
      title: 'Araç muayenesi',
      subtitle: 'TÜVTÜRK teknik muayene',
      date: vehicle.inspectionDue ?? '',
      icon: 'document-text-outline' as const,
      interval: 365,
    },
    {
      key: 'insurance',
      title: 'Sigorta yenileme',
      subtitle: 'Trafik ve kasko poliçesi',
      date: vehicle.insuranceDue ?? '',
      icon: 'shield-checkmark-outline' as const,
      interval: 365,
    },
  ];

  const reminderOrder = getVehicleMaintenanceReminders(vehicle).map((item) => item.key);
  const reminderRank = (key: string) => {
    const index = reminderOrder.indexOf(key as (typeof reminderOrder)[number]);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  const sorted = [...reminders].sort(
    (a, b) => reminderRank(a.key) - reminderRank(b.key),
  );

  function reportIssue() {
    setReported(true);
    sendNotification({
      kind: 'maintenance',
      title: 'Araç arıza bildirimi',
      body: `${vehicle?.plate ?? 'Araç'} • ${user?.name ?? 'Sürücü'} tarafından bakım/arıza bildirimi oluşturuldu. ${vehicle?.brand ?? ''} ${vehicle?.model ?? ''}`,
      severity: 'warning',
    });
    Alert.alert(
      'Bildirim oluşturuldu',
      isDemo
        ? 'Demo arıza bildirimi cihazdaki merkeze kaydedildi.'
        : notificationsSyncError ??
          'Arıza bildirimi şirket bildirim merkezine kaydedildi. Yöneticiler Bildirimler ekranından canlı görebilir.',
    );
  }

  const isColdDanger = isDemo && evaluateTemperature(temperature, 2, 8) !== 'normal';

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow="ARAÇ MERKEZİ"
          right={<Pill dot label={vehicleStatusLabel} tone={vehicleStatusTone} />}
          subtitle="Filo kaydı ve yöneticinin girdiği bakım/belge tarihleri."
          title="Aracım"
        />

        <GlassCard padding={20} style={styles.heroCard} tint={gradients.hero}>
          <View style={styles.heroTop}>
            <View style={styles.plateBadge}>
              <View style={styles.plateStrip}>
                <Text style={styles.plateStripText}>TR</Text>
              </View>
              <Text style={styles.plateText}>{vehicle.plate}</Text>
            </View>
            <View style={styles.vehicleIcon}>
              <Ionicons color={colors.ice} name="bus-outline" size={29} />
            </View>
          </View>
          <Text style={styles.vehicleName}>{vehicle.brand} {vehicle.model}</Text>
          <Text style={styles.vehicleMeta}>{vehicle.type} • {vehicle.driverName ?? user?.name ?? 'Sürücü'}</Text>

          <View style={styles.heroStats}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>KİLOMETRE</Text>
              <Text style={styles.heroStatValue}>{formatNumber(vehicle.odometerKm)} km</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>TÜKETİM</Text>
              <Text style={styles.heroStatValue}>{vehicle.fuelConsumption.toFixed(1)} L/100km</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>SOĞUK ZİNCİR</Text>
              <Text style={[styles.heroStatValue, { color: vehicle.coldChain ? colors.info : colors.textMuted }]}>
                {vehicle.coldChain ? 'Donanımlı' : 'Yok'}
              </Text>
            </View>
          </View>
        </GlassCard>

        <GlassCard padding={16} style={styles.identityCard}>
          <View style={styles.identityHeader}>
            <View style={styles.identityIcon}>
              <Ionicons color={colors.turquoise} name="qr-code-outline" size={18} />
            </View>
            <View style={styles.identityText}>
              <Text style={styles.identityTitle}>Araç kimliği</Text>
              <Text style={styles.identitySubtitle}>Dijital filo kimlik kartı</Text>
            </View>
            <Pill label="KAYITLI" tone="info" icon="business-outline" />
          </View>
          <View style={styles.identityGrid}>
            <View style={styles.identityCell}>
              <Text style={styles.identityLabel}>KİMLİK NO</Text>
              <Text style={styles.identityValue}>{vehicle.id.replace('veh_', '').toUpperCase()}</Text>
            </View>
            <View style={styles.identityCell}>
              <Text style={styles.identityLabel}>ŞİRKET KODU</Text>
              <Text style={styles.identityValue}>{user?.companyCode ?? '—'}</Text>
            </View>
          </View>
        </GlassCard>

        {vehicle.coldChain ? (
          <GlassCard padding={16} style={styles.coldCard}>
            <View style={styles.coldHeader}>
              <View style={styles.coldTitleRow}>
                <View style={styles.coldIcon}>
                  <Ionicons color={colors.info} name="snow" size={17} />
                </View>
                <View>
                  <Text style={styles.coldTitle}>Soğuk zincir konteyneri</Text>
                  <Text style={styles.coldSubtitle}>
                    {isDemo ? 'Simülasyon verisi • gerçek sensör bağlı değil' : 'Gerçek sıcaklık sensörü bağlı değil'}
                  </Text>
                </View>
              </View>
              <Pill
                dot
                label={isDemo ? (isColdDanger ? 'SİMÜLASYON: DIŞI' : 'SİMÜLASYON') : 'SENSÖR YOK'}
                tone={isDemo ? (isColdDanger ? 'danger' : 'info') : 'warning'}
              />
            </View>
            <View style={styles.tempRow}>
              <Text style={[styles.tempValue, isColdDanger && styles.tempDanger]}>
                {isDemo ? temperature.toFixed(1) : '—'}{isDemo ? <Text style={styles.tempUnit}>°C</Text> : null}
              </Text>
              <View style={styles.tempRight}>
                <Text style={styles.tempTarget}>HEDEF 2–8°C</Text>
                <Text style={styles.tempHint}>
                  {isDemo
                    ? isColdDanger ? 'Simülasyon aralık dışında' : 'Simülasyon değeri; güvenlik verisi değildir'
                    : 'Sıcaklık ölçülmüyor. Bu araç için telemetri kurulumu gerekli.'}
                </Text>
              </View>
            </View>
            {isDemo ? (
              <>
                <ProgressBar
                  tone={isColdDanger ? 'danger' : 'info'}
                  height={8}
                  value={clamp((temperature / 10) * 100, 3, 100)}
                />
                <View style={styles.tempScale}>
                  <Text style={styles.tempScaleText}>0°C</Text>
                  <Text style={styles.tempScaleText}>2°C güvenli</Text>
                  <Text style={styles.tempScaleText}>8°C</Text>
                  <Text style={styles.tempScaleText}>10°C</Text>
                </View>
              </>
            ) : null}
          </GlassCard>
        ) : null}

        {assignment ? (
          <GlassCard padding={16} style={styles.assignmentCard}>
            <View style={styles.assignmentTop}>
              <Pill icon="calendar-outline" label="ATANAN SEFER" tone="turquoise" />
              <Text style={styles.assignmentTime}>{formatDateTime(assignment.plannedAt)}</Text>
            </View>
            <Text style={styles.assignmentRoute}>{assignment.routeFrom} → {assignment.routeTo}</Text>
            <Text style={styles.assignmentMeta}>{assignment.plate} • {assignment.vehicleLabel}</Text>
            {assignment.note ? <Text style={styles.assignmentNote}>{assignment.note}</Text> : null}
            <PrimaryButton
              compact
              icon="play"
              onPress={onStartTrip}
              style={styles.assignmentButton}
              title="SEFERİ BAŞLAT"
            />
          </GlassCard>
        ) : null}

        <SectionHeading
          subtitle="Sefer öncesi güvenlik kontrolünü tamamlayın"
          title="Dijital araç kontrolü"
        />
        <GlassCard padding={15} style={styles.inspectionCard}>
          <View style={styles.inspectionHeader}>
            <View style={styles.inspectionHeaderText}>
              <Text style={styles.inspectionCount}>{inspection.checked.length}/{inspectionItems.length}</Text>
              <Text style={styles.inspectionCaption}>Kontrol maddesi tamamlandı</Text>
            </View>
            <Pill
              dot
              label={inspection.checked.length === inspectionItems.length ? 'TAMAMLANDI' : 'KONTROL GEREKLİ'}
              tone={inspection.checked.length === inspectionItems.length ? 'success' : 'warning'}
            />
          </View>
          <ProgressBar height={7} tone={inspection.checked.length === inspectionItems.length ? 'success' : 'turquoise'} value={(inspection.checked.length / inspectionItems.length) * 100} />
          {inspectionItems.map((item) => {
            const checked = inspection.checked.includes(item.id);
            return (
              <Pressable
                key={item.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                disabled={!inspectionReady}
                onPress={() => void toggleInspectionItem(item.id)}
                style={styles.inspectionItem}
              >
                <View style={[styles.inspectionCheck, checked && styles.inspectionCheckActive]}>
                  <Ionicons color={checked ? colors.background : colors.textMuted} name={checked ? 'checkmark' : item.icon} size={16} />
                </View>
                <View style={styles.inspectionItemText}>
                  <Text style={styles.inspectionItemTitle}>{item.label}</Text>
                  <Text style={styles.inspectionItemDetail}>{item.detail}</Text>
                </View>
                <Ionicons color={checked ? colors.success : colors.textFaint} name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={18} />
              </Pressable>
            );
          })}
          <Text style={styles.inspectionFootnote}>
            {inspection.completedAt
              ? `Bu cihazda tamamlanma: ${formatDateTime(inspection.completedAt)}`
              : 'Bu kontrol listesi cihazda saklanır; henüz şirket sunucusuna veya resmi muayene kaydına gönderilmez.'}
          </Text>
          {inspection.checked.length === inspectionItems.length ? (
            <GhostButton
              icon="refresh-outline"
              onPress={() => {
                const reset = { checked: [], completedAt: null };
                setInspection(reset);
                void AsyncStorage.setItem(inspectionKey, JSON.stringify(reset));
              }}
              title="Yeni kontrol başlat"
            />
          ) : null}
        </GlassCard>

        <SectionHeading
          action="Bildirimler"
          onAction={onNavigateAlerts}
          subtitle="Bakım, muayene ve sigorta takibi"
          title="Hatırlatmalar"
        />

        {sorted.map((reminder) => {
          const remaining = reminder.date ? daysUntil(reminder.date) : null;
          const progress = remaining == null ? 0 : clamp(
            ((reminder.interval - Math.max(0, remaining)) / reminder.interval) * 100,
            4,
            100,
          );
          const tone = remaining == null ? 'warning' : remaining < 0 ? 'danger' : remaining < 7 ? 'danger' : remaining < 30 ? 'warning' : 'info';
          return (
            <GlassCard key={reminder.key} padding={15} style={styles.reminderCard}>
              <View style={styles.reminderRow}>
                <View style={[styles.reminderIcon, { backgroundColor: `${colors[tone]}18` }]}>
                  <Ionicons color={colors[tone]} name={reminder.icon} size={17} />
                </View>
                <View style={styles.reminderText}>
                  <Text style={styles.reminderTitle}>{reminder.title}</Text>
                  <Text style={styles.reminderSubtitle}>{reminder.subtitle}</Text>
                </View>
                <View style={styles.reminderRight}>
                  <Text style={[styles.reminderDays, { color: colors[tone] }]}>
                    {remaining == null ? 'TARİH YOK' : remaining < 0 ? 'GECİKTİ' : `${remaining} GÜN`}
                  </Text>
                  <Text style={styles.reminderDate}>{displayDate(reminder.date)}</Text>
                </View>
              </View>
              {remaining == null ? null : <ProgressBar tone={tone} value={progress} />}
            </GlassCard>
          );
        })}

        <GlassCard padding={16} style={styles.documentsCard}>
          <Text style={styles.documentsTitle}>Yönetici girişi • belge doğrulaması yapılmadı</Text>
          <InfoRow
            icon="shield-checkmark-outline"
            label="Sigorta bitiş tarihi"
            tone={dateTone(vehicle.insuranceDue, 30)}
            value={displayDate(vehicle.insuranceDue)}
          />
          <InfoRow
            icon="document-text-outline"
            label="Muayene bitiş tarihi"
            tone={dateTone(vehicle.inspectionDue, 30)}
            value={displayDate(vehicle.inspectionDue)}
          />
          <InfoRow
            icon="construct-outline"
            label="Sonraki bakım"
            tone={dateTone(vehicle.maintenanceDue, 15)}
            value={displayDate(vehicle.maintenanceDue)}
          />
          <InfoRow
            icon="speedometer-outline"
            label="Sürüş skoru ortalaması"
            last
            tone={averageScore == null ? 'info' : scoreTone(averageScore)}
            value={averageScore == null ? 'Sefer verisi yok' : `${averageScore}/100`}
          />
        </GlassCard>

        <View style={styles.actionRow}>
          <GhostButton
            icon={isFaultReported ? 'checkmark-outline' : 'construct-outline'}
            onPress={reportIssue}
            title={isFaultReported ? 'Arıza bildirildi' : 'Arıza bildir'}
            tone={isFaultReported ? 'success' : 'default'}
          />
          <GhostButton icon="document-text-outline" onPress={onNavigateAlerts} title="Bakım geçmişi" />
        </View>

        <GlassCard padding={15} style={styles.tipCard}>
          <Ionicons color={colors.turquoise} name="bulb-outline" size={18} />
          <Text style={styles.tipText}>
            Sefer öncesi lastik, mühür ve soğuk zincir kontrolü yapın. Tüm kontroller sefer kaydına
            zaman damgasıyla işlenir.
          </Text>
        </GlassCard>
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  heroCard: { marginBottom: 12 },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  plateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  plateStrip: {
    width: 22,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1D6FA8',
  },
  plateStripText: {
    color: colors.white,
    fontSize: 7,
    fontWeight: '900',
  },
  plateText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  vehicleIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: 'rgba(142, 234, 244, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(142, 234, 244, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleName: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '900',
    marginTop: 16,
  },
  vehicleMeta: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 4,
  },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.09)',
  },
  heroStat: { flex: 1 },
  heroStatLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  heroStatValue: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 4,
  },
  heroStatDivider: {
    width: 1,
    height: 25,
    backgroundColor: 'rgba(148, 207, 221, 0.09)',
    marginHorizontal: 9,
  },
  identityCard: { marginBottom: 12 },
  identityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  identityIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(53, 224, 232, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: { flex: 1 },
  identityTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  identitySubtitle: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  identityGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  identityCell: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: 'rgba(3, 21, 30, 0.5)',
    borderWidth: 1,
    borderColor: colors.border,
    padding: 9,
  },
  identityLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  identityValue: {
    color: colors.ice,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 3,
  },
  coldCard: { marginBottom: 12 },
  coldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  coldTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  coldIcon: {
    width: 34,
    height: 34,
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
  coldSubtitle: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  tempRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginVertical: 11,
  },
  tempValue: {
    color: colors.info,
    fontSize: 37,
    fontWeight: '900',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  tempDanger: { color: colors.danger },
  tempUnit: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  tempRight: { alignItems: 'flex-end', paddingBottom: 5 },
  tempTarget: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  tempHint: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 3,
  },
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
  assignmentCard: { marginBottom: 18 },
  assignmentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  assignmentTime: {
    color: colors.textMuted,
    fontSize: 8,
  },
  assignmentRoute: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 11,
  },
  assignmentMeta: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 4,
  },
  assignmentNote: {
    color: colors.textFaint,
    fontSize: 8,
    lineHeight: 13,
    marginTop: 7,
  },
  assignmentButton: { marginTop: 11 },
  reminderCard: { marginBottom: 8, gap: 9 },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reminderIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderText: { flex: 1 },
  reminderTitle: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
  },
  reminderSubtitle: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  reminderRight: { alignItems: 'flex-end' },
  reminderDays: {
    fontSize: 9,
    fontWeight: '900',
  },
  reminderDate: {
    color: colors.textFaint,
    fontSize: 7,
    marginTop: 2,
  },
  documentsCard: { marginTop: 5, marginBottom: 12 },
  documentsTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 3,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginBottom: 6,
  },
  tipText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 9,
    lineHeight: 15,
  },
  inspectionCard: { marginBottom: 16, gap: 10 },
  inspectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inspectionHeaderText: { gap: 2 },
  inspectionCount: { color: colors.ice, fontSize: 23, fontWeight: '900', fontVariant: ['tabular-nums'] },
  inspectionCaption: { color: colors.textMuted, fontSize: 8 },
  inspectionItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  inspectionCheck: { width: 32, height: 32, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  inspectionCheckActive: { backgroundColor: colors.turquoise, borderColor: colors.turquoise },
  inspectionItemText: { flex: 1, gap: 3 },
  inspectionItemTitle: { color: colors.text, fontSize: 10, fontWeight: '800' },
  inspectionItemDetail: { color: colors.textFaint, fontSize: 8, lineHeight: 12 },
  inspectionFootnote: { color: colors.textFaint, fontSize: 8, lineHeight: 13 },
});
