import { StyleSheet, Text, View } from 'react-native';

export default function IndexScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>SEFERÎ</Text>
      <Text style={styles.subtitle}>Android başlangıç tanılama testi</Text>
      <Text style={styles.status}>Uygulama başarıyla açıldı.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#07111F',
    padding: 24,
  },
  title: {
    color: '#35E0E8',
    fontSize: 34,
    fontWeight: '800',
  },
  subtitle: {
    color: '#FFFFFF',
    fontSize: 16,
    marginTop: 12,
  },
  status: {
    color: '#94B3C1',
    fontSize: 13,
    marginTop: 8,
  },
});
