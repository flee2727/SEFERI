import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { GlassCard, PageScroll, ScreenBackground, ScreenHeader } from '../components/ui';
import { colors, radius } from '../design/theme';
import { useAuth } from '../providers/AuthProvider';
import { useFleet } from '../providers/FleetProvider';
import { answerFleetQuestion, type AssistantReply } from '../services/fleetAssistant';
import { JuryExecutiveAssistant } from '../services/juryInnovationSuite';

const suggestions = [
  { label: 'Aylık kilometrem', question: 'Bu ay kaç km yaptım?', icon: 'speedometer-outline' as const },
  { label: 'Yakıt maliyeti', question: 'Yakıt maliyetim ne kadar?', icon: 'water-outline' as const },
  { label: 'Bakım takvimi', question: 'Bakım tarihlerini göster', icon: 'construct-outline' as const },
  { label: 'Sıradaki sefer', question: 'Sıradaki seferim ne?', icon: 'navigate-outline' as const },
  { label: 'Geciken bakım', question: 'Gecikmiş bakım ve belgeler neler?', icon: 'warning-outline' as const },
  { label: 'Teslimat sorunları', question: 'Hasarlı veya eksik teslimatları göster', icon: 'cube-outline' as const },
];

export function AssistantScreen() {
  const { user } = useAuth();
  const { trips, vehicles, assignments, liveDrivers } = useFleet();
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<AssistantReply | null>(null);
  const isManager = user?.role === 'manager';
  const context = useMemo(() => ({
    role: isManager ? 'manager' as const : 'driver' as const,
    userId: user?.id ?? '',
    userName: user?.name ?? 'Kullanıcı',
    trips,
    vehicles,
    assignments,
    liveDrivers,
  }), [isManager, user?.id, user?.name, trips, vehicles, assignments, liveDrivers]);

  function ask(value = question) {
    const clean = value.trim();
    if (!clean) return;
    setQuestion(clean);
    setReply(answerFleetQuestion(clean, context));
  }

  return (
    <ScreenBackground>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <PageScroll bottomPadding={156}>
          <ScreenHeader
            eyebrow="SEFERÎ  /  INTELLIGENCE"
            title="Sürüş Asistanı"
            subtitle={isManager ? 'Filo operasyonlarını tek bir yerden sorgula.' : 'Sefer ve araç kayıtlarını doğal dille keşfet.'}
          />

          <GlassCard padding={18}>
            <View style={styles.heroTopline}>
              <View style={styles.systemTag}>
                <View style={styles.systemDot} />
                <Text style={styles.systemTagText}>SİSTEM HAZIR</Text>
              </View>
              <Text style={styles.versionText}>SEFERÎ AI  /  LOCAL</Text>
            </View>

            <View style={styles.orbStage}>
              <View style={styles.orbOuter}>
                <View style={styles.orbMiddle}>
                  <View style={styles.orbCore}>
                    <Ionicons name="aperture" size={37} color={colors.ice} />
                  </View>
                </View>
              </View>
              <View style={[styles.orbSpark, styles.sparkOne]} />
              <View style={[styles.orbSpark, styles.sparkTwo]} />
              <View style={[styles.orbSpark, styles.sparkThree]} />
            </View>

            <View style={styles.heroTextBlock}>
              <Text style={styles.heroKicker}>AKILLI FİLO ARAYÜZÜ</Text>
              <Text style={styles.heroTitle}>Merhaba, {user?.name?.split(' ')[0] ?? 'Sürücü'}.</Text>
              <Text style={styles.heroSub}>Bugün hangi veriyi inceleyelim? Sefer, araç ve operasyon kayıtların üzerinden yanıt hazırlayabilirim.</Text>
            </View>

            <View style={styles.metricsRow}>
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{trips.length}</Text>
                <Text style={styles.metricLabel}>SEFER KAYDI</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{vehicles.length}</Text>
                <Text style={styles.metricLabel}>ARAÇ KAYDI</Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{assignments.length}</Text>
                <Text style={styles.metricLabel}>ATAMA</Text>
              </View>
            </View>
          </GlassCard>

          <View style={styles.sectionHeading}>
            <View>
              <Text style={styles.sectionLabel}>HIZLI ERİŞİM</Text>
              <Text style={styles.sectionTitle}>Neyi öğrenmek istersin?</Text>
            </View>
            <Ionicons name="flash-outline" size={19} color={colors.turquoise} />
          </View>
          <View style={styles.suggestionGrid}>
            {suggestions.map((item, index) => (
              <Pressable
                key={item.question}
                onPress={() => ask(item.question)}
                accessibilityRole="button"
                accessibilityLabel={item.question}
                style={({ pressed }) => [styles.suggestionCard, pressed && styles.pressed, index % 2 === 1 && styles.suggestionCardAlt]}
              >
                <View style={styles.suggestionIcon}><Ionicons name={item.icon} size={18} color={colors.turquoise} /></View>
                <Text style={styles.suggestionText}>{item.label}</Text>
                <Ionicons name="arrow-up-right" size={15} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>

          {isManager ? (
            <>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionLabel}>JÜRİ • YÖNETİCİ KOMUTLARI</Text>
                  <Text style={styles.sectionTitle}>Tek dokunuşla filo analizi</Text>
                </View>
                <Ionicons name="flash" size={18} color={colors.turquoise} />
              </View>
              <View style={styles.suggestionGrid}>
                {JuryExecutiveAssistant.getQuickPrompts().map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => ask(item.question)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.suggestionCard, pressed && styles.pressed]}
                  >
                    <View style={styles.suggestionIcon}>
                      <Ionicons name="sparkles-outline" size={18} color={colors.turquoise} />
                    </View>
                    <Text style={styles.suggestionText}>{item.label}</Text>
                    <Ionicons name="arrow-up-right" size={15} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {reply ? (
            <GlassCard padding={18}>
              <View style={styles.replyHeading}>
                <View style={styles.replyIcon}><Ionicons name="chatbubble-ellipses" size={17} color={colors.turquoise} /></View>
                <View style={styles.replyTitleWrap}>
                  <Text style={styles.replyEyebrow}>SEFERÎ YANITI</Text>
                  <Text style={styles.replyTitle}>{reply.title}</Text>
                </View>
              </View>
              <Text style={styles.replyMessage}>{reply.message}</Text>
              {reply.facts.map((fact, index) => (
                <View key={`${index}-${fact}`} style={styles.factRow}>
                  <View style={styles.factBullet} />
                  <Text style={styles.factText}>{fact}</Text>
                </View>
              ))}
              <Text style={styles.scope}>{reply.scope}</Text>
            </GlassCard>
          ) : (
            <GlassCard padding={18}>
              <View style={styles.emptyHeader}>
                <Ionicons name="chatbubbles-outline" size={19} color={colors.turquoise} />
                <Text style={styles.emptyTitle}>Sohbet başlat</Text>
              </View>
              <Text style={styles.emptyText}>Örneğin “Bakım tarihi yaklaşan araçlar hangileri?” diye sor. Yanıtlar mevcut SEFERÎ kayıtlarından oluşturulur.</Text>
            </GlassCard>
          )}

          <View style={styles.disclaimerRow}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.textMuted} />
            <Text style={styles.disclaimer}>Bilgi kapsamı: uygulamadaki mevcut kayıtlar. Bu sürüm harici bir üretken yapay zekâ servisine bağlı değildir.</Text>
          </View>
        </PageScroll>

        <View style={styles.composerWrap}>
          <View style={styles.composerHintRow}>
            <View style={styles.composerHintDot} />
            <Text style={styles.composerHint}>SEFERÎ'YE SOR</Text>
            <Text style={styles.characterHint}>{question.length}/400</Text>
          </View>
          <View style={styles.composer}>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder="Bir soru yaz..."
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              multiline
              maxLength={400}
              returnKeyType="send"
              onSubmitEditing={() => ask()}
              accessibilityLabel="Asistana soru yaz"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Soruyu gönder"
              onPress={() => ask()}
              disabled={!question.trim()}
              style={({ pressed }) => [styles.sendButton, !question.trim() && styles.sendDisabled, pressed && styles.sendPressed]}
            >
              <Ionicons name="arrow-up" size={20} color={colors.backgroundDeep} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  systemTag: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: colors.successSoft },
  systemDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success },
  systemTagText: { color: colors.success, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  versionText: { color: colors.textMuted, fontSize: 8, fontWeight: '800', letterSpacing: 1 },
  orbStage: { height: 150, alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 2 },
  orbOuter: { width: 126, height: 126, borderRadius: 63, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(53,224,232,0.22)', backgroundColor: 'rgba(53,224,232,0.035)' },
  orbMiddle: { width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(143,229,255,0.32)', backgroundColor: 'rgba(14,165,183,0.10)' },
  orbCore: { width: 72, height: 72, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(53,224,232,0.16)', borderWidth: 1, borderColor: colors.borderStrong },
  orbSpark: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: colors.ice },
  sparkOne: { top: 23, right: '31%' },
  sparkTwo: { bottom: 28, left: '29%', width: 4, height: 4 },
  sparkThree: { top: 62, left: '22%', width: 3, height: 3 },
  heroTextBlock: { alignItems: 'center', paddingHorizontal: 8, marginBottom: 18 },
  heroKicker: { color: colors.turquoise, fontSize: 8, fontWeight: '900', letterSpacing: 2, marginBottom: 7 },
  heroTitle: { color: colors.text, fontSize: 21, fontWeight: '900', letterSpacing: -0.5, textAlign: 'center' },
  heroSub: { color: colors.textSecondary, fontSize: 11, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  metricsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border },
  metric: { flex: 1, alignItems: 'center', gap: 4 },
  metricValue: { color: colors.ice, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
  metricLabel: { color: colors.textMuted, fontSize: 7, fontWeight: '800', letterSpacing: 0.8 },
  metricDivider: { width: 1, height: 27, backgroundColor: colors.border },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 11, paddingHorizontal: 2 },
  sectionLabel: { color: colors.textMuted, fontSize: 8, fontWeight: '900', letterSpacing: 1.5, marginBottom: 5 },
  sectionTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  suggestionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 18 },
  suggestionCard: { flexGrow: 1, flexBasis: '45%', minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 11, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(9,33,46,0.78)' },
  suggestionCardAlt: { backgroundColor: 'rgba(11,42,55,0.78)' },
  suggestionIcon: { width: 31, height: 31, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(53,224,232,0.10)' },
  suggestionText: { color: colors.textSecondary, fontSize: 10, fontWeight: '700', flex: 1 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.985 }] },
  replyHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 13 },
  replyIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.infoSoft },
  replyTitleWrap: { flex: 1, gap: 3 },
  replyEyebrow: { color: colors.turquoise, fontSize: 7, fontWeight: '900', letterSpacing: 1.3 },
  replyTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  replyMessage: { color: colors.textSecondary, fontSize: 12, lineHeight: 19, marginBottom: 10 },
  factRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingVertical: 8, borderTopWidth: 1, borderTopColor: 'rgba(153,236,255,0.07)' },
  factBullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.turquoise, marginTop: 6 },
  factText: { color: colors.text, fontSize: 11, lineHeight: 17, flex: 1 },
  scope: { color: colors.textMuted, fontSize: 9, lineHeight: 14, marginTop: 12 },
  emptyHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8 },
  emptyTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  emptyText: { color: colors.textSecondary, fontSize: 11, lineHeight: 18 },
  disclaimerRow: { flexDirection: 'row', gap: 7, alignItems: 'flex-start', marginTop: 14, paddingHorizontal: 3 },
  disclaimer: { color: colors.textMuted, fontSize: 9, lineHeight: 14, flex: 1 },
  composerWrap: { paddingHorizontal: 16, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 24 : 16, backgroundColor: 'rgba(2,10,16,0.97)', borderTopWidth: 1, borderTopColor: colors.border },
  composerHintRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 7, paddingHorizontal: 3 },
  composerHintDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.turquoise },
  composerHint: { color: colors.textMuted, fontSize: 8, fontWeight: '900', letterSpacing: 1.2, flex: 1 },
  characterHint: { color: colors.textFaint, fontSize: 8, fontVariant: ['tabular-nums'] },
  composer: { minHeight: 52, maxHeight: 112, flexDirection: 'row', alignItems: 'flex-end', gap: 9, padding: 7, paddingLeft: 15, borderRadius: 19, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surfaceStrong },
  input: { flex: 1, color: colors.text, fontSize: 12, lineHeight: 18, maxHeight: 90, paddingTop: 9, paddingBottom: 8 },
  sendButton: { width: 37, height: 37, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.turquoise },
  sendDisabled: { opacity: 0.32 },
  sendPressed: { opacity: 0.8, transform: [{ scale: 0.95 }] },
});
