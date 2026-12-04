import {
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

export default function TripsScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.smallTitle}>SEFERÎ</Text>

        <Text style={styles.title}>Seferler</Text>

        <View style={styles.emptyCard}>
          <Text style={styles.icon}>📋</Text>

          <Text style={styles.cardTitle}>
            Henüz sefer yok
          </Text>

          <Text style={styles.cardText}>
            Başlattığın seferler burada görünecek.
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

  smallTitle: {
    color: "#22d3ee",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 3,
  },

  title: {
    color: "#ffffff",
    fontSize: 30,
    fontWeight: "900",
    marginTop: 5,
    marginBottom: 25,
  },

  emptyCard: {
    backgroundColor: "#0b1220",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#1e293b",
    padding: 30,
    alignItems: "center",
  },

  icon: {
    fontSize: 42,
    marginBottom: 15,
  },

  cardTitle: {
    color: "#ffffff",
    fontSize: 19,
    fontWeight: "800",
  },

  cardText: {
    color: "#64748b",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
});