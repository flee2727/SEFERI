import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';

type Props = ViewProps & {
  radius?: number;
  tintColor?: string;
  interactive?: boolean;
};

let liquidGlassReady = false;
try {
  liquidGlassReady = Platform.OS === 'ios' && isLiquidGlassAvailable();
} catch {
  liquidGlassReady = false;
}

export function LiquidGlassSurface({ radius = 24, tintColor, interactive = false, style, ...props }: Props) {
  if (!liquidGlassReady) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius }, style]} {...props} />;
  }

  return (
    <GlassView
      pointerEvents="none"
      glassEffectStyle={interactive ? 'regular' : 'clear'}
      tintColor={tintColor ?? 'rgba(53, 224, 232, 0.14)'}
      isInteractive={interactive}
      style={[StyleSheet.absoluteFill, { borderRadius: radius }, style]}
      {...props}
    />
  );
}
