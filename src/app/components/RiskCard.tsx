import {
    StyleSheet,
    Text,
    View,
} from "react-native";

import GlassCard from "./GlassCard";

type Props = {
  score: number;
  eventCount: number;
};

export default function RiskCard({
  score,
  eventCount,
}: Props) {
  const level =
    score >= 85
      ? "DÜŞÜK RİSK"
      : score >= 70
      ? "ORTA RİSK"
      : score >= 50
      ? "YÜKSEK RİSK"
      : "KRİTİK RİSK";

  return (
    <GlassCard style={styles.card}>
      <View style={styles.header}>
        <View>
          <Text style={styles.label}>
            SEFERÎ SÜRÜŞ SKORU
          </Text>

          <Text style={styles.level}>
            {level}
          </Text>
        </View>

        <Text style={styles.score}>
          {score}
        </Text>
      </View>

      <View style={styles.progressBackground}>
        <View
          style={[
            styles.progress,
            {
              width: `${score}%`,
            },
          ]}
        />
      </View>

      <Text style={styles.events}>
        Bu seferde {eventCount} risk olayı tespit edildi.
      </Text>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    marginBottom: 14,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  label: {
    color: "#67e8f9",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
  },

  level: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 5,
  },

  score: {
    color: "#ffffff",
    fontSize: 40,
    fontWeight: "900",
  },

  progressBackground: {
    height: 7,
    borderRadius: 4,
    backgroundColor: "#1e293b",
    overflow: "hidden",
    marginTop: 15,
  },

  progress: {
    height: "100%",
    backgroundColor: "#22d3ee",
    borderRadius: 4,
  },

  events: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 12,
  },
});