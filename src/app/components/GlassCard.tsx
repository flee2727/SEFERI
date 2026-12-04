import React from "react";
import {
    StyleSheet,
    View,
    ViewProps,
} from "react-native";

type Props = ViewProps & {
  children: React.ReactNode;
};

export default function GlassCard({
  children,
  style,
  ...props
}: Props) {
  return (
    <View
      {...props}
      style={[
        styles.card,
        style,
      ]}
    >
      <View style={styles.glow} />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor:
      "rgba(15, 23, 42, 0.78)",

    borderRadius: 24,

    borderWidth: 1,

    borderColor:
      "rgba(103, 232, 249, 0.18)",

    overflow: "hidden",

    shadowColor: "#22d3ee",

    shadowOpacity: 0.12,

    shadowRadius: 18,

    shadowOffset: {
      width: 0,
      height: 8,
    },

    elevation: 8,
  },

  glow: {
    position: "absolute",

    top: -50,

    right: -50,

    width: 130,

    height: 130,

    borderRadius: 65,

    backgroundColor:
      "rgba(34, 211, 238, 0.08)",
  },
});