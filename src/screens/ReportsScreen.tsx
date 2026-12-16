import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';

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
import type { FuelEntry, TripRecord } from '../types';
import { createCompanyFuelEntry, watchCompanyFuelEntries } from '../services/fuel';

type Period = 'week' | 'month' | 'all';

const periodLabels: Record<Period, string> = {
  week: 'Bu hafta',
  month: 'Bu ay',
  all: 'Tüm zamanlar',
};

export function ReportsScreen() {
  const { user } = useAuth();
  const { trips, tripSyncError, vehicles } = useFleet();
  const [period, setPeriod] = useState<Period>('month');
  const [fuelEntries, setFuelEntries] = useState<FuelEntry[]>([]);
  const [fuelLitresInput, setFuelLitresInput] = useState('');
  const [fuelPriceInput, setFuelPriceInput] = useState('');
  const [fuelOdometerInput, setFuelOdometerInput] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [savingFuel, setSavingFuel] = useState(false);
  const isDemo = Boolean(user?.id.startsWith('usr_demo_'));

  useEffect(() => {
    if (!user || user.role !== 'manager' || isDemo || !user.companyCode) return;
    return watchCompanyFuelEntries(user.companyCode, setFuelEntries, () => {
      Alert.alert('Yakıt kayıtları alınamadı', 'Şirket yetkilerini ve internet bağlantısını kontrol edin.');
    });
  }, [user, isDemo]);

  useEffect(() => {
    if (!selectedVehicleId && vehicles.length) setSelectedVehicleId(vehicles[0].id);
  }, [selectedVehicleId, vehicles]);

  const filteredFuelEntries = useMemo(() => fuelEntries.filter((entry) => {
    if (period === 'week') return isThisWeek(entry.filledAt);
    if (period === 'month') return isSameMonth(entry.filledAt);
    return true;
  }), [fuelEntries, period]);
  const recordedFuelLitres = filteredFuelEntries.reduce((sum, entry) => sum + entry.litres, 0);
  const recordedFuelCost = filteredFuelEntries.reduce((sum, entry) => sum + entry.totalCost, 0);
  const recordedFuelByVehicle = useMemo(() => {
    const totals = new Map<string, { plate: string; litres: number; cost: number; fills: number; latestOdometer: number }>();
    filteredFuelEntries.forEach((entry) => {
      const current = totals.get(entry.vehicleId) ?? { plate: entry.vehiclePlate, litres: 0, cost: 0, fills: 0, latestOdometer: 0 };
      totals.set(entry.vehicleId, { plate: entry.vehiclePlate, litres: current.litres + entry.litres, cost: current.cost + entry.totalCost, fills: current.fills + 1, latestOdometer: Math.max(current.latestOdometer, entry.odometerKm) });
    });
    return [...totals.values()].sort((left, right) => right.cost - left.cost);
  }, [filteredFuelEntries]);

  async function saveFuelEntry() {
    const vehicle = vehicles.find((item) => item.id === selectedVehicleId);
    const litres = Number(fuelLitresInput.replace(',', '.'));
    const unitPrice = Number(fuelPriceInput.replace(',', '.'));
    const odometerKm = Number(fuelOdometerInput.replace(',', '.'));
    if (!user || !vehicle || !Number.isFinite(litres) || litres <= 0 ||
        !Number.isFinite(unitPrice) || unitPrice <= 0 ||
        !Number.isFinite(odometerKm) || odometerKm < vehicle.odometerKm) {
      Alert.alert('Bilgileri kontrol edin', 'Araç seçin; litre, litre fiyatı ve kilometreyi geçerli girin. Kilometre araç sayacından düşük olamaz.');
      return;
    }
    setSavingFuel(true);
    try {
      const input = {
        companyCode: user.companyCode,
        vehicleId: vehicle.id,
        vehiclePlate: vehicle.plate,
        litres,
        unitPrice,
        odometerKm,
        filledAt: new Date().toISOString(),
        recordedBy: user.id,
        recordedByName: user.name,
      };
      if (isDemo) {
        const entry: FuelEntry = {
          ...input,
          id: `demo-fuel-${Date.now()}`,
          totalCost: litres * unitPrice,
          createdAt: new Date().toISOString(),
        };
        setFuelEntries((current) => [entry, ...current]);
      } else {
        await createCompanyFuelEntry(input);
      }
      setFuelLitresInput('');
      setFuelPriceInput('');
      setFuelOdometerInput('');
      Alert.alert('Kayıt eklendi', 'Yakıt dolumu şirket maliyet raporuna kaydedildi.');
    } catch (error) {
      Alert.alert('Kayıt yapılamadı', error instanceof Error ? error.message : 'Yakıt kaydı kaydedilemedi.');
    } finally {
      setSavingFuel(false);
    }
  }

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
    await Share.share({
      message:
        `SEFERÎ • FİLO MALİYET RAPORU\n` +
        `${user?.companyName ?? ''} • ${periodLabels[period]}\n\n` +
        `Sefer sayısı: ${filtered.length}\n` +
        `Toplam mesafe: ${formatNumber(totalKm)} km\n` +
        `Sefer yakıt tahmini: ${formatNumber(totalFuel, 1)} L • ${formatMoney(totalCost)}\n` +
        `Karbon: ${formatNumber(totalCarbon, 1)} kg CO₂\n` +
        `Km başına (sefer tahmini): ${formatMoney(costPerKm)}\n` +
        `Gerçek dolum harcaması: ${formatMoney(recordedFuelCost)} • ${formatNumber(recordedFuelLitres, 1)} L\n` +
        `Ortalama sürüş skoru: ${averageScore}/100\n\n` +
        `Sürücü performansı:\n` +
        driverStats.map((driver) => `• ${driver.name}: ${driver.score}/100 • ${formatNumber(driver.km)} km • ${formatMoney(driver.cost)}`).join('\n'),
    }).catch(() => undefined);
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
            label="SEFER TAHMİNİ"
            tone="turquoise"
            value={formatMoney(totalCost, true)}
          />
        </View>
        <View style={styles.metricRow}>
          <MetricTile
            footer="Sefer tahmini • km başına"
            icon="speedometer-outline"
            label="TAHMİNİ TL/KM"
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

        <SectionHeading subtitle="Gerçek dolum fişleri; sefer yakıt tahminlerinden ayrı hesaplanır." title="Gerçek yakıt kayıtları" />
        <GlassCard padding={15} style={styles.fuelEntryCard}>
          <Text style={styles.fuelFormLabel}>ARAÇ</Text>
          <View style={styles.fuelVehicleList}>
            {vehicles.map((vehicle) => (
              <Pressable
                key={vehicle.id}
                onPress={() => setSelectedVehicleId(vehicle.id)}
                style={[styles.fuelVehicleChip, selectedVehicleId === vehicle.id && styles.fuelVehicleChipActive]}
              >
                <Text style={[styles.fuelVehicleText, selectedVehicleId === vehicle.id && styles.fuelVehicleTextActive]}>{vehicle.plate}</Text>
              </Pressable>
            ))}
          </View>
          {vehicles.length === 0 ? <Text style={styles.fuelHint}>Yakıt kaydı için önce şirkete araç eklenmeli.</Text> : null}
          <View style={styles.fuelInputRow}>
            <View style={styles.fuelInputWrap}>
              <Text style={styles.fuelFormLabel}>LİTRE</Text>
              <TextInput keyboardType="decimal-pad" value={fuelLitresInput} onChangeText={setFuelLitresInput} placeholder="Örn. 320" placeholderTextColor={colors.textFaint} style={styles.fuelInput} />
            </View>
            <View style={styles.fuelInputWrap}>
              <Text style={styles.fuelFormLabel}>₺ / LİTRE</Text>
              <TextInput keyboardType="decimal-pad" value={fuelPriceInput} onChangeText={setFuelPriceInput} placeholder="Örn. 45,50" placeholderTextColor={colors.textFaint} style={styles.fuelInput} />
            </View>
            <View style={styles.fuelInputWrap}>
              <Text style={styles.fuelFormLabel}>KM SAYACI</Text>
              <TextInput keyboardType="number-pad" value={fuelOdometerInput} onChangeText={setFuelOdometerInput} placeholder="Örn. 125000" placeholderTextColor={colors.textFaint} style={styles.fuelInput} />
            </View>
          </View>
          <Pressable disabled={savingFuel || vehicles.length === 0} onPress={() => void saveFuelEntry()} style={[styles.fuelSaveButton, (savingFuel || vehicles.length === 0) && styles.fuelSaveButtonDisabled]}>
            <Ionicons name="add-circle-outline" size={17} color={colors.backgroundDeep} />
            <Text style={styles.fuelSaveText}>{savingFuel ? 'Kaydediliyor…' : 'Yakıt fişini kaydet'}</Text>
          </Pressable>
          <View style={styles.fuelTotalsRow}>
            <View>
              <Text style={styles.fuelTotalLabel}>KAYITLI DOLUM</Text>
              <Text style={styles.fuelTotalValue}>{formatNumber(recordedFuelLitres, 1)} L</Text>
            </View>
            <View>
              <Text style={styles.fuelTotalLabel}>GERÇEK HARCAMA</Text>
              <Text style={styles.fuelTotalValue}>{formatMoney(recordedFuelCost)}</Text>
            </View>
          </View>
          {filteredFuelEntries.length === 0 ? (
            <Text style={styles.fuelHint}>Bu dönemde gerçek dolum kaydı yok. Üstteki formdan fiş bilgilerini ekleyebilirsin.</Text>
          ) : filteredFuelEntries.slice(0, 8).map((entry) => (
            <View key={entry.id} style={styles.fuelHistoryRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fuelHistoryPlate}>{entry.vehiclePlate} • {formatNumber(entry.litres, 1)} L</Text>
                <Text style={styles.fuelHint}>{new Date(entry.filledAt).toLocaleDateString('tr-TR')} • {formatNumber(entry.odometerKm)} km • {formatMoney(entry.unitPrice)}/L</Text>
              </View>
              <Text style={styles.fuelHistoryCost}>{formatMoney(entry.totalCost)}</Text>
            </View>
          ))}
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

        {recordedFuelByVehicle.length > 0 ? (
          <>
            <SectionHeading subtitle="Fişlerden hesaplanan gerçek dolum maliyeti" title="Araç bazında gerçek yakıt" />
            <GlassCard padding={15} style={styles.vehicleCostCard}>
              {recordedFuelByVehicle.map((item) => (
                <View key={item.plate} style={styles.fuelHistoryRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fuelHistoryPlate}>{item.plate}</Text>
                    <Text style={styles.fuelHint}>{item.fills} dolum • {formatNumber(item.litres, 1)} L • son sayaç {formatNumber(item.latestOdometer)} km</Text>
                  </View>
                  <Text style={styles.fuelHistoryCost}>{formatMoney(item.cost)}</Text>
                </View>
              ))}
            </GlassCard>
          </>
        ) : null}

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
  fuelEntryCard: { marginBottom: 18, gap: 10 },
  fuelFormLabel: { color: colors.textMuted, fontSize: 8, fontWeight: '900', letterSpacing: 0.7, marginBottom: 5 },
  fuelVehicleList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fuelVehicleChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceLight },
  fuelVehicleChipActive: { borderColor: colors.turquoise, backgroundColor: 'rgba(53,224,232,0.12)' },
  fuelVehicleText: { color: colors.textSecondary, fontSize: 9, fontWeight: '700' },
  fuelVehicleTextActive: { color: colors.turquoise },
  fuelInputRow: { flexDirection: 'row', gap: 7 },
  fuelInputWrap: { flex: 1, minWidth: 0 },
  fuelInput: { minHeight: 40, borderRadius: 10, paddingHorizontal: 9, color: colors.text, fontSize: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(1,10,16,0.42)' },
  fuelSaveButton: { minHeight: 42, borderRadius: 11, backgroundColor: colors.turquoise, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  fuelSaveButtonDisabled: { opacity: 0.45 },
  fuelSaveText: { color: colors.backgroundDeep, fontSize: 10, fontWeight: '900' },
  fuelTotalsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, borderBottomWidth: 1, borderBottomColor: colors.border },
  fuelTotalLabel: { color: colors.textFaint, fontSize: 7, fontWeight: '900' },
  fuelTotalValue: { color: colors.turquoise, fontSize: 14, fontWeight: '900', marginTop: 3 },
  fuelHistoryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: 'rgba(148,207,221,0.07)' },
  fuelHistoryPlate: { color: colors.text, fontSize: 9, fontWeight: '800' },
  fuelHistoryCost: { color: colors.textSecondary, fontSize: 10, fontWeight: '800' },
  fuelHint: { color: colors.textFaint, fontSize: 8, lineHeight: 13 },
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
