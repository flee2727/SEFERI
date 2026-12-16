import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { EmptyState, GlassCard, PageScroll, Pill, PrimaryButton, ScreenBackground, ScreenHeader } from '../components/ui';
import { colors } from '../design/theme';
import { useAuth } from '../providers/AuthProvider';
import { watchCompanyMaintenance, updateMaintenanceStatus } from '../services/maintenance';
import type { MaintenanceRecord, MaintenanceStatus } from '../types';

const statusLabels: Record<MaintenanceStatus, string> = {
  reported: 'BİLDİRİLDİ', scheduled: 'PLANLANDI', in_progress: 'İŞLEMDE', completed: 'TAMAMLANDI', cancelled: 'İPTAL',
};
const statusTones: Record<MaintenanceStatus, 'warning' | 'info' | 'turquoise' | 'success' | 'neutral'> = {
  reported: 'warning', scheduled: 'info', in_progress: 'turquoise', completed: 'success', cancelled: 'neutral',
};
const nextStatus: Partial<Record<MaintenanceStatus, MaintenanceStatus>> = {
  reported: 'scheduled', scheduled: 'in_progress', in_progress: 'completed',
};

export function MaintenanceScreen() {
  const { user } = useAuth();
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.companyCode || user.role !== 'manager') {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return watchCompanyMaintenance(
      user.companyCode,
      (items) => { setRecords(items); setError(null); setLoading(false); },
      (reason) => { setError(reason.message); setLoading(false); },
    );
  }, [user?.companyCode, user?.role]);

  async function advance(record: MaintenanceRecord) {
    const status = nextStatus[record.status];
    if (!status || updatingId) return;
    setUpdatingId(record.id);
    try {
      await updateMaintenanceStatus(record.id, status);
    } catch (reason) {
      Alert.alert('Kayıt güncellenemedi', reason instanceof Error ? reason.message : 'Lütfen tekrar deneyin.');
    } finally {
      setUpdatingId(null);
    }
  }

  const openCount = records.filter((item) => !['completed', 'cancelled'].includes(item.status)).length;
  return (
    <ScreenBackground>
      <PageScroll>
        <ScreenHeader eyebrow="FİLO OPERASYONLARI" subtitle="Araç arıza bildirimleri, bakım planları ve işlem durumları." title="Bakım merkezi" />
        <View style={styles.metrics}>
          <GlassCard padding={14} style={styles.metric}><Text style={styles.metricValue}>{records.length}</Text><Text style={styles.metricLabel}>TOPLAM KAYIT</Text></GlassCard>
          <GlassCard padding={14} style={styles.metric}><Text style={[styles.metricValue, { color: colors.warning }]}>{openCount}</Text><Text style={styles.metricLabel}>AÇIK İŞLEM</Text></GlassCard>
        </View>
        {error ? <GlassCard padding={14}><Text style={styles.error}>{error}</Text></GlassCard> : null}
        {loading ? <GlassCard padding={16}><Text style={styles.muted}>Bakım kayıtları yükleniyor…</Text></GlassCard> : null}
        {!loading && !error && records.length === 0 ? <EmptyState icon="construct-outline" title="Bakım kaydı yok" description="Sürücülerin oluşturduğu arıza bildirimleri ve planlanan bakımlar burada görünecek." /> : null}
        {records.map((record) => {
          const action = nextStatus[record.status];
          return (
            <GlassCard key={record.id} padding={15} style={styles.record}>
              <View style={styles.top}>
                <View style={styles.main}>
                  <Text style={styles.plate}>{record.vehiclePlate}</Text>
                  <Text style={styles.title}>{record.title}</Text>
                </View>
                <Pill label={statusLabels[record.status]} tone={statusTones[record.status]} />
              </View>
              <Text style={styles.detail}>{record.category.toLocaleUpperCase('tr-TR')} • {record.reportedByName}</Text>
              {record.notes ? <Text style={styles.notes}>{record.notes}</Text> : null}
              {record.dueDate ? <Text style={styles.detail}>Planlanan tarih: {record.dueDate}</Text> : null}
              {action ? <PrimaryButton title={updatingId === record.id ? 'Güncelleniyor…' : action === 'scheduled' ? 'Bakımı planla' : action === 'in_progress' ? 'İşlemi başlat' : 'Tamamlandı olarak işaretle'} onPress={() => void advance(record)} disabled={Boolean(updatingId)} /> : null}
            </GlassCard>
          );
        })}
      </PageScroll>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  metric: { flex: 1 },
  metricValue: { color: colors.turquoise, fontSize: 24, fontWeight: '900' },
  metricLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '800', marginTop: 4 },
  record: { marginBottom: 10, gap: 9 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  main: { flex: 1, gap: 4 },
  plate: { color: colors.turquoise, fontSize: 10, fontWeight: '900' },
  title: { color: colors.text, fontSize: 14, fontWeight: '800' },
  detail: { color: colors.textMuted, fontSize: 10 },
  notes: { color: colors.textSecondary, fontSize: 11, lineHeight: 17 },
  muted: { color: colors.textMuted, fontSize: 11 },
  error: { color: colors.warning, fontSize: 11 },
});
