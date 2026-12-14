import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import {
  EmptyState,
  GlassCard,
  MetricTile,
  PageScroll,
  Pill,
  ProgressBar,
  ScreenBackground,
  ScreenHeader,
} from '../../components/ui';
import { colors } from '../../design/theme';
import {
  formatDateTime,
  formatDuration,
  formatMoney,
  formatNumber,
  isSameMonth,
  isThisWeek,
  scoreLabel,
  scoreTone,
} from '../../lib/utils';
import { useAuth } from '../../providers/AuthProvider';
import { useFleet } from '../../providers/FleetProvider';
import { retryFailedOfflineTrips } from '../../services/offlineSyncQueue';
import type { TripRecord } from '../../types';

type Filter = 'all' | 'month' | 'week';

const deliveryLabels: Record<TripRecord['deliveryStatus'], string> = {
  delivered: 'Teslim edildi',
  partial: 'Kısmi teslim',
  damaged: 'Hasarlı teslim',
  missing: 'Eksik teslim',
};

export function TripHistoryScreen() {
  const { user } = useAuth();
  const { trips, tripSyncError } = useFleet();
  const [filter, setFilter] = useState<Filter>('month');
  const [expanded, setExpanded] = useState<string | null>(null);

  const myTrips = trips.filter((trip) => trip.driverId === user?.id);
  const filtered = myTrips.filter((trip) => {
    if (filter === 'month') return isSameMonth(trip.startTime);
    if (filter === 'week') return isThisWeek(trip.startTime);
    return true;
  });

  const totalKm = filtered.reduce((sum, trip) => sum + trip.distanceKm, 0);
  const totalCost = filtered.reduce((sum, trip) => sum + trip.fuelCost, 0);
  const avgScore = filtered.length
    ? Math.round(filtered.reduce((sum, trip) => sum + trip.drivingScore, 0) / filtered.length)
    : 0;

  async function shareTrip(trip: TripRecord) {
    await Share.share({
      message:
        `SEFERÎ • Sefer Özeti\n` +
        `${trip.routeFrom} → ${trip.routeTo}\n` +
        `${trip.plate} • ${formatDateTime(trip.startTime)}\n` +
        `Mesafe: ${formatNumber(trip.distanceKm)} km • Süre: ${formatDuration(trip.durationSeconds)}\n` +
        `Yakıt: ${formatMoney(trip.fuelCost)} • Karbon: ${trip.carbonKg.toFixed(1)} kg\n` +
        `Sürüş skoru: ${trip.drivingScore}/100\n` +
        `Teslim alan: ${trip.recipientName ?? 'Belirtilmedi'}\n` +
        `Teslim GPS: ${trip.deliveryLatitude != null && trip.deliveryLongitude != null ? `${trip.deliveryLatitude.toFixed(5)}, ${trip.deliveryLongitude.toFixed(5)}` : 'Kaydedilmedi'}\n` +
        `Teslim zamanı: ${trip.deliveryRecordedAt ? formatDateTime(trip.deliveryRecordedAt) : formatDateTime(trip.endTime)}\n` +
        `SHA-256 içerik özeti: ${trip.signature}`,
    }).catch(() => undefined);
  }

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow="SEFER ARŞİVİ"
          right={
            <View style={styles.archiveBadge}>
              <Ionicons color={colors.turquoise} name="lock-closed-outline" size={15} />
              <Text style={styles.archiveBadgeText}>{myTrips.length}</Text>
            </View>
          }
          subtitle="Kaydedilmiş sefer özetleri ve hesaplanan maliyetler."
          title="Seferlerim"
        />

        {tripSyncError ? (
          <GlassCard padding={12} style={styles.tripCard}>
            <Text style={{ color: colors.warning, fontSize: 11, lineHeight: 17 }}>{tripSyncError}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => { void retryFailedOfflineTrips().catch(() => undefined); }}
              style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10, paddingVertical: 6 }}
            >
              <Ionicons color={colors.turquoise} name="refresh-outline" size={15} />
              <Text style={{ color: colors.turquoise, fontSize: 11, fontWeight: '800' }}>EŞİTLEMEYİ YENİDEN DENE</Text>
            </Pressable>
          </GlassCard>
        ) : null}

        <View style={styles.summaryRow}>
          <MetricTile icon="navigate-outline" label="TOPLAM KM" tone="info" unit="km" value={formatNumber(totalKm)} />
          <MetricTile icon="cash-outline" label="YAKIT" tone="turquoise" value={formatMoney(totalCost, true)} />
        </View>
        <GlassCard padding={16} style={styles.scoreCard}>
          <View style={styles.scoreHeader}>
            <View>
              <Text style={styles.scoreLabel}>ORTALAMA SÜRÜŞ SKORU</Text>
              <Text style={styles.scoreHint}>{filtered.length} sefer üzerinden hesaplandı</Text>
            </View>
            <View style={styles.scoreValueRow}>
              <Text style={styles.scoreValue}>{avgScore || '—'}</Text>
              <Text style={styles.scoreMax}>/100</Text>
            </View>
          </View>
          <ProgressBar
            tone={avgScore >= 85 ? 'success' : avgScore >= 70 ? 'warning' : 'danger'}
            value={avgScore}
          />
        </GlassCard>

        <View style={styles.filters}>
          {([
            { key: 'week' as const, label: 'Bu hafta' },
            { key: 'month' as const, label: 'Bu ay' },
            { key: 'all' as const, label: 'Tümü' },
          ]).map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              style={[styles.filterChip, filter === item.key && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        {filtered.length === 0 ? (
          <EmptyState
            description="Seçilen dönemde tamamlanmış bir sefer bulunmuyor. Yeni bir sefer başlatarak ilk kaydınızı oluşturabilirsiniz."
            icon="receipt-outline"
            title="Henüz sefer kaydı yok"
          />
        ) : (
          filtered.map((trip) => (
            <GlassCard
              key={trip.id}
              onPress={() => setExpanded((current) => (current === trip.id ? null : trip.id))}
              padding={16}
              style={styles.tripCard}
            >
              <View style={styles.tripHeader}>
                <View style={styles.dateBadge}>
                  <Text style={styles.dateDay}>{new Date(trip.startTime).getDate()}</Text>
                  <Text style={styles.dateMonth}>
                    {new Date(trip.startTime).toLocaleDateString('tr-TR', { month: 'short' })}
                  </Text>
                </View>
                <View style={styles.tripHeaderText}>
                  <Text style={styles.tripRoute} numberOfLines={1}>
                    {trip.routeFrom} → {trip.routeTo}
                  </Text>
                  <Text style={styles.tripMeta}>
                    {trip.plate} • {formatDuration(trip.durationSeconds)} • {formatNumber(trip.distanceKm)} km
                  </Text>
                </View>
                <View style={styles.scoreBubble}>
                  <Text style={[styles.scoreNumber, { color: colors[scoreTone(trip.drivingScore)] }]}>
                    {trip.drivingScore}
                  </Text>
                  <Text style={styles.scoreCaption}>{scoreLabel(trip.drivingScore)}</Text>
                </View>
              </View>

              <View style={styles.tripPills}>
                <Pill label={deliveryLabels[trip.deliveryStatus]} tone={trip.deliveryStatus === 'delivered' ? 'success' : 'warning'} />
                <Pill label={trip.coldChain ? 'Soğuk zincir' : 'Standart'} tone={trip.coldChain ? 'info' : 'neutral'} />
                <Pill label={trip.tripType === 'shared' ? 'Paylaşımlı' : 'Tek sürücü'} tone="violet" />
              </View>

              <View style={styles.costRow}>
                <View>
                  <Text style={styles.costLabel}>YAKIT</Text>
                  <Text style={styles.costValue}>{formatMoney(trip.fuelCost)}</Text>
                </View>
                <View style={styles.costDivider} />
                <View>
                  <Text style={styles.costLabel}>KARBON</Text>
                  <Text style={styles.costValue}>{trip.carbonKg.toFixed(1)} kg</Text>
                </View>
                <View style={styles.costDivider} />
                <View>
                  <Text style={styles.costLabel}>MAKS. HIZ</Text>
                  <Text style={styles.costValue}>{trip.maxSpeedKmh} km/s</Text>
                </View>
              </View>

              {expanded === trip.id ? (
                <View style={styles.details}>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="time-outline" size={14} />
                    <Text style={styles.detailLabel}>Başlangıç</Text>
                    <Text style={styles.detailValue}>{formatDateTime(trip.startTime)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="flag-outline" size={14} />
                    <Text style={styles.detailLabel}>Bitiş</Text>
                    <Text style={styles.detailValue}>{formatDateTime(trip.endTime)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="water-outline" size={14} />
                    <Text style={styles.detailLabel}>Yakıt tüketimi</Text>
                    <Text style={styles.detailValue}>{trip.fuelLiters.toFixed(1)} L</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="speedometer-outline" size={14} />
                    <Text style={styles.detailLabel}>Ortalama hız</Text>
                    <Text style={styles.detailValue}>{trip.averageSpeedKmh} km/s</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="snow-outline" size={14} />
                    <Text style={styles.detailLabel}>Sıcaklık aralığı</Text>
                    <Text style={styles.detailValue}>
                      {trip.coldChain && trip.minTemp != null ? `${trip.minTemp.toFixed(1)}°C – ${trip.maxTemp?.toFixed(1)}°C` : 'Uygulanmıyor'}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="person-outline" size={14} />
                    <Text style={styles.detailLabel}>Teslim alan</Text>
                    <Text style={styles.detailValue}>{trip.recipientName ?? 'Belirtilmedi'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="location-outline" size={14} />
                    <Text style={styles.detailLabel}>Teslim GPS</Text>
                    <Text style={styles.detailValue}>{trip.deliveryLatitude != null && trip.deliveryLongitude != null ? `${trip.deliveryLatitude.toFixed(5)}, ${trip.deliveryLongitude.toFixed(5)}` : 'Kaydedilmedi'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Ionicons color={colors.textMuted} name="lock-closed-outline" size={14} />
                    <Text style={styles.detailLabel}>Dorse mührü</Text>
                    <Text style={styles.detailValue}>{trip.sealNo ?? 'Kayıtlı değil'}</Text>
                  </View>
                  {trip.deliveryNote ? (
                    <View style={styles.deliveryNote}>
                      <Ionicons color={colors.warning} name="information-circle-outline" size={14} />
                      <Text style={styles.deliveryNoteText}>{trip.deliveryNote}</Text>
                    </View>
                  ) : null}
                  <View style={styles.signatureBox}>
                    <View style={styles.signatureTop}>
                      <Ionicons color={colors.turquoise} name="shield-checkmark-outline" size={14} />
                      <Text style={styles.signatureLabel}>SHA-256 İÇERİK ÖZETİ</Text>
                    </View>
                    <Text style={styles.signatureValue}>{trip.signature}</Text>
                    <Text style={styles.signatureHint}>
                      Bu cihazda hesaplanan kontrol özetidir; sunucu imzası veya değiştirilemezlik kanıtı değildir.
                    </Text>
                  </View>
                  <Pressable onPress={() => shareTrip(trip)} style={styles.shareButton}>
                    <Ionicons color={colors.turquoise} name="share-social-outline" size={14} />
                    <Text style={styles.shareText}>Sefer raporunu paylaş</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.expandHint}>
                  <Text style={styles.expandHintText}>Detaylar ve içerik özeti</Text>
                  <Ionicons color={colors.textFaint} name="chevron-down" size={13} />
                </View>
              )}
            </GlassCard>
          ))
        )}
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  archiveBadge: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: 'rgba(53,224,232,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(53,224,232,0.16)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  archiveBadgeText: {
    color: colors.turquoise,
    fontSize: 12,
    fontWeight: '900',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  scoreCard: {
    marginBottom: 16,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  scoreLabel: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  scoreHint: {
    color: colors.textFaint,
    fontSize: 9,
    marginTop: 3,
  },
  scoreValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scoreValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '900',
  },
  scoreMax: {
    color: colors.textMuted,
    fontSize: 9,
  },
  filters: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 14,
  },
  filterChip: {
    flex: 1,
    minHeight: 36,
    borderRadius: 12,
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
  filterTextActive: {
    color: colors.text,
  },
  tripCard: {
    marginBottom: 10,
  },
  tripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dateBadge: {
    width: 38,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(53,224,232,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(53,224,232,0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateDay: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 17,
  },
  dateMonth: {
    color: colors.turquoise,
    fontSize: 7,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  tripHeaderText: {
    flex: 1,
  },
  tripRoute: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  tripMeta: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 3,
  },
  scoreBubble: {
    alignItems: 'flex-end',
  },
  scoreNumber: {
    fontSize: 19,
    fontWeight: '900',
  },
  scoreCaption: {
    color: colors.textMuted,
    fontSize: 7,
    fontWeight: '600',
  },
  tripPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 12,
  },
  costRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 13,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,207,221,0.08)',
  },
  costLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  costValue: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
  costDivider: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(148,207,221,0.08)',
  },
  details: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,207,221,0.08)',
    gap: 9,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailLabel: {
    color: colors.textMuted,
    fontSize: 10,
    flex: 1,
  },
  detailValue: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '700',
    maxWidth: '55%',
    textAlign: 'right',
  },
  deliveryNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: colors.warningSoft,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
  },
  deliveryNoteText: {
    color: '#F7D998',
    fontSize: 9,
    lineHeight: 14,
    flex: 1,
  },
  signatureBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(53,224,232,0.14)',
    backgroundColor: 'rgba(53,224,232,0.05)',
    padding: 11,
    marginTop: 4,
  },
  signatureTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  signatureLabel: {
    color: colors.turquoise,
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 1,
  },
  signatureValue: {
    color: colors.ice,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 4,
  },
  signatureHint: {
    color: colors.textFaint,
    fontSize: 8,
    lineHeight: 12,
    marginTop: 4,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    marginTop: 4,
  },
  shareText: {
    color: colors.turquoise,
    fontSize: 10,
    fontWeight: '800',
  },
  expandHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 10,
  },
  expandHintText: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '600',
  },
});
