import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Animated, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { BottomTabBar, type TabItem } from '../components/BottomTabBar';
import { AppLogo, PrimaryButton, ScreenBackground } from '../components/ui';
import { colors } from '../design/theme';
import type { TabKey } from '../design/theme';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import { AlertsScreen } from './AlertsScreen';
import { RouteAssistantScreen } from './RouteAssistantScreen';
import { AuthScreen } from './AuthScreen';
import { DriverHomeScreen } from './driver/DriverHomeScreen';
import { DocumentsScreen } from './DocumentsScreen';
import { TripHistoryScreen } from './driver/TripHistoryScreen';
import { FleetScreen } from './FleetScreen';
import { LiveMonitorScreen } from './LiveMonitorScreen';
import { MaintenanceScreen } from './MaintenanceScreen';
import { ProfileScreen } from './ProfileScreen';
import { ReportsScreen } from './ReportsScreen';
import { TripScreen } from './TripScreen';
import { VehicleScreen } from './VehicleScreen';

const driverTabs: TabItem[] = [
  { key: 'home', label: 'Ana Sayfa', icon: 'home-outline', activeIcon: 'home' },
  { key: 'trips', label: 'Seferler', icon: 'navigate-outline', activeIcon: 'navigate' },
  { key: 'assistant', label: 'Asistan', icon: 'compass-outline', activeIcon: 'compass' },
  { key: 'alerts', label: 'Bildirim', icon: 'notifications-outline', activeIcon: 'notifications' },
  { key: 'vehicle', label: 'Aracım', icon: 'bus-outline', activeIcon: 'bus' },
  { key: 'profile', label: 'Profil', icon: 'person-outline', activeIcon: 'person' },
];

const managerTabs: TabItem[] = [
  { key: 'live', label: 'Canlı', icon: 'radio-outline', activeIcon: 'radio' },
  { key: 'fleet', label: 'Filo', icon: 'car-outline', activeIcon: 'car-sport' },
  { key: 'alerts', label: 'Bildirim', icon: 'notifications-outline', activeIcon: 'notifications' },
  { key: 'reports', label: 'Raporlar', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
  { key: 'maintenance', label: 'Bakım', icon: 'construct-outline', activeIcon: 'construct' },
  { key: 'documents', label: 'Evrak', icon: 'documents-outline', activeIcon: 'documents' },
  { key: 'profile', label: 'Profil', icon: 'person-outline', activeIcon: 'person' },
];

function TabTransition({
  trigger,
  children,
  style,
  distance = 16,
}: {
  trigger: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  distance?: number;
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 260,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [progress, trigger]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [distance, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function AppShell() {
  const { user, status, profileIssue, emailVerified, resendVerificationEmail, logout } = useAuth();
  const { unreadCount, loading: fleetLoading } = useFleet();
  const [tabSelection, setTabSelection] = useState<{ userId: string; tab: TabKey } | null>(null);
  const [activeTripUserId, setActiveTripUserId] = useState<string | null>(null);

  if (status === 'loading' || (status === 'signedIn' && fleetLoading)) {
    return (
      <ScreenBackground>
        <View style={styles.loadingWrap}>
          <AppLogo />
          <ActivityIndicator color={colors.turquoise} size="small" style={styles.spinner} />
          <Text style={styles.loadingText}>Filo verileri hazırlanıyor…</Text>
          <Text style={styles.loadingHint}>Oturum doğrulanıyor • Firebase Auth / demo</Text>
        </View>
      </ScreenBackground>
    );
  }

  if (status === 'signedOut' || !user) {
    if (status === 'profileRequired') {
      return (
        <ScreenBackground>
          <View style={styles.accessGate}>
            <AppLogo />
            <Text style={styles.gateTitle}>Şirket profili doğrulanamadı</Text>
            <Text style={styles.gateMessage}>{profileIssue}</Text>
            {!emailVerified ? (
              <PrimaryButton
                title="Doğrulama e-postasını yeniden gönder"
                onPress={() => void resendVerificationEmail().then(
                  () => Alert.alert('E-posta gönderildi', 'Gelen kutunuzu kontrol edin; doğruladıktan sonra yeniden giriş yapın.'),
                  () => Alert.alert('Gönderilemedi', 'E-posta doğrulaması şu anda gönderilemedi. Biraz sonra yeniden deneyin.'),
                )}
              />
            ) : null}
            <PrimaryButton title="Giriş ekranına dön" onPress={() => void logout()} />
          </View>
        </ScreenBackground>
      );
    }
    return <AuthScreen />;
  }

  const userId = user.id;
  const allowedTabs = user.role === 'manager' ? managerTabs : driverTabs;
  const activeTab = tabSelection?.userId === user.id && allowedTabs.some((item) => item.key === tabSelection.tab)
    ? tabSelection.tab
    : user.role === 'manager' ? 'live' : 'home';
  const tripActive = user.role === 'driver' && activeTripUserId === user.id;
  const selectTab = (tab: TabKey) => setTabSelection({ userId: user.id, tab });

  const isManager = user.role === 'manager';
  const tabs = (isManager ? managerTabs : driverTabs).map((tab) =>
    tab.key === 'alerts' ? { ...tab, badge: unreadCount } : tab,
  );

  if (tripActive) {
    return (
      <TabTransition trigger="trip" style={styles.screen}>
        <TripScreen
          onCancel={() => {
            setActiveTripUserId(null);
            selectTab('home');
          }}
          onFinish={() => {
            setActiveTripUserId(null);
            selectTab('trips');
          }}
        />
      </TabTransition>
    );
  }

  function renderScreen() {
    if (isManager) {
      switch (activeTab) {
        case 'fleet':
          return <FleetScreen />;
        case 'alerts':
          return <AlertsScreen />;
        case 'reports':
          return <ReportsScreen />;
        case 'maintenance':
          return <MaintenanceScreen />;
        case 'documents':
          return <DocumentsScreen />;
        case 'profile':
          return <ProfileScreen />;
        case 'live':
        default:
          return <LiveMonitorScreen />;
      }
    }

    switch (activeTab) {
      case 'trips':
        return <TripHistoryScreen />;
      case 'assistant':
        return <RouteAssistantScreen />;
      case 'alerts':
        return <AlertsScreen />;
      case 'vehicle':
        return (
          <VehicleScreen
            onNavigateAlerts={() => selectTab('alerts')}
            onStartTrip={() => setActiveTripUserId(userId)}
          />
        );
      case 'profile':
        return <ProfileScreen />;
      case 'home':
      default:
        return (
          <DriverHomeScreen
            onNavigate={selectTab}
            onStartTrip={() => setActiveTripUserId(userId)}
          />
        );
    }
  }

  return (
    <View style={styles.screen}>
      <TabTransition key={activeTab} trigger={activeTab} style={styles.screen}>
        {renderScreen()}
      </TabTransition>
      <BottomTabBar active={activeTab} items={tabs} onPress={selectTab} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 30,
  },
  spinner: { marginTop: 16 },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  loadingHint: {
    color: colors.textFaint,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  accessGate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    padding: 28,
  },
  gateTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  gateMessage: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
});
