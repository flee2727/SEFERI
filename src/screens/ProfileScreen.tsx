import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Divider,
  GhostButton,
  GlassCard,
  InfoRow,
  MetricTile,
  PageScroll,
  Pill,
  ScreenBackground,
  ScreenHeader,
  ToggleRow,
} from '../components/ui';
import { colors, gradients, radius, shadow } from '../design/theme';
import { formatDateLong, formatMoney, formatNumber, isSameMonth } from '../lib/utils';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import { usePush } from '../providers/PushProvider';
import type { Role } from '../types';

const roleLabels: Record<Role, string> = {
  driver: 'Sürücü',
  manager: 'Şirket Yetkilisi',
};

export function ProfileScreen() {
  const { user, logout, emailVerified } = useAuth();
  const { trips, vehicles, liveDrivers, unreadCount } = useFleet();
  const { registration, registering, sendTest, setEnabled } = usePush();
  const pushEnabled = Boolean(registration?.expoToken || registration?.nativeToken);
  const isDemo = user?.id.startsWith('usr_demo_') ?? false;
  const [coldAlerts, setColdAlerts] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);

  const myTrips = trips.filter((trip) => trip.driverId === user?.id);
  const monthTrips = myTrips.filter((trip) => isSameMonth(trip.startTime));
  const monthKm = monthTrips.reduce((sum, trip) => sum + trip.distanceKm, 0);
  const monthCost = monthTrips.reduce((sum, trip) => sum + trip.fuelCost, 0);
  const avgScore = monthTrips.length
    ? Math.round(monthTrips.reduce((sum, trip) => sum + trip.drivingScore, 0) / monthTrips.length)
    : null;
  const myVehicle = vehicles.find((vehicle) => vehicle.driverId === user?.id);

  function confirmLogout() {
    Alert.alert('Güvenli çıkış', 'Oturumunuz kapatılacak ve cihazdaki aktif oturum anahtarı silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Çıkış yap', style: 'destructive', onPress: () => void logout() },
    ]);
  }

  async function shareCompanyCode() {
    if (!user) return;
    await Share.share({
      message: `SEFERÎ filo daveti\nŞirket: ${user.companyName}\nFilo kodu: ${user.companyCode}\nBu kod ile sürücü hesabı oluşturabilirsiniz.`,
    }).catch(() => undefined);
  }

  if (!user) return null;

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow="HESAP VE GÜVENLİK"
          right={
            <View style={styles.settingsIcon}>
              <Ionicons color={colors.textSecondary} name="settings-outline" size={18} />
            </View>
          }
          subtitle="Profil, filo yetkileri ve güvenli oturum yönetimi."
          title="Profil"
        />

        <GlassCard padding={22} style={styles.profileCard} tint={gradients.hero}>
          <View style={styles.profileTop}>
            <View style={styles.avatarWrap}>
              <Avatar name={user.name} size={72} tone={user.role === 'manager' ? 'violet' : 'turquoise'} />
              <View style={styles.onlineDot} />
            </View>
            <View style={styles.profileText}>
              <Text style={styles.profileName}>{user.name}</Text>
              <Text style={styles.profileEmail}>{user.email}</Text>
              <View style={styles.profilePills}>
                <Pill
                  icon={user.role === 'manager' ? 'business-outline' : 'navigate-outline'}
                  label={roleLabels[user.role]}
                  tone={user.role === 'manager' ? 'violet' : 'turquoise'}
                />
                {isDemo ? (
                  <Pill icon="flask-outline" label="DEMO HESABI" tone="info" />
                ) : (
                  <Pill
                    icon={emailVerified ? 'checkmark-circle-outline' : 'alert-circle-outline'}
                    label={emailVerified ? 'E-POSTA DOĞRULANDI' : 'E-POSTA DOĞRULANMADI'}
                    tone={emailVerified ? 'success' : 'warning'}
                  />
                )}
              </View>
            </View>
          </View>

          <View style={styles.profileDivider} />
          <View style={styles.profileMetaRow}>
            <View style={styles.profileMeta}>
              <Text style={styles.profileMetaLabel}>ŞİRKET</Text>
              <Text style={styles.profileMetaValue}>{user.companyName}</Text>
            </View>
            <View style={styles.profileMeta}>
              <Text style={styles.profileMetaLabel}>ÜYELİK</Text>
              <Text style={styles.profileMetaValue}>{formatDateLong(user.createdAt)}</Text>
            </View>
          </View>
        </GlassCard>

        <Pressable onPress={shareCompanyCode} style={({ pressed }) => pressed && styles.pressed}>
          <GlassCard padding={16} style={styles.companyCodeCard}>
            <View style={styles.companyCodeIcon}>
              <Ionicons color={colors.turquoise} name="key-outline" size={18} />
            </View>
            <View style={styles.companyCodeText}>
              <Text style={styles.companyCodeLabel}>FİLO ERİŞİM KODU</Text>
              <Text style={styles.companyCodeValue}>{user.companyCode}</Text>
              <Text style={styles.companyCodeHint}>Sürücüler bu kod ile şirkete katılır</Text>
            </View>
            <View style={styles.shareButton}>
              <Ionicons color={colors.turquoise} name="share-social-outline" size={16} />
            </View>
          </GlassCard>
        </Pressable>

        {user.role === 'driver' ? (
          <>
            <View style={styles.metricRow}>
              <MetricTile
                footer={`${monthTrips.length} sefer`}
                icon="navigate-outline"
                label="BU AY KM"
                tone="info"
                unit="km"
                value={formatNumber(monthKm)}
              />
              <MetricTile
                footer="Ortalama skor"
                icon="speedometer-outline"
                label="SÜRÜŞ SKORU"
                tone={avgScore == null ? 'info' : avgScore >= 85 ? 'success' : avgScore >= 70 ? 'warning' : 'danger'}
                unit="/100"
                value={avgScore ?? '—'}
              />
            </View>
            <View style={styles.metricRow}>
              <MetricTile
                footer="Tahmini motorin"
                icon="cash-outline"
                label="YAKIT MALİYETİ"
                tone="turquoise"
                value={formatMoney(monthCost, true)}
              />
              <MetricTile
                footer={myVehicle?.plate ?? 'Atanmadı'}
                icon="bus-outline"
                label="AKTİF ARAÇ"
                tone="violet"
                value={myVehicle ? myVehicle.type : '—'}
              />
            </View>
          </>
        ) : (
          <>
            <View style={styles.metricRow}>
              <MetricTile
                footer={`${vehicles.filter((vehicle) => vehicle.status === 'active').length} aktif`}
                icon="bus-outline"
                label="FİLO MEVCUDU"
                tone="turquoise"
                value={vehicles.length}
              />
              <MetricTile
                footer="Canlı takip"
                icon="radio-outline"
                label="AKTİF SEFER"
                tone="success"
                value={liveDrivers.filter((driver) => driver.status !== 'idle').length}
              />
            </View>
            <View style={styles.metricRow}>
              <MetricTile
                footer="Okunmamış"
                icon="notifications-outline"
                label="BİLDİRİM"
                tone="warning"
                value={unreadCount}
              />
              <MetricTile
                footer="Bu ay"
                icon="navigate-outline"
                label="FİLO KM"
                tone="info"
                unit="km"
                value={formatNumber(trips.filter((trip) => isSameMonth(trip.startTime)).reduce((sum, trip) => sum + trip.distanceKm, 0))}
              />
            </View>
          </>
        )}

        <GlassCard padding={17} style={styles.card}>
          <Text style={styles.cardTitle}>Hesap bilgileri</Text>
          <InfoRow icon="mail-outline" label="E-posta" value={user.email} />
          <InfoRow icon="business-outline" label="Şirket" value={user.companyName} />
          <InfoRow icon="shield-checkmark-outline" label="Rol" value={roleLabels[user.role]} />
          <InfoRow icon="calendar-outline" label="Kayıt tarihi" last value={formatDateLong(user.createdAt)} />
        </GlassCard>

        <GlassCard padding={17} style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.cardTitle}>Bildirim tercihleri</Text>
            <Pill
              label={registering ? 'BAĞLANIYOR' : pushEnabled ? 'CİHAZ HAZIR' : 'KAPALI'}
              tone={pushEnabled ? 'success' : 'neutral'}
              dot={pushEnabled}
            />
          </View>
          <ToggleRow
            description="Bu cihazın bildirim izni ve push token kaydı. Şirket push dağıtımı henüz etkin değil."
            icon="notifications-outline"
            onValueChange={(value) => void setEnabled(value)}
            title="Operasyon bildirimleri"
            value={pushEnabled}
          />
          <InfoRow
            icon="radio-outline"
            label="Cihaz kaydı"
            value={registration?.expoToken ? 'Expo token alındı; şirket push servisi bekleniyor' : registration?.reason ?? 'Kayıt bekleniyor'}
            tone={pushEnabled ? 'success' : 'warning'}
            last
          />
          <GhostButton
            icon="send-outline"
            onPress={() => void sendTest()}
            style={styles.pushTestButton}
            title="TEST BİLDİRİMİ GÖNDER"
          />
          <Divider />
          <ToggleRow
            description="2–8°C aralığı dışında anlık uyarı"
            icon="snow-outline"
            onValueChange={setColdAlerts}
            title="Soğuk zincir uyarıları"
            tone="info"
            value={coldAlerts}
          />
          <Divider />
          <ToggleRow
            description="Dokunma ve sefer olaylarında titreşim"
            icon="phone-portrait-outline"
            onValueChange={setHapticsEnabled}
            title="Dokunsal geri bildirim"
            tone="violet"
            value={hapticsEnabled}
          />
        </GlassCard>

        <GlassCard padding={17} style={styles.securityCard}>
          <View style={styles.securityHeader}>
            <View style={styles.securityIcon}>
              <LinearGradient colors={gradients.primary} style={StyleSheet.absoluteFill} />
              <Ionicons color={colors.backgroundDeep} name="shield-checkmark-outline" size={20} />
            </View>
            <View style={styles.securityText}>
              <Text style={styles.securityTitle}>Güvenli oturum</Text>
              <Text style={styles.securitySubtitle}>
                {user.id.startsWith('usr_demo_') ? 'Yerel demo oturumu' : 'Firebase Authentication'}
              </Text>
            </View>
            <Pill label="AKTİF" tone="success" dot />
          </View>
          <View style={styles.securityRow}>
            <Ionicons color={colors.success} name="checkmark-circle" size={14} />
            <Text style={styles.securityItem}>
              {user.id.startsWith('usr_demo_')
                ? 'Demo oturumu Firebase hesabından ayrı tutulur'
                : 'Firebase e-posta doğrulaması tamamlandı'}
            </Text>
          </View>
          <View style={styles.securityRow}>
            <Ionicons color={colors.success} name="checkmark-circle" size={14} />
            <Text style={styles.securityItem}>Şifre uygulama içinde saklanmaz</Text>
          </View>
          <View style={styles.securityRow}>
            <Ionicons color={colors.success} name="checkmark-circle" size={14} />
            <Text style={styles.securityItem}>Oturum anahtarı çıkışta cihazdan siliniyor</Text>
          </View>
        </GlassCard>

        <Pressable onPress={confirmLogout} style={({ pressed }) => [styles.logoutButton, pressed && styles.pressed]}>
          <Ionicons color={colors.danger} name="log-out-outline" size={18} />
          <Text style={styles.logoutText}>GÜVENLİ ÇIKIŞ YAP</Text>
        </Pressable>

        <Text style={styles.version}>SEFERÎ v1.0 • Akıllı Filo Operasyonu</Text>
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  settingsIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(120, 180, 197, 0.08)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  profileCard: { marginBottom: 12 },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarWrap: { position: 'relative' },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.success,
    borderWidth: 2.5,
    borderColor: colors.background,
  },
  profileText: { flex: 1 },
  profileName: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  profileEmail: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 3,
  },
  profilePills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 9,
  },
  profileDivider: {
    height: 1,
    backgroundColor: 'rgba(148, 207, 221, 0.09)',
    marginVertical: 14,
  },
  profileMetaRow: {
    flexDirection: 'row',
    gap: 16,
  },
  profileMeta: { flex: 1 },
  profileMetaLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  profileMetaValue: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 3,
  },
  pressed: { opacity: 0.84 },
  companyCodeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  companyCodeIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(53, 224, 232, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyCodeText: { flex: 1 },
  companyCodeLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 1,
  },
  companyCodeValue: {
    color: colors.turquoise,
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 2.4,
    marginTop: 1,
  },
  companyCodeHint: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 2,
  },
  shareButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(53, 224, 232, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.16)',
  },
  metricRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  card: { marginBottom: 12 },
  cardTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  pushTestButton: { marginTop: 8, alignSelf: 'flex-start' },
  securityCard: { marginBottom: 12 },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  securityIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityText: { flex: 1 },
  securityTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  securitySubtitle: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 4,
  },
  securityItem: {
    color: colors.textMuted,
    fontSize: 9,
    flex: 1,
  },
  logoutButton: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 118, 149, 0.24)',
    backgroundColor: colors.dangerSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
    ...shadow,
  },
  logoutText: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  version: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '600',
    letterSpacing: 0.7,
    textAlign: 'center',
    marginBottom: 6,
  },
});
