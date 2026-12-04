import {
    StyleSheet,
    Text,
    View,
} from "react-native";

import GlassCard from "./GlassCard";

type Props = {
  speed: number;
  maxSpeed: number;
};

export default function SpeedCard({
  speed,
  maxSpeed,
}: Props) {
  return (
    <GlassCard style={styles.card}>
      <Text style={styles.label}>
        ANLIK HIZ
      </Text>

      <View style={styles.speedRow}>
        <Text style={styles.speed}>
          {speed.toFixed(0)}
        </Text>

        <Text style={styles.unit}>
          km/h
        </Text>
      </View>

      <Text style={styles.max}>
        Maksimum {maxSpeed.toFixed(0)} km/h
      </Text>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 22,
    marginBottom: 14,
  },

  label: {
    color: "#67e8f9",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
  },

  speedRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },

  speed: {
    color: "#ffffff",
    fontSize: 64,
    fontWeight: "900",
  },

  unit: {
    color: "#94a3b8",
    fontSize: 14,
    marginLeft: 8,
  },

  max: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 2,
  },
});