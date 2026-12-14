import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  EmptyState,
  GlassCard,
  MetricTile,
  PageScroll,
  Pill,
  ProgressBar,
  ScreenBackground,
  ScreenHeader,
  SectionHeading,
} from '../components/ui';
import { colors, gradients } from '../design/theme';
import {
  formatDateShort,
  formatDuration,
  formatMoney,
  formatNumber,
  isSameMonth,
  isThisWeek,
  scoreLabel,
  scoreTone,
} from '../lib/utils';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import { ReportDocumentExporter } from '../services/reportDocumentExporter';
import type { TabularReportInput } from '../services/reportDocumentExporter';
import { EsgSustainabilityEngine } from '../services/juryInnovationSuite';

type Period = 'week' | 'month' | 'all';

const periodLabels: Record<Period, string> = {
  week: 'Bu hafta',
  month: 'Bu ay',
  all: 'Tüm zamanlar',
};

export function ReportsScreen() {
  const { user } = useAuth();
  const { trips, tripSyncError } = useFleet();
  const [period, setPeriod] = useState<Period>('month');

  const filtered = useMemo(
    () =>
      trips.filter((trip) => {
        if (period === 'week') return isThisWeek(trip.startTime);
        if (period === 'month') return isSameMonth(trip.startTime);
        return true;
      }),
    [period, trips],
  );

  const totalKm = filtered.reduce((sum, trip) => sum + trip.distanceKm, 0);
  const totalCost = filtered.reduce((sum, trip) => sum + trip.fuelCost, 0);
  const totalCarbon = filtered.reduce((sum, trip) => sum + trip.carbonKg, 0);
  const totalFuel = filtered.reduce((sum, trip) => sum + trip.fuelLiters, 0);
  const averageScore = filtered.length
    ? Math.round(filtered.reduce((sum, trip) => sum + trip.drivingScore, 0) / filtered.length)
    : 0;
  const costPerKm = totalKm > 0 ? totalCost / totalKm : 0;
  const esgImpact = EsgSustainabilityEngine.calculateImpact({
    companyCode: user?.companyCode ?? 'UNKNOWN',
    periodLabel: periodLabels[period],
    totalDistanceKm: totalKm,
    actualFuelLiters: totalFuel,
    averageFuelPriceTry: totalFuel > 0 ? totalCost / totalFuel : 0,
    fleetSafetyScore: averageScore,
  });

  const driverStats = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; trips: number; km: number; score: number; cost: number }
    >();
    filtered.forEach((trip) => {
      const current = map.get(trip.driverId) ?? {
        id: trip.driverId,
        name: trip.driverName,
        trips: 0,
        km: 0,
        score: 0,
        cost: 0,
      };
      map.set(trip.driverId, {
        ...current,
        trips: current.trips + 1,
        km: current.km + trip.distanceKm,
        score: current.score + trip.drivingScore,
        cost: current.cost + trip.fuelCost,
      });
    });
    return [...map.values()]
      .map((item) => ({ ...item, score: Math.round(item.score / item.trips) }))
      .sort((a, b) => b.score - a.score);
  }, [filtered]);

  const vehicleStats = useMemo(() => {
    const map = new Map<string, { plate: string; km: number; cost: number; trips: number }>();
    filtered.forEach((trip) => {
      const current = map.get(trip.vehicleId) ?? { plate: trip.plate, km: 0, cost: 0, trips: 0 };
      map.set(trip.vehicleId, {
        plate: trip.plate,
        km: current.km + trip.distanceKm,
        cost: current.cost + trip.fuelCost,
        trips: current.trips + 1,
      });
    });
    return [...map.values()].sort((a, b) => b.cost - a.cost);
  }, [filtered]);

  const chartTrips = filtered.slice(0, 7).reverse();
  const maxKm = Math.max(...chartTrips.map((trip) => trip.distanceKm), 1);
  const maxVehicleCost = Math.max(...vehicleStats.map((item) => item.cost), 1);

  async function shareReport() {
    const report: TabularReportInput = {
      companyCode: user?.companyCode ?? 'UNKNOWN',
      companyName: user?.companyName ?? undefined,
      category: 'trip',
      title: 'Filo Sefer ve Maliyet Raporu',
      subtitle: periodLabels[period],
      headers: ['Tarih', 'Plaka', 'Sürücü', 'Başlangıç', 'Varış', 'Mesafe (km)', 'Yakıt (L)', 'Yakıt maliyeti', 'CO₂ (kg)', 'Sürüş skoru'],
      rows: filtered.map((trip) => [
        formatDateShort(trip.startTime),
        trip.plate,
        trip.driverName,
        trip.routeFrom,
        trip.routeTo,
        Number(trip.distanceKm.toFixed(1)),
        Number(trip.fuelLiters.toFixed(1)),
        Number(trip.fuelCost.toFixed(2)),
        Number(trip.carbonKg.toFixed(1)),
        trip.drivingScore,
      ]),
      summaryMetrics: [
        { label: 'Sefer sayısı', value: String(filtered.length) },
        { label: 'Toplam mesafe', value: `${formatNumber(totalKm)} km` },
        { label: 'Yakıt maliyeti', value: formatMoney(totalCost) },
        { label: 'Km başına maliyet', value: formatMoney(costPerKm) },
        { label: 'Ortalama sürüş skoru', value: `${averageScore}/100` },
      ],
    };
    await ReportDocumentExporter.shareCsvText(report).catch(() => undefined);
  }

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow="FİLO ANALİTİĞİ"
          right={
            <Pressable onPress={shareReport} style={styles.shareButton} hitSlop={6}>
              <Ionicons color={colors.turquoise} name="share-social-outline" size={18} />
            </Pressable>
          }
          subtitle="Sefer geçmişi, yakıt maliyeti, karbon ve sürücü performansı."
          title="Raporlar"
        />

        {tripSyncError ? <GlassCard padding={12}><Text style={{ color: colors.warning, fontSize: 11 }}>{tripSyncError}</Text></GlassCard> : null}

        <View style={styles.filterRow}>
          {(['week', 'month', 'all'] as Period[]).map((item) => {
            const active = period === item;
            return (
              <Pressable
                key={item}
                onPress={() => setPeriod(item)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {periodLabels[item]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.metricRow}>
          <MetricTile
            footer={`${filtered.length} sefer`}
            icon="navigate-outline"
            label="TOPLAM MESAFE"
            tone="info"
            unit="km"
            value={formatNumber(totalKm)}
          />
          <MetricTile
            footer={`${formatNumber(totalFuel, 1)} L motorin`}
            icon="cash-outline"
            label="YAKIT MALİYETİ"
            tone="turquoise"
            value={formatMoney(totalCost, true)}
          />
        </View>
        <View style={styles.metricRow}>
          <MetricTile
            footer="Km başına maliyet"
            icon="speedometer-outline"
            label="BİRİM MALİYET"
            tone="warning"
            value={formatMoney(costPerKm)}
          />
          <MetricTile
            footer={`${formatNumber(totalCarbon, 1)} kg CO₂`}
            icon="leaf-outline"
            label="KARBON"
            tone="success"
            value={formatNumber(totalCarbon, 0)}
          />
        </View>

        <GlassCard padding={17} style={styles.scoreCard}>
          <View style={styles.scoreHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardEyebrow}>ESG • TAHMİNİ ÇEVRESEL ETKİ</Text>
              <Text style={styles.scoreHint}>{periodLabels[period]} • 34 L/100 km referans tüketim varsayımı</Text>
            </View>
            <Ionicons name="leaf-outline" size={22} color={colors.success} />
          </View>
          <View style={styles.metricRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardEyebrow}>ÖNLENEN YAKIT İSRAFI</Text>
              <Text style={[styles.scoreValue, { color: colors.turquoise }]}>{formatMoney(esgImpact.savedFuelTry, true)}</Text>
              <Text style={styles.scoreHint}>{formatNumber(esgImpact.savedFuelLiters, 1)} L tahmini tasarruf</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardEyebrow}>AZALTILAN CO₂</Text>
              <Text style={[styles.scoreValue, { color: colors.success }]}>{formatNumber(esgImpact.preventedCo2Kg, 1)} kg</Text>
              <Text style={styles.scoreHint}>{esgImpact.equivalentTreesPlanted} ağaç-yıl eşdeğeri</Text>
            </View>
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 10, lineHeight: 15 }}>Bu değerler 34 L/100 km varsayımsal referansa göre tahmindir; doğrulanmış yakıt tasarrufu veya emisyon ölçümü değildir.</Text>
        </GlassCard>

        <GlassCard padding={17} style={styles.scoreCard}>
          <View style={styles.scoreHeader}>
            <View>
              <Text style={styles.cardEyebrow}>FİLO SÜRÜŞ SKORU</Text>
              <Text style={styles.scoreHint}>{filtered.length} sefer üzerinden ortalama</Text>
            </View>
            <View style={styles.scoreValueRow}>
              <Text style={[styles.scoreValue, { color: colors[scoreTone(averageScore)] }]}>
                {averageScore || '—'}
              </Text>
              <Text style={styles.scoreMax}>/100</Text>
            </View>
          </View>
          <ProgressBar tone={scoreTone(averageScore)} height={8} value={averageScore} />
          <View style={styles.scoreLegend}>
            <Text style={styles.scoreLegendText}>{scoreLabel(averageScore)}</Text>
            <Text style={styles.scoreLegendText}>Hedef 85+</Text>
          </View>
        </GlassCard>

        <SectionHeading
          subtitle="Son seferlerin mesafe dağılımı"
          title="Mesafe grafiği"
        />
        <GlassCard padding={17} style={styles.chartCard}>
          {chartTrips.length === 0 ? (
            <Text style={styles.emptyChartText}>Bu dönemde sefer verisi bulunmuyor.</Text>
          ) : (
            <>
              <View style={styles.chartBars}>
                {chartTrips.map((trip) => {
                  const heightPct = Math.max(8, (trip.distanceKm / maxKm) * 100);
                  return (
                    <View key={trip.id} style={styles.chartColumn}>
                      <Text style={styles.chartValue}>{Math.round(trip.distanceKm)}</Text>
                      <View style={styles.chartTrack}>
                        <LinearGradient
                          colors={gradients.primary}
                          start={{ x: 0, y: 1 }}
                          end={{ x: 0, y: 0 }}
                          style={[styles.chartBar, { height: `${heightPct}%` }]}
                        />
                      </View>
                      <Text style={styles.chartLabel}>{formatDateShort(trip.startTime).split(' ')[0]}</Text>
                    </View>
                  );
                })}
              </View>
              <View style={styles.chartFooter}>
                <View style={styles.legendDot} />
                <Text style={styles.chartFooterText}>km • son {chartTrips.length} sefer</Text>
                <Text style={styles.chartFooterValue}>{formatNumber(totalKm)} km toplam</Text>
              </View>
            </>
          )}
        </GlassCard>

        <SectionHeading
          action="Tüm seferler"
          subtitle="Sürüş skoru ve maliyet sıralaması"
          title="Sürücü performansı"
        />
        {driverStats.length === 0 ? (
          <EmptyState
            description="Seçilen dönemde tamamlanmış sefer bulunmuyor."
            icon="podium-outline"
            title="Veri yok"
          />
        ) : (
          driverStats.slice(0, 5).map((driver, index) => (
            <GlassCard key={driver.id} padding={14} style={styles.driverCard}>
              <View style={styles.driverRow}>
                <View style={styles.rankBadge}>
                  <Text style={styles.rankText}>{index + 1}</Text>
                </View>
                <Avatar name={driver.name} size={38} tone={index === 0 ? 'success' : 'turquoise'} />
                <View style={styles.driverText}>
                  <Text style={styles.driverName}>{driver.name}</Text>
                  <Text style={styles.driverMeta}>
                    {driver.trips} sefer • {formatNumber(driver.km)} km • {formatMoney(driver.cost)}
                  </Text>
                </View>
                <View style={styles.driverScore}>
                  <Text style={[styles.driverScoreValue, { color: colors[scoreTone(driver.score)] }]}>
                    {driver.score}
                  </Text>
                  <Text style={styles.driverScoreLabel}>{scoreLabel(driver.score)}</Text>
                </View>
              </View>
              <ProgressBar tone={scoreTone(driver.score)} height={5} value={driver.score} />
            </GlassCard>
          ))
        )}

        <SectionHeading
          subtitle="Araç bazında yakıt maliyeti"
          title="Araç maliyetleri"
        />
        <GlassCard padding={17} style={styles.vehicleCostCard}>
          {vehicleStats.length === 0 ? (
            <Text style={styles.emptyChartText}>Bu dönemde araç maliyet verisi yok.</Text>
          ) : (
            vehicleStats.slice(0, 6).map((vehicle, index) => (
              <View
                key={vehicle.plate}
                style={[styles.vehicleCostRow, index < Math.min(vehicleStats.length, 6) - 1 && styles.vehicleCostBorder]}
              >
                <View style={styles.vehicleCostTop}>
                  <Text style={styles.vehicleCostPlate}>{vehicle.plate}</Text>
                  <Text style={styles.vehicleCostValue}>{formatMoney(vehicle.cost)}</Text>
                </View>
                <ProgressBar
                  tone={index === 0 ? 'turquoise' : 'info'}
                  height={4}
                  value={(vehicle.cost / maxVehicleCost) * 100}
                />
                <View style={styles.vehicleCostMeta}>
                  <Text style={styles.vehicleCostMetaText}>{vehicle.trips} sefer • {formatNumber(vehicle.km)} km</Text>
                  <Text style={styles.vehicleCostMetaText}>
                    {formatMoney(vehicle.km > 0 ? vehicle.cost / vehicle.km : 0)}/km
                  </Text>
                </View>
              </View>
            ))
          )}
        </GlassCard>

        <SectionHeading
          subtitle={`${filtered.length} sefer kaydı`}
          title="Sefer geçmişi"
        />
        {filtered.length === 0 ? (
          <EmptyState
            description="Seçilen dönemde tamamlanmış sefer bulunmuyor."
            icon="receipt-outline"
            title="Sefer kaydı yok"
          />
        ) : (
          filtered.slice(0, 12).map((trip) => (
            <GlassCard key={trip.id} padding={14} style={styles.tripCard}>
              <View style={styles.tripTop}>
                <View style={styles.tripDate}>
                  <Text style={styles.tripDateDay}>{new Date(trip.startTime).getDate()}</Text>
                  <Text style={styles.tripDateMonth}>
                    {new Date(trip.startTime).toLocaleDateString('tr-TR', { month: 'short' })}
                  </Text>
                </View>
                <View style={styles.tripText}>
                  <Text style={styles.tripRoute} numberOfLines={1}>{trip.routeFrom} → {trip.routeTo}</Text>
                  <Text style={styles.tripMeta}>
                    {trip.plate} • {trip.driverName} • {formatDuration(trip.durationSeconds)} • {formatNumber(trip.distanceKm)} km
                  </Text>
                </View>
                <View style={styles.tripScore}>
                  <Text style={[styles.tripScoreValue, { color: colors[scoreTone(trip.drivingScore)] }]}>
                    {trip.drivingScore}
                  </Text>
                  <Text style={styles.tripScoreLabel}>{scoreLabel(trip.drivingScore)}</Text>
                </View>
              </View>
              <View style={styles.tripBottom}>
                <Pill label={`${trip.signature.slice(0, 20)}…`} tone="neutral" icon="lock-closed-outline" />
                <Text style={styles.tripCost}>{formatMoney(trip.fuelCost)}</Text>
              </View>
            </GlassCard>
          ))
        )}

        <GlassCard padding={15} style={styles.noteCard}>
          <Ionicons color={colors.turquoise} name="leaf-outline" size={17} />
          <Text style={styles.noteText}>
            Karbon hesabı motorin başına 2,68 kg CO₂ katsayısıyla yapılır. Yakıt maliyeti güncel
            motorin fiyatı ve araç tüketim verisiyle tahmin edilir.
          </Text>
        </GlassCard>
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  shareButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(53, 224, 232, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.16)',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 14,
  },
  filterChip: {
    flex: 1,
    minHeight: 36,
    borderRadius: 11,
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
    fontSize: 10,
    fontWeight: '700',
  },
  filterTextActive: { color: colors.text },
  metricRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  scoreCard: { marginTop: 1, marginBottom: 18 },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardEyebrow: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },
  scoreHint: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 3,
  },
  scoreValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scoreValue: {
    fontSize: 27,
    fontWeight: '900',
  },
  scoreMax: {
    color: colors.textMuted,
    fontSize: 9,
  },
  scoreLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  scoreLegendText: {
    color: colors.textFaint,
    fontSize: 8,
  },
  chartCard: { marginBottom: 18 },
  chartBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 7,
    height: 150,
  },
  chartColumn: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: 4,
  },
  chartValue: {
    color: colors.textMuted,
    fontSize: 7,
    fontWeight: '700',
  },
  chartTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: 'rgba(148, 207, 221, 0.06)',
  },
  chartBar: {
    width: '100%',
    borderRadius: 6,
  },
  chartLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '700',
  },
  chartFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 11,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.07)',
  },
  legendDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.turquoise,
  },
  chartFooterText: {
    color: colors.textFaint,
    fontSize: 8,
    flex: 1,
  },
  chartFooterValue: {
    color: colors.textSecondary,
    fontSize: 8,
    fontWeight: '800',
  },
  emptyChartText: {
    color: colors.textMuted,
    fontSize: 9,
    textAlign: 'center',
    paddingVertical: 14,
  },
  driverCard: { marginBottom: 8, gap: 8 },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rankBadge: {
    width: 19,
    height: 19,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(148, 207, 221, 0.08)',
  },
  rankText: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '900',
  },
  driverText: { flex: 1 },
  driverName: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
  },
  driverMeta: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  driverScore: { alignItems: 'flex-end' },
  driverScoreValue: {
    fontSize: 17,
    fontWeight: '900',
  },
  driverScoreLabel: {
    color: colors.textFaint,
    fontSize: 7,
  },
  vehicleCostCard: { marginBottom: 18 },
  vehicleCostRow: { paddingVertical: 8, gap: 6 },
  vehicleCostBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 207, 221, 0.07)',
  },
  vehicleCostTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  vehicleCostPlate: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  vehicleCostValue: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '800',
  },
  vehicleCostMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  vehicleCostMetaText: {
    color: colors.textFaint,
    fontSize: 7,
  },
  tripCard: { marginBottom: 8 },
  tripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  tripDate: {
    width: 34,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(53, 224, 232, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.12)',
  },
  tripDateDay: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 15,
  },
  tripDateMonth: {
    color: colors.turquoise,
    fontSize: 6,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  tripText: { flex: 1 },
  tripRoute: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '700',
  },
  tripMeta: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 2,
  },
  tripScore: { alignItems: 'flex-end' },
  tripScoreValue: {
    fontSize: 16,
    fontWeight: '900',
  },
  tripScoreLabel: {
    color: colors.textFaint,
    fontSize: 7,
  },
  tripBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 9,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.07)',
  },
  tripCost: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '800',
  },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 5,
  },
  noteText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 8,
    lineHeight: 14,
  },
});
