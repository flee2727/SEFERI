import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { EmptyState, GlassCard, PageScroll, Pill, ScreenBackground, ScreenHeader, SectionHeading } from '../components/ui';
import { colors } from '../design/theme';
import { formatDateShort } from '../lib/utils';
import { useAuth } from '../providers/AuthProvider';
import { getCompanyDocumentUrl, watchCompanyDocuments } from '../services/documents';
import type { CompanyDocument } from '../types';

export function DocumentsScreen() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<CompanyDocument[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.companyCode) return;
    return watchCompanyDocuments(user.companyCode, user.role, (items) => { setDocuments(items); setError(null); }, () => setError('Belgeler alınamadı. Şirket erişimini ve bağlantıyı kontrol edin.'));
  }, [user]);

  async function openDocument(item: CompanyDocument) {
    setOpeningId(item.id);
    try { await Linking.openURL(await getCompanyDocumentUrl(item.storagePath)); }
    catch { Alert.alert('Belge açılamadı', 'Dosya yetkisi veya bağlantı kontrol edilemedi.'); }
    finally { setOpeningId(null); }
  }

  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader eyebrow="ŞİRKET EVRAK MERKEZİ" title="Dijital evraklar" subtitle="Araç, sürücü, sefer ve teslimat belgeleri şirket erişim kurallarıyla saklanır." />
        <GlassCard padding={14} style={styles.infoCard}>
          <Ionicons name="shield-checkmark-outline" color={colors.turquoise} size={18} />
          <Text style={styles.infoText}>Dosyalar 10 MB ile sınırlıdır. PDF, JPEG, PNG ve WebP desteklenir. Sürücüler yalnızca kendileriyle paylaşılan ve yüklemesi tamamlanmış belgeleri görebilir.</Text>
        </GlassCard>
        <SectionHeading title="Şirket belgeleri" subtitle={documents.length + ' kayıt'} />
        {error ? <GlassCard padding={12}><Text style={styles.error}>{error}</Text></GlassCard> : null}
        {documents.length === 0 ? (
          <EmptyState icon="document-text-outline" title="Henüz belge yok" description="Yetkili şirket yöneticisi belge yüklediğinde kayıtlar burada görünür." />
        ) : documents.map((item) => (
          <Pressable key={item.id} disabled={openingId === item.id || item.status !== 'available'} onPress={() => void openDocument(item)}>
            <GlassCard padding={14} style={styles.documentCard}>
              <View style={styles.documentRow}>
                <View style={styles.fileIcon}><Ionicons name={item.contentType === 'application/pdf' ? 'document-text-outline' : 'image-outline'} size={19} color={colors.turquoise} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.documentTitle}>{item.title}</Text>
                  <Text style={styles.documentMeta}>{item.fileName} • {(item.sizeBytes / 1024 / 1024).toFixed(1)} MB</Text>
                  <Text style={styles.documentMeta}>{formatDateShort(item.createdAt)} • {item.category}</Text>
                </View>
                <Pill label={item.status === 'available' ? 'HAZIR' : 'YÜKLENİYOR'} tone={item.status === 'available' ? 'success' : 'warning'} />
              </View>
              {item.status === 'available' ? <Text style={styles.openHint}>{openingId === item.id ? 'Açılıyor…' : 'Belgeyi aç  ›'}</Text> : null}
            </GlassCard>
          </Pressable>
        ))}
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginBottom: 16 },
  infoText: { flex: 1, color: colors.textSecondary, fontSize: 9, lineHeight: 15 },
  error: { color: colors.warning, fontSize: 10 },
  documentCard: { marginBottom: 8 },
  documentRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fileIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: 'rgba(53,224,232,0.10)', alignItems: 'center', justifyContent: 'center' },
  documentTitle: { color: colors.text, fontSize: 10, fontWeight: '800' },
  documentMeta: { color: colors.textMuted, fontSize: 8, marginTop: 3 },
  openHint: { color: colors.turquoise, fontSize: 8, fontWeight: '800', textAlign: 'right', marginTop: 8 },
});