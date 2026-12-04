import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppLogo,
  GlassCard,
  IconName,
  Pill,
  PrimaryButton,
  ScreenBackground,
  TextField,
} from '../components/ui';
import { colors, radius } from '../design/theme';
import { useAuth } from '../providers/AuthProvider';
import type { Role } from '../types';

type Mode = 'login' | 'register';

const roleOptions: {
  role: Role;
  title: string;
  subtitle: string;
  icon: IconName;
}[] = [
  {
    role: 'driver',
    title: 'Sürücü',
    subtitle: 'Sefer başlat, araç durumunu kaydet',
    icon: 'navigate-outline',
  },
  {
    role: 'manager',
    title: 'Şirket Yetkilisi',
    subtitle: 'Filo, sürücü ve maliyetleri yönet',
    icon: 'business-outline',
  },
];

export function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { login, loginDemo, register, resetPassword } = useAuth();

  const [mode, setMode] = useState<Mode>('login');
  const [role, setRole] = useState<Role>('driver');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyCode, setCompanyCode] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  function switchMode(next: Mode) {
    setError(null);
    setMode(next);
  }

  async function handleLogin() {
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordReset() {
    setError(null);
    setBusy(true);
    try {
      await resetPassword(email);
      Alert.alert(
        'E-postanızı kontrol edin',
        'Bu e-posta bir hesaba kayıtlıysa şifre sıfırlama bağlantısı gönderildi.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Şifre sıfırlama e-postası gönderilemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister() {
    setError(null);
    setBusy(true);
    try {
      await register({
        name,
        email,
        password,
        role,
        companyCode: role === 'driver' ? companyCode : undefined,
        companyName: role === 'manager' ? companyName : undefined,
      });
      Alert.alert(
        'E-posta doğrulaması gönderildi',
        'Bağlantıyı e-postanızdan açın. Şirket rolünüz yönetici onaylayana kadar etkinleşmez.',
      );
      setMode('login');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo(nextRole: Role) {
    setError(null);
    setDemoBusy(nextRole);
    try {
      await loginDemo(nextRole);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo oturumu açılamadı.');
    } finally {
      setDemoBusy(null);
    }
  }

  const isLogin = mode === 'login';

  return (
    <ScreenBackground>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + 26, paddingBottom: insets.bottom + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <AppLogo />
            <View style={styles.statusPill}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>GÜVENLİ</Text>
            </View>
          </View>

          <View style={styles.hero}>
            <Text style={styles.heroKicker}>FİLO OPERASYON PLATFORMU</Text>
            <Text style={styles.heroTitle}>
              Sınırları değil,{'\n'}
              <Text style={styles.heroTitleAccent}>seferleri yönet.</Text>
            </Text>
            <Text style={styles.heroSubtitle}>
              Sürüş güvenliği, sefer kayıtları ve filo araçları tek bir akıllı merkezde.
            </Text>
            <View style={styles.heroFeatures}>
              <Pill icon="shield-checkmark-outline" label="E-posta doğrulama" tone="turquoise" />
              <Pill icon="location-outline" label="Canlı GPS" tone="info" />
              <Pill icon="snow-outline" label="Soğuk zincir" tone="violet" />
            </View>
          </View>

          <GlassCard padding={20} style={styles.authCard}>
            <View style={styles.modeSwitch}>
              <Pressable
                onPress={() => switchMode('login')}
                style={[styles.modeButton, isLogin && styles.modeButtonActive]}
              >
                <Text style={[styles.modeText, isLogin && styles.modeTextActive]}>Giriş yap</Text>
              </Pressable>
              <Pressable
                onPress={() => switchMode('register')}
                style={[styles.modeButton, !isLogin && styles.modeButtonActive]}
              >
                <Text style={[styles.modeText, !isLogin && styles.modeTextActive]}>Hesap oluştur</Text>
              </Pressable>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons color={colors.danger} name="alert-circle-outline" size={16} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {!isLogin ? (
              <View style={styles.roleSection}>
                <Text style={styles.fieldLabel}>HESAP TÜRÜ</Text>
                <View style={styles.roleRow}>
                  {roleOptions.map((option) => {
                    const active = role === option.role;
                    return (
                      <Pressable
                        key={option.role}
                        onPress={() => {
                          setRole(option.role);
                          setError(null);
                        }}
                        style={[styles.roleCard, active && styles.roleCardActive]}
                      >
                        <View style={[styles.roleIcon, active && styles.roleIconActive]}>
                          <Ionicons
                            color={active ? colors.turquoise : colors.textMuted}
                            name={option.icon}
                            size={18}
                          />
                        </View>
                        <Text style={[styles.roleTitle, active && styles.roleTitleActive]}>
                          {option.title}
                        </Text>
                        <Text style={styles.roleSubtitle}>{option.subtitle}</Text>
                        {active ? (
                          <View style={styles.roleCheck}>
                            <Ionicons color={colors.backgroundDeep} name="checkmark" size={10} />
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={styles.form}>
              {!isLogin ? (
                <TextField
                  autoCapitalize="words"
                  autoComplete="name"
                  icon="person-outline"
                  label="Ad soyad"
                  onChangeText={setName}
                  placeholder="Örn. Emre Yılmaz"
                  returnKeyType="next"
                  value={name}
                />
              ) : null}
              <TextField
                autoCapitalize="none"
                autoComplete="email"
                icon="mail-outline"
                keyboardType="email-address"
                label="E-posta"
                onChangeText={setEmail}
                placeholder="ad@firma.com"
                returnKeyType="next"
                value={email}
              />
              <TextField
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                icon="lock-closed-outline"
                label="Şifre"
                onChangeText={setPassword}
                placeholder={isLogin ? '••••••' : 'En az 6 karakter'}
                returnKeyType="done"
                secureTextEntry
                value={password}
                onSubmitEditing={isLogin ? handleLogin : handleRegister}
              />

              {isLogin ? (
                <Pressable disabled={busy} onPress={handlePasswordReset} hitSlop={8}>
                  <Text style={styles.resendAction}>Şifremi sıfırla</Text>
                </Pressable>
              ) : null}

              {!isLogin && role === 'driver' ? (
                <TextField
                  autoCapitalize="characters"
                  icon="key-outline"
                  label="Şirket kodu"
                  onChangeText={(value) => setCompanyCode(value.toLocaleUpperCase('tr-TR'))}
                  placeholder="SEFERI26"
                  hint="Filo yetkiliniz tarafından paylaşılan erişim kodu."
                  value={companyCode}
                />
              ) : null}

              {!isLogin && role === 'manager' ? (
                <TextField
                  icon="business-outline"
                  label="Şirket adı"
                  onChangeText={setCompanyName}
                  placeholder="Örn. Seferî Lojistik"
                  hint="Şirket kaydı ve yönetici yetkisi e-posta doğrulamasından sonra oluşturulur."
                  value={companyName}
                />
              ) : null}

              <PrimaryButton
                icon={isLogin ? 'log-in-outline' : 'arrow-forward'}
                loading={busy}
                onPress={isLogin ? handleLogin : handleRegister}
                style={styles.submitButton}
                title={isLogin ? 'GİRİŞ YAP' : 'HESAP OLUŞTUR'}
              />
            </View>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>DEMO İLE KEŞFET</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.demoRow}>
              <DemoButton
                icon="car-sport-outline"
                loading={demoBusy === 'driver'}
                onPress={() => handleDemo('driver')}
                title="Sürücü demo"
                subtitle="Emre Yılmaz"
              />
              <DemoButton
                icon="analytics-outline"
                loading={demoBusy === 'manager'}
                onPress={() => handleDemo('manager')}
                title="Filo demo"
                subtitle="Deniz Kaya"
                tone="violet"
              />
            </View>

            <View style={styles.securityNote}>
              <Ionicons color={colors.textFaint} name="shield-checkmark-outline" size={12} />
              <Text style={styles.securityText}>
                Hesaplar Firebase Authentication ile açılır. Şirket ve rol yetkisi yönetici onayı gerektirir.
              </Text>
            </View>
          </GlassCard>

          <Text style={styles.footer}>
            SEFERÎ • AKILLI FİLO OPERASYONU • v1.0
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

function DemoButton({
  icon,
  title,
  subtitle,
  onPress,
  loading,
  tone = 'turquoise',
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress: () => void;
  loading: boolean;
  tone?: 'turquoise' | 'violet';
}) {
  const accent = tone === 'violet' ? colors.violet : colors.turquoise;
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [styles.demoButton, pressed && { opacity: 0.8 }]}
    >
      <View
        style={[
          styles.demoIcon,
          {
            backgroundColor:
              tone === 'violet' ? colors.violetSoft : 'rgba(53,224,232,0.12)',
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={accent} size="small" />
        ) : (
          <Ionicons color={accent} name={icon} size={18} />
        )}
      </View>
      <View style={styles.demoText}>
        <Text style={styles.demoTitle}>{title}</Text>
        <Text style={styles.demoSubtitle}>{subtitle}</Text>
      </View>
      <Ionicons color={accent} name="arrow-forward" size={13} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(91, 231, 196, 0.22)',
    backgroundColor: 'rgba(91, 231, 196, 0.07)',
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  statusText: {
    color: colors.success,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  hero: {
    marginTop: 34,
    marginBottom: 24,
  },
  heroKicker: {
    color: colors.turquoise,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 2.5,
    marginBottom: 10,
  },
  heroTitle: {
    color: colors.text,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '900',
    letterSpacing: -1.2,
  },
  heroTitleAccent: {
    color: colors.turquoise,
  },
  heroSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 12,
    maxWidth: 330,
  },
  heroFeatures: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 14,
  },
  authCard: {
    marginTop: 2,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: 'rgba(3, 19, 27, 0.58)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(122, 204, 219, 0.08)',
    padding: 4,
    marginBottom: 18,
  },
  modeButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeButtonActive: {
    backgroundColor: 'rgba(53, 224, 232, 0.13)',
    borderWidth: 1,
    borderColor: 'rgba(53, 224, 232, 0.19)',
  },
  modeText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  modeTextActive: {
    color: colors.text,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(255, 118, 149, 0.18)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorText: {
    color: '#FFB3C4',
    fontSize: 11,
    lineHeight: 16,
    flex: 1,
  },
  roleSection: {
    marginBottom: 16,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 8,
    marginLeft: 2,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 9,
  },
  roleCard: {
    flex: 1,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(6, 29, 41, 0.58)',
    padding: 12,
    minHeight: 118,
  },
  roleCardActive: {
    borderColor: 'rgba(53, 224, 232, 0.38)',
    backgroundColor: 'rgba(16, 60, 74, 0.55)',
  },
  roleIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(145, 192, 205, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  roleIconActive: {
    backgroundColor: 'rgba(53, 224, 232, 0.12)',
  },
  roleTitle: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '800',
  },
  roleTitleActive: {
    color: colors.text,
  },
  roleSubtitle: {
    color: colors.textFaint,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 3,
  },
  roleCheck: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.turquoise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    gap: 13,
  },
  submitButton: {
    marginTop: 5,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(148, 207, 221, 0.11)',
  },
  dividerText: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  demoRow: {
    gap: 8,
  },
  demoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(144, 207, 220, 0.1)',
    backgroundColor: 'rgba(6, 28, 39, 0.48)',
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  demoIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoText: {
    flex: 1,
  },
  demoTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  demoSubtitle: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 1,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 16,
  },
  securityText: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  resendAction: {
    color: colors.turquoise,
    fontSize: 10,
    fontWeight: '800',
  },
  footer: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: 28,
  },
});