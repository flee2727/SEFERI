import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../design/theme';
import type { TabKey } from '../design/theme';
import { CountBadge } from './ui';

export type TabItem = {
  key: TabKey;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  activeIcon: React.ComponentProps<typeof Ionicons>['name'];
  badge?: number;
};

export function BottomTabBar({ items, active, onPress }: {
  items: TabItem[];
  active: TabKey;
  onPress: (key: TabKey) => void;
}) {
  const insets = useSafeAreaInsets();
  const [moreOpen, setMoreOpen] = useState(false);
  const primary = items.length > 5 ? items.slice(0, 4) : items;
  const extra = items.slice(primary.length);
  const extraActive = extra.some((item) => item.key === active);

  function choose(key: TabKey) {
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
    setMoreOpen(false);
    onPress(key);
  }

  return (
    <>
      <View style={[styles.wrap, { bottom: Math.max(insets.bottom, 8) + 8 }]}>
        {primary.map((item) => {
          const selected = item.key === active;
          return (
            <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected }}
              accessibilityLabel={item.label} onPress={() => choose(item.key)} style={styles.tab}>
              <View style={[styles.iconWrap, selected && styles.selected]}>
                <Ionicons color={selected ? colors.onPrimary : colors.textMuted} name={selected ? item.activeIcon : item.icon} size={20} />
                {item.badge ? <CountBadge count={item.badge} /> : null}
              </View>
              <Text numberOfLines={1} style={[styles.label, selected && styles.labelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
        {extra.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Diğer menüler"
            accessibilityState={{ expanded: moreOpen }} onPress={() => setMoreOpen(true)} style={styles.tab}>
            <View style={[styles.iconWrap, extraActive && styles.selected]}>
              <Ionicons color={extraActive ? colors.onPrimary : colors.textMuted} name="grid-outline" size={20} />
            </View>
            <Text numberOfLines={1} style={[styles.label, extraActive && styles.labelActive]}>Diğer</Text>
          </Pressable>
        ) : null}
      </View>
      <Modal visible={moreOpen} transparent animationType="fade" onRequestClose={() => setMoreOpen(false)}>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Menüyü kapat" style={StyleSheet.absoluteFill} onPress={() => setMoreOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Diğer menüler</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Kapat" hitSlop={12} onPress={() => setMoreOpen(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            {extra.map((item) => (
              <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: item.key === active }}
                onPress={() => choose(item.key)} style={[styles.menuItem, item.key === active && styles.menuSelected]}>
                <Ionicons name={item.icon} color={colors.text} size={23} />
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Ionicons name={item.key === active ? 'checkmark' : 'chevron-forward'} size={19} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute', left: 14, right: 14, height: 70,
    borderRadius: 22, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 4, shadowColor: '#111111', shadowOpacity: 0.12,
    shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 4 },
  iconWrap: { width: 42, height: 30, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.action },
  label: { color: colors.textMuted, fontSize: 10, fontWeight: '600', maxWidth: '100%' },
  labelActive: { color: colors.turquoise, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 22, gap: 8 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sheetTitle: { color: colors.text, fontSize: 21, fontWeight: '800' },
  menuItem: { flexDirection: 'row', gap: 14, alignItems: 'center', minHeight: 54, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  menuSelected: { backgroundColor: colors.backgroundSoft, borderColor: colors.borderStrong },
  menuLabel: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
});
