import {
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

type Props = {
  userName: string;
  onStartTrip: () => void;
  onProfile: () => void;
  onEmergency: () => void;
};

export default function DriverHome({
  userName,
  onStartTrip,
  onProfile,
  onEmergency,
}: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.smallTitle}>SEFERÎ</Text>
            <Text style={styles.title}>Ana Sayfa</Text>
          </View>

          <TouchableOpacity
            style={styles.profileButton}
            onPress={onProfile}
          >
            <Text style={styles.profileIcon}>👤</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.welcomeCard}>
          <Text style={styles.welcome}>Hoş geldin 👋</Text>
          <Text style={styles.name}>{userName || "Sürücü"}</Text>
        </View>

        <View style={styles.vehicleCard}>
          <Text style={styles.cardLabel}>ATANAN ARAÇ</Text>

          <Text style={styles.vehicle}>
            🚗 Araç bekleniyor
          </Text>

          <Text style={styles.vehicleInfo}>
            Şirket tarafından araç atandığında burada
            görünecek.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.startButton}
          onPress={onStartTrip}
        >
          <Text style={styles.startIcon}>▶</Text>

          <View>
            <Text style={styles.startTitle}>
              SEFERİ BAŞLAT
            </Text>

            <Text style={styles.startSubtitle}>
              Sefer öncesi araç fotoğrafı çekilecek
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.emergencyButton}
          onPress={onEmergency}
        >
          <Text style={styles.emergencyIcon}>🆘</Text>

          <View>
            <Text style={styles.emergencyTitle}>
              ACİL DURUM
            </Text>

            <Text style={styles.emergencySubtitle}>
              Yardım gerektiğinde kullan
            </Text>
          </View>
        </TouchableOpacity>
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
    paddingBottom: 40,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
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
    marginTop: 4,
  },

  profileButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#164e63",
    justifyContent: "center",
    alignItems: "center",
  },

  profileIcon: {
    fontSize: 22,
  },

  welcomeCard: {
    backgroundColor: "#0b1220",
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: "#164e63",
    marginBottom: 14,
  },

  welcome: {
    color: "#94a3b8",
    fontSize: 14,
  },

  name: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 5,
  },

  vehicleCard: {
    backgroundColor: "#0b1220",
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: "#1e293b",
    marginBottom: 14,
  },

  cardLabel: {
    color: "#64748b",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.5,
  },

  vehicle: {
    color: "#ffffff",
    fontSize: 21,
    fontWeight: "800",
    marginTop: 10,
  },

  vehicleInfo: {
    color: "#64748b",
    fontSize: 13,
    marginTop: 7,
    lineHeight: 19,
  },

  startButton: {
    backgroundColor: "#083344",
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: "#22d3ee",
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },

  startIcon: {
    color: "#22d3ee",
    fontSize: 27,
    marginRight: 16,
  },

  startTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
  },

  startSubtitle: {
    color: "#67e8f9",
    fontSize: 12,
    marginTop: 4,
  },

  emergencyButton: {
    backgroundColor: "#30101a",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#7f1d1d",
    flexDirection: "row",
    alignItems: "center",
  },

  emergencyIcon: {
    fontSize: 27,
    marginRight: 15,
  },

  emergencyTitle: {
    color: "#fecaca",
    fontWeight: "900",
    fontSize: 16,
  },

  emergencySubtitle: {
    color: "#fca5a5",
    fontSize: 12,
    marginTop: 4,
  },
});