import {
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

export default function TripHistory() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.brand}>SEFERÎ</Text>

        <Text style={styles.title}>Sefer Geçmişi</Text>

        <View style={styles.card}>
          <Text style={styles.icon}>📋</Text>

          <Text style={styles.cardTitle}>
            Henüz sefer yok
          </Text>

          <Text style={styles.cardText}>
            Tamamladığın seferler burada görünecek.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#020617",
  },

  content: {
    padding: 20,
  },

  brand: {
    color: "#22d3ee",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 3,
    marginTop: 10,
  },

  title: {
    color: "#ffffff",
    fontSize: 30,
    fontWeight: "900",
    marginTop: 6,
    marginBottom: 24,
  },

  card: {
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#1e293b",
    borderRadius: 22,
    padding: 30,
    alignItems: "center",
  },

  icon: {
    fontSize: 42,
    marginBottom: 15,
  },

  cardTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "800",
  },

  cardText: {
    color: "#64748b",
    fontSize: 14,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 21,
  },
});