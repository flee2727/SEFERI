import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, gradients, radius, shadow } from '../design/theme';
import { initials } from '../lib/utils';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

function tapFeedback() {
  if (Platform.OS !== 'web') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  }
}

export function ScreenBackground({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.screen, style]}>
      <LinearGradient colors={gradients.app} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={styles.ambientWash} />
      {children}
    </View>
  );
}

export function PageScroll({
  children,
  contentContainerStyle,
  bottomPadding = 116,
  style,
  ...props
}: ScrollViewProps & {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  bottomPadding?: number;
}) {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={[styles.flex, style]}
      contentContainerStyle={[
        {
          paddingTop: insets.top + 14,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + bottomPadding,
        },
        contentContainerStyle,
      ]}
      {...props}
    >
      {children}
    </ScrollView>
  );
}

export function GlassCard({
  children,
  style,
  contentStyle,
  padding = 20,
  tint,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  padding?: number;
  tint?: readonly [string, string, ...string[]];
  interactive?: boolean;
  onPress?: () => void;
}) {
  const inner = (
    <>
      {tint ? <LinearGradient colors={tint} style={StyleSheet.absoluteFill} /> : null}
      <View style={[styles.cardContent, { padding }, contentStyle]}>{children}</View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={() => {
          tapFeedback();
          onPress();
        }}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed, style]}
      >
        {inner}
      </Pressable>
    );
  }

  return <View style={[styles.card, style]}>{inner}</View>;
}

export function PrimaryButton({
  title,
  onPress,
  icon,
  loading = false,
  disabled = false,
  style,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const blocked = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={({ pressed }) => [
        styles.primaryButton,
        compact && styles.primaryButtonCompact,
        blocked && styles.buttonDisabled,
        pressed && !blocked && styles.buttonPressed,
        style,
      ]}
    >
      <LinearGradient
        colors={gradients.primary}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.buttonSheen} />
      {loading ? (
        <ActivityIndicator color={colors.onPrimary} size="small" />
      ) : (
        <>
          {icon ? <Ionicons color={colors.onPrimary} name={icon} size={18} /> : null}
          <Text style={[styles.primaryButtonText, compact && styles.primaryButtonTextCompact]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function GhostButton({
  title,
  onPress,
  icon,
  tone = 'default',
  style,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  tone?: 'default' | 'danger' | 'success';
  style?: StyleProp<ViewStyle>;
}) {
  const color =
    tone === 'danger' ? colors.danger : tone === 'success' ? colors.success : colors.textSecondary;

  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={({ pressed }) => [styles.ghostButton, pressed && styles.cardPressed, style]}
    >
      {icon ? <Ionicons color={color} name={icon} size={16} /> : null}
      <Text style={[styles.ghostButtonText, { color }]}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  tone = 'default',
  size = 44,
}: {
  icon: IconName;
  onPress: () => void;
  tone?: 'default' | 'danger' | 'primary';
  size?: number;
}) {
  const color = tone === 'danger' ? colors.danger : tone === 'primary' ? colors.turquoise : colors.textSecondary;
  return (
    <Pressable
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'danger' && styles.iconButtonDanger,
        pressed && styles.cardPressed,
      ]}
    >
      <Ionicons color={color} name={icon} size={size * 0.44} />
    </Pressable>
  );
}

type PillTone = 'turquoise' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'violet';

const pillPalette: Record<PillTone, { bg: string; fg: string }> = {
  turquoise: { bg: 'rgba(139,216,206,0.12)', fg: colors.turquoise },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  info: { bg: colors.infoSoft, fg: colors.info },
  neutral: { bg: 'rgba(148, 179, 193, 0.11)', fg: colors.textSecondary },
  violet: { bg: colors.violetSoft, fg: colors.violet },
};

export function Pill({
  label,
  tone = 'neutral',
  icon,
  dot = false,
  style,
}: {
  label: string;
  tone?: PillTone;
  icon?: IconName;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = pillPalette[tone];
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }, style]}>
      {dot ? <View style={[styles.pillDot, { backgroundColor: palette.fg }]} /> : null}
      {icon ? <Ionicons color={palette.fg} name={icon} size={12} /> : null}
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
  onAction,
  style,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHeading, style]}>
      <View style={styles.sectionHeadingText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function MetricTile({
  label,
  value,
  unit,
  icon,
  tone = 'turquoise',
  footer,
  style,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon?: IconName;
  tone?: PillTone;
  footer?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = pillPalette[tone].fg;
  return (
    <GlassCard padding={16} style={[styles.metricTile, style]}>
      <View style={styles.metricTop}>
        <Text style={styles.metricLabel}>{label}</Text>
        {icon ? (
          <View style={[styles.metricIcon, { backgroundColor: pillPalette[tone].bg }]}>
            <Ionicons color={palette} name={icon} size={14} />
          </View>
        ) : null}
      </View>
      <View style={styles.metricValueRow}>
        <Text style={styles.metricValue}>{value}</Text>
        {unit ? <Text style={styles.metricUnit}>{unit}</Text> : null}
      </View>
      {footer ? <Text style={styles.metricFooter}>{footer}</Text> : null}
    </GlassCard>
  );
}

export function InfoRow({
  icon,
  label,
  value,
  tone = 'turquoise',
  onPress,
  last = false,
}: {
  icon: IconName;
  label: string;
  value?: string;
  tone?: PillTone;
  onPress?: () => void;
  last?: boolean;
}) {
  const content = (
    <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
      <View style={[styles.infoIcon, { backgroundColor: pillPalette[tone].bg }]}>
        <Ionicons color={pillPalette[tone].fg} name={icon} size={15} />
      </View>
      <Text style={styles.infoLabel}>{label}</Text>
      {value ? <Text style={styles.infoValue}>{value}</Text> : null}
      {onPress ? <Ionicons color={colors.textFaint} name="chevron-forward" size={15} /> : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.cardPressed}>
      {content}
    </Pressable>
  );
}

export function ProgressBar({
  value,
  tone = 'turquoise',
  height = 7,
  style,
}: {
  value: number;
  tone?: PillTone;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const palette = pillPalette[tone];
  return (
    <View style={[styles.progressTrack, { height }, style]}>
      <View style={[styles.progressFill, { width: `${clamped}%`, backgroundColor: palette.fg, height }]} />
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

export function Avatar({
  name,
  size = 44,
  tone = 'turquoise',
}: {
  name: string;
  size?: number;
  tone?: PillTone;
}) {
  const palette = pillPalette[tone];
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
          borderColor: `${palette.fg}44`,
        },
      ]}
    >
      <Text style={[styles.avatarText, { color: palette.fg, fontSize: size * 0.34 }]}>{initials(name)}</Text>
    </View>
  );
}

export function AppLogo({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.logoRow}>
      <View style={[styles.logoMark, compact && styles.logoMarkCompact]}>
        <LinearGradient
          colors={gradients.primary}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Ionicons color={colors.onPrimary} name="navigate" size={compact ? 18 : 24} />
      </View>
      <View>
        <Text style={[styles.logoText, compact && styles.logoTextCompact]}>SEFERÎ</Text>
        {!compact ? <Text style={styles.logoTagline}>AKILLI FİLO OPERASYONU</Text> : null}
      </View>
    </View>
  );
}

export function TextField({
  label,
  icon,
  hint,
  error,
  secureTextEntry,
  inputStyle,
  style,
  ...props
}: TextInputProps & {
  label?: string;
  icon?: IconName;
  hint?: string;
  error?: string;
  inputStyle?: StyleProp<import('react-native').TextStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const secure = Boolean(secureTextEntry);

  return (
    <View style={[styles.fieldWrap, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          focused && styles.fieldFocused,
          error ? styles.fieldError : null,
          props.multiline && styles.fieldMultiline,
        ]}
      >
        {icon ? <Ionicons color={focused ? colors.turquoise : colors.textFaint} name={icon} size={18} /> : null}
        <TextInput
          {...props}
          accessibilityLabel={props.accessibilityLabel ?? label}
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.turquoise}
          cursorColor={colors.turquoise}
          style={[styles.input, inputStyle]}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          secureTextEntry={secure && !visible}
        />
        {secure ? (
          <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Şifreyi gizle' : 'Şifreyi göster'} onPress={() => setVisible((current) => !current)} hitSlop={10}>
            <Ionicons color={colors.textMuted} name={visible ? 'eye-off-outline' : 'eye-outline'} size={18} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.fieldErrorText}>{error}</Text> : hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function ToggleRow({
  icon,
  title,
  description,
  value,
  onValueChange,
  tone = 'turquoise',
  disabled = false,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  tone?: PillTone;
  disabled?: boolean;
}) {
  const palette = pillPalette[tone];
  return (
    <View style={styles.toggleRow}>
      {icon ? (
        <View style={[styles.infoIcon, { backgroundColor: palette.bg }]}>
          <Ionicons color={palette.fg} name={icon} size={16} />
        </View>
      ) : null}
      <View style={styles.toggleText}>
        <Text style={styles.toggleTitle}>{title}</Text>
        {description ? <Text style={styles.toggleDescription}>{description}</Text> : null}
      </View>
      <Switch
        disabled={disabled}
        value={value}
        onValueChange={(next) => {
          tapFeedback();
          onValueChange(next);
        }}
        trackColor={{ false: 'rgba(115, 151, 165, 0.24)', true: 'rgba(70,155,142,0.85)' }}
        thumbColor={value ? colors.turquoise : colors.textMuted}
        ios_backgroundColor="rgba(115, 151, 165, 0.24)"
      />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  onAction,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <GlassCard padding={28} style={styles.emptyCard}>
      <View style={styles.emptyIcon}>
        <Ionicons color={colors.turquoise} name={icon} size={26} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
      {action && onAction ? (
        <GhostButton title={action} onPress={onAction} style={styles.emptyAction} />
      ) : null}
    </GlassCard>
  );
}

export function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View style={styles.countBadge}>
      <Text style={styles.countBadgeText}>{count > 9 ? '9+' : count}</Text>
    </View>
  );
}

export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  right,
  style,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.header, style]}>
      <View style={styles.headerText}>
        {eyebrow ? <Text style={styles.headerEyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  ambientWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 220,
    backgroundColor: 'transparent',
  },
  glowTop: {
    position: 'absolute',
    top: -170,
    right: -120,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: 'rgba(42, 220, 231, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(90, 238, 247, 0.08)',
  },
  glowBottom: {
    position: 'absolute',
    bottom: -180,
    left: -150,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: 'rgba(15, 140, 171, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.07)',
  },
  gridLineOne: {
    position: 'absolute',
    top: '26%',
    left: -60,
    right: -60,
    height: 1,
    backgroundColor: 'rgba(139, 231, 245, 0.035)',
    transform: [{ rotate: '-9deg' }],
  },
  gridLineTwo: {
    position: 'absolute',
    top: '64%',
    left: -60,
    right: -60,
    height: 1,
    backgroundColor: 'rgba(139, 231, 245, 0.03)',
    transform: [{ rotate: '8deg' }],
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    shadowColor: '#17181A',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.995 }],
  },
  cardHighlight: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: colors.border,
  },
  cardContent: {
    position: 'relative',
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: 14,
    ...shadow,
  },
  primaryButtonCompact: {
    minHeight: 42,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  primaryButtonTextCompact: {
    fontSize: 12,
  },
  buttonSheen: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  buttonDisabled: {
    opacity: 0.46,
  },
  buttonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  ghostButton: {
    minHeight: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    alignSelf: 'flex-start',
  },
  ghostButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  iconButton: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonDanger: {
    backgroundColor: colors.dangerSoft,
    borderColor: 'rgba(255, 118, 149, 0.2)',
  },
  pill: {
    minHeight: 24,
    borderRadius: radius.full,
    paddingHorizontal: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
  },
  pillDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  sectionHeadingText: {
    flex: 1,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 3,
    lineHeight: 19,
  },
  sectionAction: {
    color: colors.turquoise,
    fontSize: 11,
    fontWeight: '800',
  },
  metricTile: {
    flex: 1,
    minHeight: 104,
  },
  metricTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    flex: 1,
  },
  metricIcon: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 9,
  },
  metricValue: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  metricUnit: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  metricFooter: {
    color: colors.textFaint,
    fontSize: 9,
    fontWeight: '600',
    marginTop: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
  },
  infoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(147, 212, 226, 0.08)',
  },
  infoIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  infoValue: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    maxWidth: '48%',
    textAlign: 'right',
  },
  progressTrack: {
    backgroundColor: 'rgba(151, 198, 211, 0.12)',
    borderRadius: radius.full,
    overflow: 'hidden',
    width: '100%',
  },
  progressFill: {
    borderRadius: radius.full,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(148, 207, 221, 0.09)',
    marginVertical: 12,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  avatarText: {
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoMark: {
    width: 50,
    height: 50,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...shadow,
  },
  logoMarkCompact: {
    width: 36,
    height: 36,
    borderRadius: 12,
  },
  logoText: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 4,
  },
  logoTextCompact: {
    fontSize: 16,
    letterSpacing: 3,
  },
  logoTagline: {
    color: colors.turquoise,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 1.7,
    marginTop: 2,
  },
  fieldWrap: {
    gap: 7,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginLeft: 2,
  },
  field: {
    minHeight: 52,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fieldFocused: {
    borderColor: colors.turquoise,
    backgroundColor: colors.surfaceLight,
  },
  fieldError: {
    borderColor: 'rgba(255, 118, 149, 0.45)',
  },
  fieldMultiline: {
    alignItems: 'flex-start',
    paddingVertical: 14,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 0,
    fontFamily: fonts.regular,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : null),
  },
  fieldHint: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginLeft: 2,
  },
  fieldErrorText: {
    color: colors.danger,
    fontSize: 10,
    lineHeight: 15,
    marginLeft: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 8,
  },
  toggleText: {
    flex: 1,
  },
  toggleTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  toggleDescription: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 2,
  },
  emptyCard: {
    alignItems: 'center',
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 21,
    backgroundColor: 'rgba(139,216,206,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyDescription: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
  },
  emptyAction: {
    marginTop: 16,
  },
  countBadge: {
    position: 'absolute',
    top: -5,
    right: -9,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.dangerStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    color: colors.onPrimary,
    fontSize: 8,
    fontWeight: '900',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  headerText: {
    flex: 1,
  },
  headerEyebrow: {
    color: colors.turquoise,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  headerTitle: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.7,
    marginTop: 3,
  },
  headerSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
});
