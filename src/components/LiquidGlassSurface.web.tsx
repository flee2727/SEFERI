import { StyleSheet, View, type ViewProps } from 'react-native';

type Props = ViewProps & {
  radius?: number;
  tintColor?: string;
  interactive?: boolean;
};

export function LiquidGlassSurface({ radius = 24, style, ...props }: Props) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: radius }, style]}
      {...props}
    />
  );
}
