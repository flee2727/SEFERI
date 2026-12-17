import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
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
} from '../components/ui';
import { colors } from '../design/theme';
import { formatDateTime, formatMoney, relativeTime } from '../lib/utils';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import type { AppNotification, NotificationKind } from '../types';

type FilterKey = 'all' | 'utts' | 'fuel' | 'maintenance' | 'violation' | 'status' | 'announcement';

type ComposeKind = 'violation' | 'status' | 'announcement';

const filters: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'utts', label: 'UTTS' },
  { key: 'fuel', label: 'Yakıt' },
  { key: 'maintenance', label: 'Bakım' },
  { key: 'violation', label: 'İhlal' },
  { key: 'status', label: 'Durum' },
  { key: 'announcement', label: 'Duyuru' },
];

const notificationMeta: Record<
  NotificationKind,
  { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }
> = {
  utts: { icon: 'document-text-outline', label: 'UTTS' },
  fuel: { icon: 'water-outline', label: 'Yakıt' },
  maintenance: { icon: 'construct-outline', label: 'Bakım' },
  violation: { icon: 'warning-outline', label: 'İhlal' },
  status: { icon: 'information-circle-outline', label: 'Durum' },
  break: { icon: 'cafe-outline', label: 'Mola' },
  coldchain: { icon: 'snow-outline', label: 'Soğuk zincir' },
  system: { icon: 'shield-checkmark-outline', label: 'Sistem' },
  announcement: { icon: 'megaphone-outline', label: 'Şirket duyurusu' },
};

function severityColor(notification: AppNotification) {
  switch (notification.severity) {
    case 'danger':
      return { fg: colors.danger, bg: colors.dangerSoft };
    case 'warning':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'success':
      return { fg: colors.success, bg: colors.successSoft };
    default:
      return { fg: colors.info, bg: colors.infoSoft };
  }
}

export function AlertsScreen() {
  const { user } = useAuth();
  const isDemo = user?.id.startsWith('usr_demo_') ?? false;
  const {
    notifications,
    notificationsSyncError,
    unreadCount,
    markRead,
    markAllRead,
    sendNotification,
    fuelStations,
    vehicles,
  } = useFleet();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [composerOpen, setComposerOpen] = useState(false);
  const [composeKind, setComposeKind] = useState<ComposeKind>('violation');
  const [composeTitle, setComposeTitle] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [sending, setSending] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(timer);
  }, []);

  const filtered = useMemo(
    () =>
      notifications.filter((notification) =>
        filter === 'all' ? true : notification.kind === filter,
      ),
    [filter, notifications],
  );

  const maintenanceDue = now === 0 ? [] : vehicles.filter((vehicle) => {
    const days = Math.ceil((new Date(vehicle.maintenanceDue).getTime() - now) / 86_400_000);
    return days <= 15;
  });

  function openComposer(kind: ComposeKind) {
    setComposeKind(kind);
    setComposeTitle(kind === 'violation' ? 'Sürücü ihlal bildirimi' : kind === 'announcement' ? 'Şirket duyurusu' : 'Sefer durum bildirimi');
    setComposeBody('');
    setComposerOpen(true);
  }

  function submitNotification() {
    if (composeBody.trim().length < 8) {
      Alert.alert('Eksik bildirim', 'Bildirim metni en az 8 karakter olmalı.');
      return;
    }

    setSending(true);
    sendNotification({
      kind: composeKind,
      title: composeTitle.trim() || (composeKind === 'violation' ? 'İhlal bildirimi' : composeKind === 'announcement' ? 'Şirket duyurusu' : 'Durum bildirimi'),
      body: composeBody.trim(),
      severity: composeKind === 'violation' ? 'warning' : 'info',
      outgoing: true,
    });
    setSending(false);
    setComposerOpen(false);
    setComposeBody('');
    Alert.alert(
      'Bildirim oluşturuldu',
      isDemo
        ? 'Demo bildirimi cihazdaki merkeze eklendi.'
        : 'Bildirim şirket bildirim merkezine gönderildi. Senkronizasyon sorununda uyarı bandı görünür.',
    );
  }

  const quickPresets = composeKind === 'violation'
    ? ['Hız ihlali', 'Mola ihlali', 'Soğuk zincir sapması', 'Mühür uyuşmazlığı']
    : composeKind === 'announcement'
      ? ['Operasyon bilgilendirmesi', 'Belge hatırlatması', 'Bakım planı', 'Şirket toplantısı']
      : ['Yolda', 'Teslimat noktasına yaklaştı', 'Teslim tamamlandı', 'Mola başladı'];

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow={user?.role === 'manager' ? 'FİLO BİLDİRİM MERKEZİ' : 'BİLDİRİM MERKEZİ'}
          right={
            <View style={styles.headerActions}>
              {unreadCount > 0 ? (
                <Pressable onPress={markAllRead} style={styles.readAllButton} hitSlop={8}>
                  <Ionicons color={colors.turquoise} name="checkmark-done-outline" size={14} />
                  <Text style={styles.readAllText}>{unreadCount} okundu</Text>
                </Pressable>
              ) : (
                <Pill dot label="GÜNCEL" tone="success" />
              )}
            </View>
          }
          subtitle="Bu ekranda yalnızca uygulamada kayıtlı bildirimler gösterilir."
          title="Bildirimler"
        />

        <GlassCard padding={16} style={styles.heroCard} tint={undefined}>
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <Ionicons color={colors.success} name="radio-outline" size={18} />
            </View>
            <View style={styles.heroText}>
              <Text style={styles.heroTitle}>{isDemo ? 'Demo bildirim merkezi' : 'Bildirim merkezi'}</Text>
              <Text style={styles.heroSubtitle}>
                {user?.companyName ?? 'Şirket bilgisi yok'} • Harici push ve UTTS bağlantısı etkin değil
              </Text>
            </View>
            <Pill label={isDemo ? 'DEMO' : 'YEREL'} tone="neutral" />
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroStats}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>OKUNMAMIŞ</Text>
              <Text style={styles.heroStatValue}>{unreadCount}</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>BAKIM YAKIN</Text>
              <Text style={styles.heroStatValue}>{maintenanceDue.length}</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatLabel}>MOTORİN</Text>
              <Text style={styles.heroStatValue}>{fuelStations[0] ? `${formatMoney(fuelStations[0].dieselPrice)}/L` : 'Veri yok'}</Text>
            </View>
          </View>
        </GlassCard>

        {notificationsSyncError ? (
          <GlassCard padding={14} style={{ borderColor: colors.warning }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons color={colors.warning} name="alert-circle-outline" size={18} />
              <Text style={{ flex: 1, color: colors.warning, fontSize: 13, lineHeight: 18 }}>
                {notificationsSyncError}
              </Text>
            </View>
          </GlassCard>
        ) : null}

        <View style={styles.actionRow}>
          <Pressable onPress={() => openComposer('violation')} style={styles.actionTile}>
            <View style={[styles.actionIcon, { backgroundColor: colors.dangerSoft }]}>
              <Ionicons color={colors.danger} name="warning-outline" size={17} />
            </View>
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>İhlal bildir</Text>
              <Text style={styles.actionSubtitle}>Hız, mola, mühür</Text>
            </View>
            <Ionicons color={colors.textFaint} name="chevron-forward" size={14} />
          </Pressable>
          <Pressable onPress={() => openComposer('status')} style={styles.actionTile}>
            <View style={[styles.actionIcon, { backgroundColor: colors.infoSoft }]}>
              <Ionicons color={colors.info} name="chatbubble-ellipses-outline" size={17} />
            </View>
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>Durum bildir</Text>
              <Text style={styles.actionSubtitle}>Teslim, yol, mola</Text>
            </View>
            <Ionicons color={colors.textFaint} name="chevron-forward" size={14} />
          </Pressable>
          {user?.role === 'manager' ? (
            <Pressable onPress={() => openComposer('announcement')} style={styles.actionTile}>
              <View style={[styles.actionIcon, { backgroundColor: colors.successSoft }]}>
                <Ionicons color={colors.success} name="megaphone-outline" size={17} />
              </View>
              <View style={styles.actionText}>
                <Text style={styles.actionTitle}>Duyuru yayınla</Text>
                <Text style={styles.actionSubtitle}>Tüm şirkete bilgilendirme</Text>
              </View>
              <Ionicons color={colors.textFaint} name="chevron-forward" size={14} />
            </Pressable>
          ) : null}
        </View>

        {composerOpen ? (
          <GlassCard padding={18} style={styles.composerCard}>
            <View style={styles.composerHeader}>
              <View>
                <Text style={styles.composerEyebrow}>
                  {composeKind === 'violation' ? 'İHLAL BİLDİRİMİ' : composeKind === 'announcement' ? 'ŞİRKET DUYURUSU' : 'DURUM BİLDİRİMİ'}
                </Text>
                <Text style={styles.composerTitle}>{composeKind === 'announcement' ? 'Şirketteki tüm üyelere yayınla' : 'Filo yetkilisine gönder'}</Text>
              </View>
              <Pressable onPress={() => setComposerOpen(false)} hitSlop={8}>
                <Ionicons color={colors.textMuted} name="close" size={18} />
              </Pressable>
            </View>

            <View style={styles.presetRow}>
              {quickPresets.map((preset) => (
                <Pressable
                  key={preset}
                  onPress={() => {
                    setComposeBody((current) =>
                      current ? `${current} • ${preset}` : `${preset}: `,
                    );
                  }}
                  style={styles.presetChip}
                >
                  <Text style={styles.presetText}>{preset}</Text>
                </Pressable>
              ))}
            </View>

            <TextField
              icon="create-outline"
              label="Başlık"
              onChangeText={setComposeTitle}
              placeholder="Bildirim başlığı"
              value={composeTitle}
            />
            <TextField
              icon="chatbubble-outline"
              label="Mesaj"
              multiline
              onChangeText={setComposeBody}
              placeholder={
                composeKind === 'violation'
                  ? 'Örn. Araç ve olayla ilgili kısa bilgi.'
                  : composeKind === 'announcement'
                    ? 'Şirket çalışanlarına iletilecek duyuru metni…'
                    : 'Örn. Teslimat noktasına 12 km kaldı, trafik yoğun.'
              }
              style={styles.composerField}
              value={composeBody}
            />
            <PrimaryButton
              icon="send-outline"
              loading={sending}
              onPress={submitNotification}
              style={styles.sendButton}
              title="BİLDİRİMİ GÖNDER"
            />
          </GlassCard>
        ) : null}

        <SectionHeading
          subtitle={`${filtered.length} bildirim gösteriliyor`}
          title="Bildirim akışı"
        />

        <ScrollView
          contentContainerStyle={styles.filterRow}
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {filters.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filtered.length === 0 ? (
          <EmptyState
            description="Bu kategoride bildirim bulunmuyor. Yeni bildirimler geldiğinde burada görünecek."
            icon="notifications-off-outline"
            title="Bildirim yok"
          />
        ) : (
          filtered.map((notification) => {
            const meta = notificationMeta[notification.kind];
            const tone = severityColor(notification);
            return (
              <Pressable
                key={notification.id}
                onPress={() => markRead(notification.id)}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <GlassCard padding={14} style={styles.notificationCard}>
                  <View style={styles.notificationTop}>
                    <View style={[styles.notificationIcon, { backgroundColor: tone.bg }]}>
                      <Ionicons color={tone.fg} name={meta.icon} size={16} />
                    </View>
                    <View style={styles.notificationText}>
                      <View style={styles.notificationTitleRow}>
                        <Text style={styles.notificationTitle}>{notification.title}</Text>
                        {!notification.read ? <View style={styles.unreadDot} /> : null}
                      </View>
                      <Text style={styles.notificationBody}>{notification.body}</Text>
                      <View style={styles.notificationMetaRow}>
                        <Pill label={meta.label} tone={notification.severity === 'danger' ? 'danger' : notification.severity === 'warning' ? 'warning' : notification.severity === 'success' ? 'success' : 'info'} />
                        <Text style={styles.notificationTime}>{relativeTime(notification.createdAt)}</Text>
                        {notification.outgoing ? (
                          <View style={styles.outgoingPill}>
                            <Ionicons color={colors.turquoise} name="send-outline" size={9} />
                            <Text style={styles.outgoingText}>YEREL KAYIT</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </View>
                </GlassCard>
              </Pressable>
            );
          })
        )}

        <SectionHeading
          action="Tümü"
          onAction={() => setFilter('all')}
          subtitle="Bağlı yakıt verisi varsa burada gösterilir"
          title="Yakıt istasyonları"
        />
        <GlassCard padding={16} style={styles.fuelCard}>
          {fuelStations.length === 0 ? <EmptyState description="Bu hesap için yakıt istasyonu sağlayıcısı bağlı değil." icon="water-outline" title="Yakıt verisi yok" /> : fuelStations.map((station, index) => (
            <View
              key={station.id}
              style={[styles.fuelRow, index < fuelStations.length - 1 && styles.fuelRowBorder]}
            >
              <View style={styles.fuelLogo}>
                <Text style={styles.fuelLogoText}>{station.brand.slice(0, 2).toUpperCase()}</Text>
              </View>
              <View style={styles.fuelText}>
                <Text style={styles.fuelName}>{station.name}</Text>
                <Text style={styles.fuelDistance}>{station.distanceKm} km ileride • {formatMoney(station.dieselPrice)}/L</Text>
              </View>
              <Pill
                label={index === 0 ? 'EN YAKIN' : `${station.distanceKm} km`}
                tone={index === 0 ? 'turquoise' : 'neutral'}
              />
            </View>
          ))}
        </GlassCard>

        {maintenanceDue.length > 0 ? (
          <>
            <SectionHeading
              subtitle="15 gün içinde bakımı gelen araçlar"
              title="Bakım hatırlatmaları"
            />
            {maintenanceDue.map((vehicle) => {
              const days = Math.ceil(
                (new Date(vehicle.maintenanceDue).getTime() - now) / 86_400_000,
              );
              return (
                <GlassCard key={vehicle.id} padding={14} style={styles.maintenanceCard}>
                  <View style={[styles.notificationIcon, { backgroundColor: colors.warningSoft }]}>
                    <Ionicons color={colors.warning} name="construct-outline" size={16} />
                  </View>
                  <View style={styles.maintenanceText}>
                    <Text style={styles.maintenanceTitle}>{vehicle.plate} • Bakım</Text>
                    <Text style={styles.maintenanceBody}>
                      {vehicle.brand} {vehicle.model} • {formatDateTime(vehicle.maintenanceDue)}
                    </Text>
                  </View>
                  <Pill
                    label={days <= 0 ? 'GECİKTİ' : `${days} GÜN`}
                    tone={days <= 3 ? 'danger' : days <= 7 ? 'warning' : 'info'}
                  />
                </GlassCard>
              );
            })}
          </>
        ) : null}
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    alignItems: 'flex-end',
  },
  readAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(53, 224, 232, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.16)',
  },
  readAllText: {
    color: colors.turquoise,
    fontSize: 8,
    fontWeight: '800',
  },
  heroCard: { marginBottom: 12 },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: { flex: 1 },
  heroTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  heroSubtitle: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 3,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(148, 207, 221, 0.08)',
    marginVertical: 12,
  },
  heroStats: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroStat: { flex: 1 },
  heroStatLabel: {
    color: colors.textFaint,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  heroStatValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '900',
    marginTop: 3,
  },
  heroStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(148, 207, 221, 0.08)',
    marginHorizontal: 10,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 14,
  },
  actionTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(8, 31, 43, 0.62)',
    padding: 11,
  },
  actionIcon: {
    width: 31,
    height: 31,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { flex: 1 },
  actionTitle: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
  },
  actionSubtitle: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  composerCard: {
    marginBottom: 16,
    gap: 11,
  },
  composerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  composerEyebrow: {
    color: colors.turquoise,
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  composerTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 4,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(144, 207, 220, 0.12)',
    backgroundColor: 'rgba(120, 200, 255, 0.05)',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  presetText: {
    color: colors.textSecondary,
    fontSize: 8,
    fontWeight: '700',
  },
  composerField: { marginTop: 2 },
  sendButton: { width: '100%', marginTop: 2 },
  filterRow: {
    gap: 7,
    paddingBottom: 12,
    paddingRight: 12,
  },
  filterChip: {
    minHeight: 33,
    borderRadius: 11,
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
  notificationCard: { marginBottom: 8 },
  notificationTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  notificationIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationText: { flex: 1 },
  notificationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  notificationTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
    flex: 1,
  },
  unreadDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.turquoise,
  },
  notificationBody: {
    color: colors.textMuted,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 4,
  },
  notificationMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 8,
  },
  notificationTime: {
    color: colors.textFaint,
    fontSize: 8,
  },
  outgoingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 'auto',
  },
  outgoingText: {
    color: colors.turquoise,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  pressed: { opacity: 0.86 },
  fuelCard: { marginBottom: 18 },
  fuelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  fuelRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 207, 221, 0.08)',
  },
  fuelLogo: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fuelLogoText: {
    color: colors.warning,
    fontSize: 9,
    fontWeight: '900',
  },
  fuelText: { flex: 1 },
  fuelName: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  fuelDistance: {
    color: colors.textFaint,
    fontSize: 8,
    marginTop: 2,
  },
  maintenanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  maintenanceText: { flex: 1 },
  maintenanceTitle: {
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
  },
  maintenanceBody: {
    color: colors.textMuted,
    fontSize: 8,
    marginTop: 3,
  },
});
