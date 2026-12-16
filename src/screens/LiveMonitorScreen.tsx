import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LiveMap } from '../components/LiveMap';
import {
  Avatar,
  EmptyState,
  GhostButton,
  GlassCard,
  PageScroll,
  Pill,
  ProgressBar,
  ScreenBackground,
  ScreenHeader,
  SectionHeading,
} from '../components/ui';
import { colors } from '../design/theme';
import { clamp, daysUntil, formatNumber, relativeTime, scoreTone } from '../lib/utils';
import { useFleet } from '../providers/FleetProvider';
import { useAuth } from '../providers/AuthProvider';
import type { LiveDriver, MapMarker } from '../types';

type Filter = 'all' | 'driving' | 'break' | 'speeding';

const statusMeta: Record<
  LiveDriver['status'],
  { label: string; tone: 'success' | 'info' | 'warning' | 'danger' }
> = {
  driving: { label: 'SÜRÜŞTE', tone: 'success' },
  break: { label: 'MOLADA', tone: 'info' },
  idle: { label: 'BEKLEMEDE', tone: 'warning' },
  speeding: { label: 'HIZ UYARISI', tone: 'danger' },
};

const filters: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'driving', label: 'Sürüşte' },
  { key: 'break', label: 'Molada' },
  { key: 'speeding', label: 'Hız uyarısı' },
];

export function LiveMonitorScreen() {
  const { user } = useAuth();
  const { liveDrivers, liveSyncError, setLiveDrivers, sendNotification, vehicles, assignments, trips } = useFleet();
  const isDemo = user?.id.startsWith('usr_demo_') ?? false;
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(liveDrivers[0]?.id ?? null);
  const [lastUpdate, setLastUpdate] = useState(0);
  const [freshnessClock, setFreshnessClock] = useState(0);

  useEffect(() => {
    if (isDemo) return;
    const initialClock = setTimeout(() => setFreshnessClock(Date.now()), 0);
    const timer = setInterval(() => setFreshnessClock(Date.now()), 15_000);
    return () => {
      clearTimeout(initialClock);
      clearInterval(timer);
    };
  }, [isDemo]);

  const trackedDrivers = isDemo
    ? liveDrivers
    : liveDrivers.filter((driver) => driver.updatedAt > 0 && (freshnessClock === 0 || freshnessClock - driver.updatedAt < 90_000));

  useEffect(() => {
    if (!isDemo) {
      return;
    }
    const timer = setInterval(() => {
      setLiveDrivers((current) =>
        current.map((driver) => {
          if (driver.status === 'break' || driver.status === 'idle') {
            return { ...driver, updatedAt: Date.now() };
          }
          const speed = clamp(
            driver.speedKmh + (Math.random() * 18 - 9),
            28,
            driver.status === 'speeding' ? 128 : 116,
          );
          return {
            ...driver,
            latitude: driver.latitude + (Math.random() - 0.5) * 0.0045,
            longitude: driver.longitude + (Math.random() - 0.5) * 0.006,
            speedKmh: Math.round(speed),
            status: speed > 108 ? 'speeding' : 'driving',
            updatedAt: Date.now(),
            temperature:
              driver.coldChain && driver.temperature != null
                ? Number(clamp(driver.temperature + (Math.random() * 0.5 - 0.24), 1.6, 8.9).toFixed(1))
                : undefined,
          };
        }),
      );
      setLastUpdate(Date.now());
    }, 4000);
    return () => clearInterval(timer);
  }, [isDemo, setLiveDrivers]);

  const filtered = useMemo(
    () =>
      trackedDrivers.filter((driver) =>
        filter === 'all' ? true : filter === 'driving' ? driver.status === 'driving' : driver.status === filter,
      ),
    [filter, trackedDrivers],
  );

  const selected = trackedDrivers.find((driver) => driver.id === selectedId) ?? trackedDrivers[0];

  const markers = useMemo<MapMarker[]>(
    () =>
      trackedDrivers.map((driver) => ({
        id: driver.id,
        latitude: driver.latitude,
        longitude: driver.longitude,
        label: driver.plate,
        sublabel: `${driver.name} • ${driver.speedKmh} km/s`,
        speedKmh: driver.speedKmh,
        selected: driver.id === selected?.id,
        tone: driver.status === 'speeding' ? 'danger' : driver.status === 'break' ? 'warning' : 'turquoise',
      })),
    [trackedDrivers, selected?.id],
  );

  const active = trackedDrivers.filter((driver) => driver.status !== 'idle');
  const speeding = trackedDrivers.filter((driver) => driver.status === 'speeding');
  const coldChain = trackedDrivers.filter((driver) => driver.coldChain);
  const averageSpeed = active.length
    ? Math.round(active.reduce((sum, driver) => sum + driver.speedKmh, 0) / active.length)
    : 0;
  const riskCount = trackedDrivers.filter((driver) => driver.score < 80).length;
  const activeGps = trackedDrivers.some((driver) => driver.status !== 'idle');
  const visibleLastUpdate = isDemo ? lastUpdate : trackedDrivers.reduce((latest, driver) => Math.max(latest, driver.updatedAt), 0);
  const assignedTripsCount = assignments.filter((item) => item.status === 'assigned').length;
  const maintenanceDueCount = vehicles.filter((vehicle) =>
    [vehicle.maintenanceDue, vehicle.inspectionDue, vehicle.insuranceDue]
      .some((date) => date && Number.isFinite(Date.parse(date)) && daysUntil(date) <= 30),
  ).length;
  const companyTripCount = trips.length;

  function focusDriver(driver: LiveDriver) {
    setSelectedId(driver.id);
  }

  function sendViolation(driver: LiveDriver) {
    sendNotification({
      kind: 'violation',
      title: 'Canlı izleme • Hız ihlali',
      body: `${driver.name} • ${driver.plate} • ${driver.route}. ${isDemo ? 'Simüle' : 'Cihazdan iletilmiş, doğrulanmamış GPS'} hız ${driver.speedKmh} km/s.`,
      severity: 'danger',
    });
    Alert.alert(isDemo ? 'Demo olayı kaydedildi' : 'GPS uyarısı kaydedildi', isDemo ? 'Bu hız değeri simüle edildi; gerçek bir ihlal değildir. Push iletimi etkin değil.' : 'GPS hızı hatalı olabilir; olay doğrulanmış trafik ihlali değildir. Push iletimi etkin değil.');
  }

  function sendStatus(driver: LiveDriver) {
    sendNotification({
      kind: 'status',
      title: 'Canlı izleme • Durum sorgusu',
      body: `${driver.name} • ${driver.plate} • ${driver.route}. ${isDemo ? 'Simüle' : 'Son GPS kaydındaki'} durum: ${statusMeta[driver.status].label}.`,
      severity: 'info',
    });
    Alert.alert(isDemo ? 'Demo durumu kaydedildi' : 'Son durum kaydı', isDemo ? 'Konum ve durum simülasyon verisidir; push iletimi etkin değil.' : 'Bu, sürücünün son gönderdiği GPS kaydıdır; push iletimi etkin değil.');
  }

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow={isDemo ? 'DEMO FİLO SİMÜLASYONU' : 'FİLO GPS DURUMU'}
          right={
            <View style={styles.liveBadge}>
              <View style={[styles.liveDot, { backgroundColor: isDemo ? colors.warning : activeGps ? colors.success : colors.textMuted }]} />
              <Text style={[styles.liveText, { color: isDemo ? colors.warning : activeGps ? colors.success : colors.textMuted }]}> 
                {isDemo ? 'SİMÜLASYON' : activeGps ? 'CANLI GPS' : trackedDrivers.length ? 'SON GPS KAYDI' : 'GPS BEKLENİYOR'}
              </Text>
            </View>
          }
          subtitle={isDemo
            ? 'Bu demo ekranındaki konum ve hızlar simüle edilir; gerçek filo verisi değildir.'
            : liveSyncError ?? 'Sürücü uygulaması açık ve GPS izni verildiğinde konumlar yaklaşık 15 saniyede bir aktarılır; 90 saniyeden eski kayıtlar gizlenir.'}
          title="Canlı izleme"
        />

        <GlassCard padding={14} style={styles.companyOverview}>
          <View style={styles.companyOverviewHead}>
            <Text style={styles.summaryLabel}>ŞİRKET OPERASYON ÖZETİ</Text>
            <Ionicons name="business-outline" size={15} color={colors.turquoise} />
          </View>
          <View style={styles.companyOverviewMetrics}>
            <View style={styles.companyOverviewMetric}>
              <Text style={styles.companyOverviewValue}>{vehicles.length}</Text>
              <Text style={styles.companyOverviewLabel}>Araç</Text>
            </View>
            <View style={styles.companyOverviewMetric}>
              <Text style={styles.companyOverviewValue}>{assignedTripsCount}</Text>
              <Text style={styles.companyOverviewLabel}>Atanmış sefer</Text>
            </View>
            <View style={styles.companyOverviewMetric}>
              <Text style={[styles.companyOverviewValue, maintenanceDueCount ? { color: colors.warning } : null]}>{maintenanceDueCount}</Text>
              <Text style={styles.companyOverviewLabel}>30 gün içinde bakım/belge</Text>
            </View>
            <View style={styles.companyOverviewMetric}>
              <Text style={styles.companyOverviewValue}>{companyTripCount}</Text>
              <Text style={styles.companyOverviewLabel}>Toplam sefer</Text>
            </View>
          </View>
        </GlassCard>

        <View style={styles.summaryRow}>
          <GlassCard padding={14} style={styles.summaryTile}>
            <View style={styles.summaryTop}>
              <Text style={styles.summaryLabel}>AKTİF SEFER</Text>
              <Ionicons color={colors.turquoise} name="navigate-outline" size={15} />
            </View>
            <Text style={styles.summaryValue}>{active.length}<Text style={styles.summaryUnit}> / {trackedDrivers.length}</Text></Text>
            <Text style={styles.summaryHint}>Sürücü takipte</Text>
          </GlassCard>
          <GlassCard padding={14} style={styles.summaryTile}>
            <View style={styles.summaryTop}>
              <Text style={styles.summaryLabel}>ORT. HIZ</Text>
              <Ionicons color={colors.info} name="speedometer-outline" size={15} />
            </View>
            <Text style={styles.summaryValue}>{averageSpeed}<Text style={styles.summaryUnit}> km/s</Text></Text>
            <Text style={styles.summaryHint}>Filo ortalaması</Text>
          </GlassCard>
          <GlassCard padding={14} style={styles.summaryTile}>
            <View style={styles.summaryTop}>
              <Text style={styles.summaryLabel}>İHLAL</Text>
              <Ionicons color={colors.danger} name="warning-outline" size={15} />
            </View>
            <Text style={[styles.summaryValue, speeding.length ? { color: colors.danger } : null]}>
              {speeding.length}
            </Text>
            <Text style={styles.summaryHint}>{riskCount} riskli sürücü</Text>
          </GlassCard>
        </View>

        <GlassCard padding={0} style={styles.mapCard}>
          <LiveMap height={292} markers={markers} mode="fleet" onSelect={setSelectedId} />
          <View style={styles.mapTop}>
            <Pill dot label={isDemo ? 'DEMO HAREKETİ' : activeGps ? 'CANLI GPS' : trackedDrivers.length ? 'SON GPS KAYDI' : 'KONUM BEKLENİYOR'} tone={isDemo ? 'warning' : activeGps ? 'success' : 'neutral'} />
            <View style={styles.mapUpdated}>
              <Ionicons color={colors.textMuted} name="sync-outline" size={12} />
              <Text style={styles.mapUpdatedText}>{visibleLastUpdate ? relativeTime(new Date(visibleLastUpdate)) : 'Güncelleme bekleniyor'}</Text>
            </View>
          </View>
          <View style={styles.mapLegend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.turquoise }]} />
              <Text style={styles.legendText}>{active.length} aktif</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
              <Text style={styles.legendText}>{trackedDrivers.filter((driver) => driver.status === 'break').length} mola</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
              <Text style={styles.legendText}>{speeding.length} ihlal</Text>
            </View>
            <View style={styles.legendItem}>
              <Ionicons color={colors.info} name="snow-outline" size={11} />
              <Text style={styles.legendText}>{coldChain.length} soğuk zincir</Text>
            </View>
          </View>
        </GlassCard>

        {selected ? (
          <GlassCard padding={17} style={styles.selectedCard}>
            <View style={styles.selectedHeader}>
              <Avatar name={selected.name} size={46} tone={selected.status === 'speeding' ? 'danger' : 'turquoise'} />
              <View style={styles.selectedText}>
                <Text style={styles.selectedName}>{selected.name}</Text>
                <Text style={styles.selectedMeta}>{selected.plate} • {selected.vehicleLabel}</Text>
              </View>
              <Pill
                dot
                label={statusMeta[selected.status].label}
                tone={statusMeta[selected.status].tone}
              />
            </View>

            <View style={styles.selectedRoute}>
              <Ionicons color={colors.turquoise} name="navigate-outline" size={14} />
              <Text style={styles.selectedRouteText}>{selected.route}</Text>
            </View>

            <View style={styles.selectedStats}>
              <View style={styles.selectedStat}>
                <Text style={styles.selectedStatLabel}>ANLIK HIZ</Text>
                <Text style={[styles.selectedStatValue, selected.speedKmh > 120 && { color: colors.danger }]}>
                  {selected.speedKmh}<Text style={styles.selectedStatUnit}> km/s</Text>
                </Text>
              </View>
              <View style={styles.selectedStatDivider} />
              <View style={styles.selectedStat}>
                <Text style={styles.selectedStatLabel}>SÜRÜŞ SKORU</Text>
                <Text style={[styles.selectedStatValue, { color: colors[scoreTone(selected.score)] }]}>
                  {selected.score}<Text style={styles.selectedStatUnit}>/100</Text>
                </Text>
              </View>
              <View style={styles.selectedStatDivider} />
              <View style={styles.selectedStat}>
                <Text style={styles.selectedStatLabel}>KONTEYNER</Text>
                <Text style={[styles.selectedStatValue, { color: selected.coldChain ? colors.info : colors.textMuted }]}>
                  {selected.coldChain && selected.temperature != null ? `${selected.temperature.toFixed(1)}°C` : '—'}
                </Text>
              </View>
            </View>

            <View style={styles.scoreRow}>
              <Text style={styles.scoreLabel}>Sürüş güvenliği</Text>
              <ProgressBar tone={scoreTone(selected.score)} value={selected.score} style={styles.scoreBar} />
            </View>

            <View style={styles.selectedActions}>
              <GhostButton icon="warning-outline" onPress={() => sendViolation(selected)} title={isDemo ? 'İhlal bildir' : 'GPS uyarısı'} tone="danger" />
              <GhostButton icon="chatbubble-outline" onPress={() => sendStatus(selected)} title="Durum kaydı" />
              {isDemo ? <GhostButton
                icon="call-outline"
                onPress={() =>
                  Alert.alert('Sürücüyü ara', `${selected.name} • ${selected.plate}\nArama özelliği demo ortamında simüle edilir.`)
                }
                title="Ara"
              /> : null}
            </View>
          </GlassCard>
        ) : (
          <EmptyState
            description={isDemo
              ? 'Demo haritasında bir araç seçtiğinizde simüle sürücü ayrıntıları görünür.'
              : liveSyncError ?? 'Şirket sürücülerinden güncel GPS kaydı alınmadı.'}
            icon="radio-outline"
            title={isDemo ? 'Demo aracını seçin' : liveSyncError ? 'GPS bağlantı sorunu' : 'Güncel GPS verisi bekleniyor'}
          />
        )}

        <SectionHeading
          subtitle={isDemo
            ? `${filtered.length} demo sürücüsü listeleniyor • simülasyon`
            : `${filtered.length} güncel GPS kaydı`}
          title="Sürücüler"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {filters.map((item) => {
            const activeFilter = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[styles.filterChip, activeFilter && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, activeFilter && styles.filterTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filtered.map((driver) => {
          const meta = statusMeta[driver.status];
          const isSelected = driver.id === selected?.id;
          return (
            <Pressable
              key={driver.id}
              onPress={() => focusDriver(driver)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <GlassCard
                padding={14}
                style={[styles.driverCard, isSelected && styles.driverCardSelected]}
              >
                <View style={styles.driverTop}>
                  <Avatar
                    name={driver.name}
                    size={40}
                    tone={driver.status === 'speeding' ? 'danger' : driver.status === 'break' ? 'info' : 'turquoise'}
                  />
                  <View style={styles.driverText}>
                    <Text style={styles.driverName}>{driver.name}</Text>
                    <Text style={styles.driverMeta}>{driver.plate} • {driver.route}</Text>
                  </View>
                  <Pill dot label={meta.label} tone={meta.tone} />
                </View>

                <View style={styles.driverBottom}>
                  <View style={styles.driverStat}>
                    <Ionicons color={driver.status === 'speeding' ? colors.danger : colors.textMuted} name="speedometer-outline" size={13} />
                    <Text style={[styles.driverStatText, driver.status === 'speeding' && { color: colors.danger }]}>
                      {driver.speedKmh} km/s
                    </Text>
                  </View>
                  <View style={styles.driverStat}>
                    <Ionicons color={colors.textMuted} name="shield-checkmark-outline" size={13} />
                    <Text style={styles.driverStatText}>{driver.score}/100</Text>
                  </View>
                  {driver.coldChain ? (
                    <View style={styles.driverStat}>
                      <Ionicons color={colors.info} name="snow-outline" size={13} />
                      <Text style={[styles.driverStatText, { color: colors.info }]}>
                        {driver.temperature != null ? `${driver.temperature.toFixed(1)}°C` : 'Soğuk zincir'}
                      </Text>
                    </View>
                  ) : null}
                  <Text style={styles.driverUpdated}>{relativeTime(new Date(driver.updatedAt))}</Text>
                </View>
              </GlassCard>
            </Pressable>
          );
        })}

        {filtered.length === 0 ? (
          <EmptyState
            description={isDemo
              ? 'Bu filtrede demo sürücüsü yok. Farklı bir durum filtresi seçin.'
              : 'Şirket için gerçek GPS konumu alınmadı.'}
            icon="filter-outline"
            title="Sonuç yok"
          />
        ) : null}

        <GlassCard padding={15} style={styles.footerCard}>
          <View style={styles.footerRow}>
            <Ionicons color={colors.turquoise} name="pulse-outline" size={16} />
                <Text style={styles.footerText}>
              {isDemo
                ? 'Demo konum ve hız değerleri 4 saniyede bir değiştirilir; gerçek araç takibi değildir.'
                : 'Konumlar sürücünün uygulaması ön plandayken paylaşılır. Arka plan GPS ve otomatik doğrulanmış ihlal tespiti etkin değil.'}
            </Text>
          </View>
          <View style={styles.footerMeta}>
            <Text style={styles.footerMetaText}>SON GÜNCELLEME</Text>
            <Text style={styles.footerMetaValue}>{formatNumber(trackedDrivers.length)} sürücü • {visibleLastUpdate ? relativeTime(new Date(visibleLastUpdate)) : 'Güncelleme bekleniyor'}</Text>
          </View>
        </GlassCard>
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(91, 231, 196, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(91, 231, 196, 0.2)',
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  liveText: {
    color: colors.success,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },
  companyOverview: { marginBottom: 12, gap: 10 },
  companyOverviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  companyOverviewMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  companyOverviewMetric: { flexGrow: 1, flexBasis: '22%' },
  companyOverviewValue: { color: colors.text, fontSize: 18, fontWeight: '900' },
  companyOverviewLabel: { color: colors.textMuted, fontSize: 7, lineHeight: 11, marginTop: 2 },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  summaryTile: { flex: 1 },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 6,
  },
  summaryUnit: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
  },
  summaryHint: {
    color: colors.textFaint,
    fontSize: 7,
    marginTop: 2,
  },
  mapCard: { marginBottom: 12, overflow: 'hidden' },
  mapTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mapUpdated: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  mapUpdatedText: {
    color: '#0B6474',
    fontSize: 7,
    fontWeight: '800',
  },
  mapLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(4, 26, 36, 0.94)',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  legendText: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
  },
  selectedCard: { marginBottom: 16 },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedText: { flex: 1 },
  selectedName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  selectedMeta: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 3,
  },
  selectedRoute: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  selectedRouteText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  selectedStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 13,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.08)',
  },
  selectedStat: { flex: 1 },
  selectedStatLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  selectedStatValue: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
    marginTop: 3,
  },
  selectedStatUnit: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
  },
  selectedStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(148, 207, 221, 0.08)',
    marginHorizontal: 10,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 11,
  },
  scoreLabel: {
    color: colors.textMuted,
    fontSize: 8,
    width: 88,
  },
  scoreBar: { flex: 1 },
  selectedActions: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 13,
  },
  filterRow: {
    gap: 7,
    paddingBottom: 12,
    paddingRight: 12,
  },
  filterChip: {
    minHeight: 32,
    borderRadius: 10,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(95, 146, 162, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(139, 205, 218, 0.09)',
  },
  filterChipActive: {
    backgroundColor: 'rgba(53, 224, 232, 0.12)',
    borderColor: 'rgba(53, 224, 232, 0.22)',
  },
  filterText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  filterTextActive: { color: colors.text },
  driverCard: { marginBottom: 8 },
  driverCardSelected: {
    borderColor: 'rgba(53, 224, 232, 0.36)',
    backgroundColor: 'rgba(12, 48, 60, 0.7)',
  },
  driverTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  driverText: { flex: 1 },
  driverName: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  driverMeta: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 3,
  },
  driverBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.07)',
  },
  driverStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  driverStatText: {
    color: colors.textSecondary,
    fontSize: 8,
    fontWeight: '700',
  },
  driverUpdated: {
    marginLeft: 'auto',
    color: colors.textFaint,
    fontSize: 7,
  },
  pressed: { opacity: 0.86 },
  footerCard: { marginTop: 8, marginBottom: 5 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  footerText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 9,
    lineHeight: 15,
  },
  footerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.07)',
  },
  footerMetaText: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  footerMetaValue: {
    color: colors.textSecondary,
    fontSize: 8,
    fontWeight: '700',
  },
});
