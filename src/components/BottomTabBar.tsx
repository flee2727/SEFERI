import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, gradients, radius } from '../design/theme';
import type { TabKey } from '../design/theme';
import { CountBadge } from './ui';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export type TabItem = {
  key: TabKey;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  activeIcon: React.ComponentProps<typeof Ionicons>['name'];
  badge?: number;
};

export function BottomTabBar({
  items,
  active,
  onPress,
}: {
  items: TabItem[];
  active: TabKey;
  onPress: (key: TabKey) => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { bottom: Math.max(insets.bottom, 8) + 8 }]}>
      <LinearGradient colors={gradients.glass} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LiquidGlassSurface radius={26} tintColor="rgba(22, 96, 112, 0.22)" />
      <View pointerEvents="none" style={styles.highlight} />
      <View style={styles.row}>
        {items.map((item) => {
          const isActive = item.key === active;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={item.label}
              onPress={() => {
                if (Platform.OS !== 'web') {
                  void Haptics.selectionAsync().catch(() => undefined);
                }
                onPress(item.key);
              }}
              style={styles.tab}
            >
              <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                {isActive ? (
                  <LinearGradient
                    colors={['rgba(53, 224, 232, 0.20)', 'rgba(53, 224, 232, 0.07)']}
                    style={StyleSheet.absoluteFill}
                  />
                ) : null}
                <Ionicons
                  color={isActive ? colors.turquoise : colors.textMuted}
                  name={isActive ? item.activeIcon : item.icon}
                  size={19}
                />
                {item.key === 'alerts' && item.badge ? <CountBadge count={item.badge} /> : null}
              </View>
              <Text style={[styles.label, isActive && styles.labelActive]}>{item.label}</Text>
              {isActive ? <View style={styles.activeDot} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 68,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(148, 226, 239, 0.14)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.36,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 18,
  },
  highlight: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 1,
    backgroundColor: 'rgba(210, 251, 255, 0.18)',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  tab: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    width: 32,
    height: 26,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconWrapActive: {
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.15)',
  },
  label: {
    color: colors.textMuted,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  labelActive: {
    color: colors.ice,
  },
  activeDot: {
    position: 'absolute',
    bottom: 3,
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.turquoise,
  },
});
