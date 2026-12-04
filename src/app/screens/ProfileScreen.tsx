import {
    SafeAreaView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

type Props = {
  userName?: string;
  email?: string;
  onLogout?: () => void;
};

export default function ProfileScreen({
  userName = "Kullanıcı",
  email = "",
  onLogout,
}: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.brand}>SEFERÎ</Text>

        <Text style={styles.title}>Profil</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {userName.charAt(0).toUpperCase()}
            </Text>
          </View>

          <Text style={styles.name}>
            {userName}
          </Text>

          {email ? (
            <Text style={styles.email}>
              {email}
            </Text>
          ) : null}
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>
            Hesap Bilgileri
          </Text>

          <View style={styles.row}>
            <Text style={styles.label}>
              Kullanıcı adı
            </Text>

            <Text style={styles.value}>
              {userName}
            </Text>
          </View>

          <View style={styles.line} />

          <View style={styles.row}>
            <Text style={styles.label}>
              E-posta
            </Text>

            <Text
              style={styles.value}
              numberOfLines={1}
            >
              {email || "Belirtilmemiş"}
            </Text>
          </View>
        </View>

        {onLogout ? (
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={onLogout}
          >
            <Text style={styles.logoutText}>
              ÇIKIŞ YAP
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#020617",
  },

  content: {
    flex: 1,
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
    fontSize: 32,
    fontWeight: "900",
    marginTop: 6,
    marginBottom: 24,
  },

  profileCard: {
    backgroundColor: "#0f172a",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#1e293b",
    padding: 24,
    alignItems: "center",
  },

  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "#164e63",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  avatarText: {
    color: "#67e8f9",
    fontSize: 32,
    fontWeight: "900",
  },

  name: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "800",
  },

  email: {
    color: "#94a3b8",
    fontSize: 14,
    marginTop: 6,
  },

  infoCard: {
    backgroundColor: "#0f172a",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#1e293b",
    padding: 20,
    marginTop: 16,
  },

  infoTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 18,
  },

  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
  },

  label: {
    color: "#64748b",
    fontSize: 13,
  },

  value: {
    color: "#e2e8f0",
    fontSize: 14,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },

  line: {
    height: 1,
    backgroundColor: "#1e293b",
    marginVertical: 16,
  },

  logoutButton: {
    marginTop: 24,
    backgroundColor: "#172033",
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 18,
    paddingVertical: 17,
    alignItems: "center",
  },

  logoutText: {
    color: "#f87171",
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 1,
  },
});