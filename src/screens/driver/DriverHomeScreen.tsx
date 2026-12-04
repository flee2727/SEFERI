import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Avatar,
  GlassCard,
  InfoRow,
  MetricTile,
  PageScroll,
  Pill,
  PrimaryButton,
  ProgressBar,
  ScreenBackground,
  ScreenHeader,
  SectionHeading,
} from '../../components/ui';
import { colors, gradients, radius, shadow } from '../../design/theme';
import {
  daysUntil,
  formatDateShort,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatNumber,
  greeting,
  isSameMonth,
  scoreLabel,
} from '../../lib/utils';
import { useAuth } from '../../providers/AuthProvider';
import { useFleet } from '../../providers/FleetProvider';
import type { TabKey } from '../../design/theme';

type Props = {
  onStartTrip: () => void;
  onNavigate: (tab: TabKey) => void;
};

export function DriverHomeScreen({ onStartTrip, onNavigate }: Props) {
  const { user } = useAuth();
  const { vehicles, trips, assignments, unreadCount, fuelStations } = useFleet();
  const insets = useSafeAreaInsets();

  const myVehicle = vehicles.find((vehicle) => vehicle.driverId === user?.id);
  const assignment = assignments
    .filter((item) => item.driverId === user?.id && item.status === 'assigned')
    .sort((a, b) => new Date(a.plannedAt).getTime() - new Date(b.plannedAt).getTime())[0];
  const myTrips = trips.filter((trip) => trip.driverId === user?.id);
  const monthTrips = myTrips.filter((trip) => isSameMonth(trip.startTime));
  const monthKm = monthTrips.reduce((sum, trip) => sum + trip.distanceKm, 0);
  const monthCost = monthTrips.reduce((sum, trip) => sum + trip.fuelCost, 0);
  const avgScore = monthTrips.length
    ? Math.round(monthTrips.reduce((sum, trip) => sum + trip.drivingScore, 0) / monthTrips.length)
    : 0;

  const reminders = myVehicle
    ? [
        { label: 'Periyodik bakım', date: myVehicle.maintenanceDue, icon: 'construct-outline' as const },
        { label: 'Muayene', date: myVehicle.inspectionDue, icon: 'document-text-outline' as const },
        { label: 'Sigorta', date: myVehicle.insuranceDue, icon: 'shield-checkmark-outline' as const },
      ].sort((a, b) => daysUntil(a.date) - daysUntil(b.date))
    : [];

  const nextReminder = reminders[0];
  const nextTrip = myTrips[0];
  const nearestFuel = fuelStations[0];

  return (
    <ScreenBackground>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 118,
        }}
      >
        <View style={styles.topHeader}>
          <View style={styles.greetingText}>
            <Text style={styles.eyebrow}>SEFERÎ • SÜRÜCÜ PANELİ</Text>
            <Text style={styles.greeting}>{greeting()},</Text>
            <Text style={styles.name}>{user?.name?.split(' ')[0] ?? 'Sürücü'}</Text>
          </View>
          <View style={styles.headerActions}>
            <View style={styles.headerButtonHolder}>
              <Avatar name={user?.name ?? 'Sürücü'} size={42} />
              <View style={styles.onlineDot} />
            </View>
            <View style={styles.headerButtonHolder}>
              <Pressable
                accessibilityLabel="Bildirimler"
                onPress={() => onNavigate('alerts')}
                style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
              >
                <Ionicons color={colors.textSecondary} name="notifications-outline" size={19} />
              </Pressable>
              {unreadCount > 0 ? (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <GlassCard padding={0} style={styles.heroCard} tint={gradients.hero}>
          <LinearGradient
            colors={['rgba(59, 241, 240, 0.10)', 'rgba(6, 29, 41, 0.00)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.heroInner}>
            <View style={styles.heroTop}>
              <Pill
                dot
                label={assignment ? 'SEFER ATANDI' : 'SEFERE HAZIR'}
                tone={assignment ? 'info' : 'success'}
              />
              <View style={styles.heroWeather}>
                <Ionicons color={colors.sky} name="partly-sunny-outline" size={14} />
                <Text style={styles.heroWeatherText}>18°C • İstanbul</Text>
              </View>
            </View>

            <View style={styles.vehicleLine}>
              <View>
                <Text style={styles.heroLabel}>ATANAN ARAÇ</Text>
                <Text style={styles.heroPlate}>{myVehicle?.plate ?? 'Araç bekleniyor'}</Text>
                <Text style={styles.heroVehicle}>
                  {myVehicle ? `${myVehicle.brand} ${myVehicle.model} • ${myVehicle.type}` : 'Filo yetkiliniz araç atadığında burada görünür.'}
                </Text>
              </View>
              <View style={styles.truckBadge}>
                <Ionicons color={colors.ice} name="bus-outline" size={28} />
              </View>
            </View>

            <View style={styles.routeMini}>
              <View style={styles.routePoint}>
                <View style={[styles.routeDot, { backgroundColor: colors.turquoise }]} />
                <Text style={styles.routeText} numberOfLines={1}>
                  {assignment?.routeFrom ?? 'Çıkış noktası'}
                </Text>
              </View>
              <View style={styles.routeDashes}>
                {Array.from({ length: 7 }).map((_, index) => (
                  <View key={index} style={styles.routeDash} />
                ))}
              </View>
              <View style={styles.routePoint}>
                <View style={[styles.routeDot, { backgroundColor: colors.violet }]} />
                <Text style={styles.routeText} numberOfLines={1}>
                  {assignment?.routeTo ?? 'Varış noktası'}
                </Text>
              </View>
            </View>
            {assignment ? (
              <View style={styles.assignmentBanner}>
                <Ionicons color={colors.turquoise} name="calendar-outline" size={13} />
                <Text style={styles.assignmentBannerText} numberOfLines={1}>
                  {formatDateTime(assignment.plannedAt)} • {assignment.plate}
                </Text>
                <Pill label="PLANLI" tone="turquoise" />
              </View>
            ) : null}

            <PrimaryButton
              icon="play"
              onPress={onStartTrip}
              style={styles.startButton}
              title="SEFERİ BAŞLAT"
            />
            <View style={styles.heroFooter}>
              <Ionicons color={colors.textMuted} name="camera-outline" size={12} />
              <Text style={styles.heroFooterText}>Fotoğraflı teslim • mühürlü kayıt • canlı GPS</Text>
            </View>
          </View>
        </GlassCard>

        <View style={styles.metricRow}>
          <MetricTile
            footer="Bu ay"
            icon="speedometer-outline"
            label="SÜRÜŞ SKORU"
            tone={avgScore >= 85 ? 'success' : avgScore >= 70 ? 'warning' : 'danger'}
            unit="/100"
            value={avgScore || '—'}
          />
          <MetricTile
            footer={`${monthTrips.length} sefer`}
            icon="navigate-outline"
            label="TOPLAM KM"
            tone="info"
            unit="km"
            value={formatNumber(monthKm)}
          />
        </View>

        <View style={styles.metricRow}>
          <MetricTile
            footer="Tahmini motorin"
            icon="water-outline"
            label="YAKIT MALİYETİ"
            tone="turquoise"
            value={formatMoney(monthCost, true)}
          />
          <MetricTile
            footer="Bu ay ortalaması"
            icon="leaf-outline"
            label="KARBON"
            tone="success"
            unit="kg"
            value={formatNumber(monthTrips.reduce((sum, trip) => sum + trip.carbonKg, 0))}
          />
        </View>

        {myVehicle ? (
          <GlassCard style={styles.card} padding={18}>
            <View style={styles.cardHeaderRow}>
              <View>
                <Text style={styles.cardEyebrow}>ARAÇ SAĞLIĞI</Text>
                <Text style={styles.cardTitle}>Yaklaşan hatırlatmalar</Text>
              </View>
              <Pill
                label={nextReminder ? `${daysUntil(nextReminder.date)} gün` : 'Güncel'}
                tone={nextReminder && daysUntil(nextReminder.date) < 15 ? 'warning' : 'success'}
              />
            </View>
            {reminders.slice(0, 3).map((reminder) => {
              const remaining = daysUntil(reminder.date);
              const tone = remaining < 7 ? 'danger' : remaining < 30 ? 'warning' : 'success';
              return (
                <InfoRow
                  icon={reminder.icon}
                  key={reminder.label}
                  label={reminder.label}
                  tone={tone}
                  value={`${remaining < 0 ? 'Gecikti' : `${remaining} gün`} • ${formatDateShort(reminder.date)}`}
                  onPress={() => onNavigate('vehicle')}
                />
              );
            })}
            <View style={styles.vehicleMetaRow}>
              <View>
                <Text style={styles.metaLabel}>KİLOMETRE</Text>
                <Text style={styles.metaValue}>{formatNumber(myVehicle.odometerKm)} km</Text>
              </View>
              <View style={styles.metaDivider} />
              <View>
                <Text style={styles.metaLabel}>SOĞUK ZİNCİR</Text>
                <Text style={styles.metaValue}>{myVehicle.coldChain ? 'Donanımlı' : 'Yok'}</Text>
              </View>
              <View style={styles.metaDivider} />
              <View>
                <Text style={styles.metaLabel}>DURUM</Text>
                <Text style={[styles.metaValue, { color: colors.success }]}>
                  {myVehicle.status === 'maintenance' ? 'Bakımda' : 'Hazır'}
                </Text>
              </View>
            </View>
          </GlassCard>
        ) : null}

        <View style={styles.operationsRow}>
          <GlassCard padding={16} style={styles.operationCard} onPress={() => onNavigate('alerts')}>
            <View style={styles.operationIcon}>
              <Ionicons color={colors.success} name="radio-outline" size={17} />
            </View>
            <Text style={styles.operationTitle}>UTTS aktif</Text>
            <Text style={styles.operationText}>Sefer belgesi hazır</Text>
            <View style={styles.operationStatus}>
              <View style={styles.operationDot} />
              <Text style={styles.operationStatusText}>Çevrimiçi</Text>
            </View>
          </GlassCard>
          <GlassCard padding={16} style={styles.operationCard} onPress={() => onNavigate('alerts')}>
            <View style={[styles.operationIcon, { backgroundColor: colors.warningSoft }]}>
              <Ionicons color={colors.warning} name="water-outline" size={17} />
            </View>
            <Text style={styles.operationTitle}>Motorin</Text>
            <Text style={styles.operationValue}>₺{nearestFuel.dieselPrice.toFixed(2)}<Text style={styles.operationUnit}>/L</Text></Text>
            <Text style={styles.operationText}>{nearestFuel.distanceKm} km • {nearestFuel.brand}</Text>
          </GlassCard>
        </View>

        <SectionHeading
          action="Tüm seferler"
          onAction={() => onNavigate('trips')}
          title="Son seferler"
          subtitle="Kaydedilmiş sefer özetleriniz"
        />
        {myTrips.slice(0, 2).map((trip) => (
          <GlassCard key={trip.id} onPress={() => onNavigate('trips')} padding={16} style={styles.tripCard}>
            <View style={styles.tripTop}>
              <View style={styles.tripRoute}>
                <View style={styles.tripIcon}>
                  <Ionicons color={colors.turquoise} name="navigate" size={16} />
                </View>
                <View style={styles.tripTextWrap}>
                  <Text style={styles.tripRouteText}>{trip.routeFrom} → {trip.routeTo}</Text>
                  <Text style={styles.tripMeta}>{formatDateShort(trip.startTime)} • {formatDuration(trip.durationSeconds)} • {formatNumber(trip.distanceKm)} km</Text>
                </View>
              </View>
              <View style={styles.tripScore}>
                <Text style={styles.tripScoreValue}>{trip.drivingScore}</Text>
                <Text style={styles.tripScoreLabel}>{scoreLabel(trip.drivingScore)}</Text>
              </View>
            </View>
            <View style={styles.tripBottom}>
              <Pill label={`${trip.signature.slice(0, 20)}…`} tone="neutral" icon="lock-closed-outline" />
              <Text style={styles.tripCost}>{formatMoney(trip.fuelCost)}</Text>
            </View>
          </GlassCard>
        ))}

        {!nextTrip ? (
          <GlassCard style={styles.firstTrip} padding={20}>
            <Ionicons color={colors.turquoise} name="sparkles-outline" size={22} />
            <View style={styles.firstTripText}>
              <Text style={styles.firstTripTitle}>İlk sefer kaydınızı oluşturun</Text>
              <Text style={styles.firstTripSubtitle}>
                Kamera, GPS ve sensör verileriyle güvenli bir sefer başlatabilirsiniz.
              </Text>
            </View>
          </GlassCard>
        ) : (
          <View style={styles.weekCard}>
            <View style={styles.weekHeader}>
              <Text style={styles.weekTitle}>Bu haftanın verimliliği</Text>
              <Text style={styles.weekValue}>{Math.min(100, Math.round((monthKm / 1200) * 100))}%</Text>
            </View>
            <ProgressBar tone="success" value={Math.min(100, Math.round((monthKm / 1200) * 100))} />
            <Text style={styles.weekHint}>Aylık 1.200 km hedefinize göre ilerleme</Text>
          </View>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  greetingText: {
    flex: 1,
  },
  eyebrow: {
    color: colors.turquoise,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  greeting: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 7,
  },
  name: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -1,
    marginTop: -1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerButtonHolder: {
    position: 'relative',
  },
  pressed: {
    opacity: 0.82,
  },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.background,
  },
  bellButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(120, 180, 197, 0.08)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  unreadBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  unreadText: {
    color: colors.backgroundDeep,
    fontSize: 8,
    fontWeight: '900',
  },
  heroCard: {
    marginBottom: 13,
  },
  heroInner: {
    padding: 20,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 17,
  },
  heroWeather: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroWeatherText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  vehicleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroLabel: {
    color: colors.turquoise,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  heroPlate: {
    color: colors.white,
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 4,
  },
  heroVehicle: {
    color: colors.textSecondary,
    fontSize: 10,
    marginTop: 4,
  },
  truckBadge: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: 'rgba(142, 234, 244, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(142, 234, 244, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 17,
    marginBottom: 17,
  },
  routePoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '34%',
  },
  routeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  routeText: {
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  routeDashes: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  routeDash: {
    width: 8,
    height: 1,
    backgroundColor: 'rgba(144, 210, 223, 0.20)',
  },
  startButton: {
    width: '100%',
  },
  assignmentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -4,
    marginBottom: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(53, 224, 232, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.16)',
  },
  assignmentBannerText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 11,
  },
  heroFooterText: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
  },
  metricRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  card: {
    marginTop: 4,
    marginBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 5,
  },
  cardEyebrow: {
    color: colors.turquoise,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  vehicleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    marginTop: 5,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 207, 221, 0.08)',
  },
  metaLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  metaValue: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 3,
  },
  metaDivider: {
    width: 1,
    height: 25,
    backgroundColor: 'rgba(148, 207, 221, 0.09)',
  },
  operationsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  operationCard: {
    flex: 1,
  },
  operationIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  operationTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  operationValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 2,
  },
  operationUnit: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '600',
  },
  operationText: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 3,
  },
  operationStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  operationDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.success,
  },
  operationStatusText: {
    color: colors.success,
    fontSize: 8,
    fontWeight: '800',
  },
  tripCard: {
    marginBottom: 9,
  },
  tripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  tripRoute: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  tripIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(53,224,232,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripTextWrap: {
    flex: 1,
  },
  tripRouteText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  tripMeta: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 3,
  },
  tripScore: {
    alignItems: 'flex-end',
  },
  tripScoreValue: {
    color: colors.success,
    fontSize: 19,
    fontWeight: '900',
  },
  tripScoreLabel: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '600',
  },
  tripBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 11,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,207,221,0.07)',
  },
  tripCost: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  firstTrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  firstTripText: {
    flex: 1,
  },
  firstTripTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  firstTripSubtitle: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
  },
  weekCard: {
    backgroundColor: 'rgba(9, 32, 44, 0.58)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginTop: 3,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  weekTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  weekValue: {
    color: colors.success,
    fontSize: 12,
    fontWeight: '900',
  },
  weekHint: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 7,
  },
});
