import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { GlassCard, PageScroll, ScreenBackground, ScreenHeader, SectionHeading } from '../components/ui';
import { colors } from '../design/theme';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import { askSeferiAssistant } from '../services/aiAssistant';

export function RouteAssistantScreen() {
  const { user } = useAuth();
  const { vehicles, assignments } = useFleet();
  const vehicle = vehicles.find((item) => item.driverId === user?.id);
  const assignment = assignments.find((item) => item.driverId === user?.id && item.status === 'assigned');
  const [origin, setOrigin] = useState(assignment?.routeFrom ?? '');
  const [destination, setDestination] = useState(assignment?.routeTo ?? '');
  const [question, setQuestion] = useState('');
  const [assistantAnswer, setAssistantAnswer] = useState('');
  const [asking, setAsking] = useState(false);

  async function askAssistant() {
    if (asking || !question.trim()) return;
    setAsking(true);
    setAssistantAnswer('');
    try {
      setAssistantAnswer(await askSeferiAssistant(question));
      setQuestion('');
    } catch (error) {
      Alert.alert('Yapay zekâ asistanı', error instanceof Error ? error.message : 'Asistan kullanılamıyor.');
    } finally { setAsking(false); }
  }

  async function openNavigation() {
    const from = origin.trim();
    const to = destination.trim();
    if (from.length < 2 || to.length < 2) {
      Alert.alert('Güzergâh eksik', 'Başlangıç ve varış noktalarını girin.');
      return;
    }
    const url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=driving`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Harita açılamadı', 'Cihazınızda harita uygulaması veya tarayıcı bulunamadı.');
    }
  }

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader
          eyebrow="SÜRÜŞ ASİSTANI"
          subtitle="Güzergâhını planla ve cihazındaki harita uygulamasında navigasyonu başlat."
          title="Yol asistanı"
        />
        <GlassCard padding={16} style={styles.card}>
          <View style={styles.providerRow}>
            <Ionicons name="map-outline" size={19} color={colors.turquoise} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Harita sağlayıcısı</Text>
              <Text style={styles.cardSub}>Google Maps • dış navigasyon</Text>
            </View>
            <View style={styles.providerBadge}><Text style={styles.providerBadgeText}>BAĞLANTI HAZIR</Text></View>
          </View>
          <Text style={styles.fieldLabel}>BAŞLANGIÇ</Text>
          <TextInput value={origin} onChangeText={setOrigin} placeholder="Örn. Gaziantep" placeholderTextColor={colors.textFaint} style={styles.input} />
          <Text style={styles.fieldLabel}>VARIŞ</Text>
          <TextInput value={destination} onChangeText={setDestination} placeholder="Örn. Ankara" placeholderTextColor={colors.textFaint} style={styles.input} />
          <Pressable onPress={() => void openNavigation()} style={styles.action}>
            <Ionicons name="navigate" size={17} color={colors.backgroundDeep} />
            <Text style={styles.actionText}>Haritada güzergâhı aç</Text>
          </Pressable>
        </GlassCard>

        <SectionHeading title="SEFERÎ yapay zekâ" subtitle="Güvenli sunucu bağlantısıyla çalışacak." />
        <GlassCard padding={15} style={styles.card}>
          <Text style={styles.cardSub}>Sefer, araç ve bakım sorularını yalnızca hesabının erişebildiği verilerle yanıtlamak üzere tasarlandı. API anahtarı uygulamaya gömülmez.</Text>
          <TextInput value={question} onChangeText={setQuestion} multiline placeholder="Örn. Bir sonraki bakım tarihim ne zaman?" placeholderTextColor={colors.textFaint} style={[styles.input, { minHeight: 72, textAlignVertical: 'top', paddingTop: 11 }]} />
          <Pressable disabled={asking || !question.trim()} onPress={() => void askAssistant()} style={[styles.action, (asking || !question.trim()) && { opacity: 0.45 }]}>
            <Ionicons name="sparkles-outline" size={17} color={colors.backgroundDeep} />
            <Text style={styles.actionText}>{asking ? 'Yanıt hazırlanıyor…' : 'Asistana sor'}</Text>
          </Pressable>
          {assistantAnswer ? <Text style={styles.answerText}>{assistantAnswer}</Text> : null}
          <Text style={styles.cardSub}>Sunucu adresi yapılandırılmadıysa istek gönderilmez.</Text>
        </GlassCard>

        <SectionHeading title="Araç bilgisi" subtitle="SEFERÎ filo kaydından alınır." />
        <GlassCard padding={15} style={styles.card}>
          {vehicle ? (
            <>
              <Text style={styles.vehiclePlate}>{vehicle.plate}</Text>
              <Text style={styles.cardSub}>{vehicle.brand} {vehicle.model} • {vehicle.fuelConsumption.toFixed(1)} L/100 km</Text>
              <Text style={styles.cardSub}>Sayaç: {vehicle.odometerKm.toLocaleString('tr-TR')} km</Text>
            </>
          ) : <Text style={styles.cardSub}>Henüz bu sürücüye atanmış araç bulunmuyor.</Text>}
          {assignment ? <Text style={styles.assignmentText}>Atanmış sefer: {assignment.routeFrom} → {assignment.routeTo}</Text> : null}
        </GlassCard>

        <GlassCard padding={14} style={styles.notice}>
          <Ionicons name="information-circle-outline" color={colors.warning} size={18} />
          <Text style={styles.noticeText}>Trafik yoğunluğu, yol kapanışı ve tahmini varış süresi Google Maps tarafından sağlanır. SEFERÎ şu anda canlı trafik verisi üretmez. Navigasyonu hareket etmeden önce başlat; araç hareket halindeyken telefona dokunma.</Text>
        </GlassCard>
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14, gap: 10 },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 5 },
  cardTitle: { color: colors.text, fontSize: 12, fontWeight: '800' },
  cardSub: { color: colors.textMuted, fontSize: 9, lineHeight: 15, marginTop: 2 },
  providerBadge: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 5, backgroundColor: 'rgba(91,231,196,0.12)' },
  providerBadgeText: { color: colors.success, fontSize: 7, fontWeight: '900' },
  fieldLabel: { color: colors.textMuted, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  input: { minHeight: 44, borderRadius: 11, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.text, fontSize: 11, backgroundColor: 'rgba(1,10,16,0.4)' },
  action: { minHeight: 44, borderRadius: 12, backgroundColor: colors.turquoise, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  actionText: { color: colors.backgroundDeep, fontSize: 10, fontWeight: '900' },
  answerText: { color: colors.text, fontSize: 10, lineHeight: 17, padding: 10, borderRadius: 10, backgroundColor: colors.surfaceLight },
  vehiclePlate: { color: colors.text, fontSize: 15, fontWeight: '900' },
  assignmentText: { color: colors.turquoise, fontSize: 9, fontWeight: '700', marginTop: 6 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginBottom: 24 },
  noticeText: { flex: 1, color: colors.textSecondary, fontSize: 9, lineHeight: 15 },
});
