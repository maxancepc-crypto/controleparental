import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  TextInput,
} from 'react-native';
import {
  Clock,
  TrendingUp,
  Calendar,
  Plus,
  X,
  Send,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/lib/theme';
import { UsageSession, Rule } from '@/lib/types';

interface DayUsage {
  date: string;
  label: string;
  totalMinutes: number;
}

export default function UsageScreen() {
  const { user, family } = useAuth();
  const [weekData, setWeekData] = useState<DayUsage[]>([]);
  const [sessions, setSessions] = useState<UsageSession[]>([]);
  const [rule, setRule] = useState<Rule | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showRequest, setShowRequest] = useState(false);

  const loadData = useCallback(async () => {
    if (!user || !family) return;
    setLoading(true);

    const { data: ruleData } = await supabase
      .from('rules')
      .select('*')
      .eq('child_id', user.id)
      .maybeSingle();
    setRule(ruleData as Rule | null);

    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 6);
    weekAgo.setHours(0, 0, 0, 0);

    const { data: sessionData } = await supabase
      .from('usage_sessions')
      .select('*')
      .eq('child_id', user.id)
      .gte('started_at', weekAgo.toISOString())
      .order('started_at', { ascending: false });

    const allSessions = (sessionData || []) as UsageSession[];
    setSessions(allSessions);

    // Build week summary
    const days: DayUsage[] = [];
    const dayLabels = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const dayStart = d.toISOString();
      const dayEnd = new Date(d);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const dayMinutes = allSessions
        .filter((s) => {
          const sDate = new Date(s.started_at);
          return sDate >= d && sDate < dayEnd;
        })
        .reduce((sum, s) => sum + s.duration_minutes, 0);

      days.push({
        date: dayStart,
        label: dayLabels[d.getDay()],
        totalMinutes: dayMinutes,
      });
    }
    setWeekData(days);
    setLoading(false);
  }, [user, family]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[600]} />
      </View>
    );
  }

  const maxMinutes = Math.max(...weekData.map((d) => d.totalMinutes), 60);
  const todayTotal = weekData[weekData.length - 1]?.totalMinutes ?? 0;
  const weekTotal = weekData.reduce((sum, d) => sum + d.totalMinutes, 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary[600]} />}
    >
      <Text style={styles.title}>Mon temps d'écran</Text>

      {/* Summary cards */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Calendar size={20} color={Colors.primary[600]} strokeWidth={2} />
          <Text style={styles.summaryValue}>{todayTotal}m</Text>
          <Text style={styles.summaryLabel}>Aujourd'hui</Text>
        </View>
        <View style={styles.summaryCard}>
          <TrendingUp size={20} color={Colors.accent[500]} strokeWidth={2} />
          <Text style={styles.summaryValue}>{weekTotal}m</Text>
          <Text style={styles.summaryLabel}>Cette semaine</Text>
        </View>
      </View>

      {/* Weekly chart */}
      <View style={styles.chartCard}>
        <Text style={styles.cardTitle}>7 derniers jours</Text>
        <View style={styles.chart}>
          {weekData.map((day, idx) => {
            const heightPct = (day.totalMinutes / maxMinutes) * 100;
            return (
              <View key={idx} style={styles.chartBarContainer}>
                <View style={styles.chartBarTrack}>
                  <View
                    style={[
                      styles.chartBar,
                      {
                        height: `${Math.max(heightPct, day.totalMinutes > 0 ? 8 : 0)}%`,
                        backgroundColor: idx === weekData.length - 1 ? Colors.primary[600] : Colors.primary[300],
                      },
                    ]}
                  />
                </View>
                <Text style={styles.chartLabel}>{day.label}</Text>
                <Text style={styles.chartValue}>{day.totalMinutes}m</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Request extra time */}
      <TouchableOpacity
        style={styles.requestButton}
        onPress={() => setShowRequest(true)}
      >
        <Plus size={20} color={Colors.primary[600]} strokeWidth={2} />
        <Text style={styles.requestButtonText}>Demander du temps supplémentaire</Text>
      </TouchableOpacity>

      {/* Recent sessions */}
      <Text style={styles.sectionTitle}>Sessions récentes</Text>
      {sessions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Clock size={36} color={Colors.neutral[300]} strokeWidth={1.5} />
          <Text style={styles.emptyText}>Aucune session enregistrée</Text>
        </View>
      ) : (
        <View style={styles.sessionList}>
          {sessions.slice(0, 15).map((session) => (
            <View key={session.id} style={styles.sessionItem}>
              <View style={styles.sessionIcon}>
                <Clock size={16} color={Colors.primary[600]} strokeWidth={2} />
              </View>
              <View style={styles.sessionInfo}>
                <Text style={styles.sessionApp}>{session.app_name}</Text>
                <Text style={styles.sessionDate}>
                  {new Date(session.started_at).toLocaleDateString('fr-FR', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
              <Text style={styles.sessionDuration}>{session.duration_minutes}m</Text>
            </View>
          ))}
        </View>
      )}

      {/* Request modal */}
      {showRequest && (
        <RequestTimeModal
          onClose={() => setShowRequest(false)}
          onSent={() => {
            setShowRequest(false);
            loadData();
          }}
        />
      )}
    </ScrollView>
  );
}

function RequestTimeModal({
  onClose,
  onSent,
}: {
  onClose: () => void;
  onSent: () => void;
}) {
  const { user, family } = useAuth();
  const [minutes, setMinutes] = useState('30');
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!user || !family) return;
    const minNum = parseInt(minutes, 10);
    if (isNaN(minNum) || minNum <= 0) return;

    setSending(true);
    const { error } = await supabase.from('extension_requests').insert({
      child_id: user.id,
      family_id: family.id,
      requested_minutes: minNum,
      reason: reason.trim(),
    });
    setSending(false);

    if (error) {
      return;
    }
    onSent();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Demander du temps</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <X size={22} color={Colors.neutral[500]} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <Text style={styles.modalLabel}>Minutes supplémentaires</Text>
          <View style={styles.presetRow}>
            {[15, 30, 45, 60].map((preset) => (
              <TouchableOpacity
                key={preset}
                style={[
                  styles.presetChip,
                  parseInt(minutes, 10) === preset && styles.presetChipActive,
                ]}
                onPress={() => setMinutes(preset.toString())}
              >
                <Text
                  style={[
                    styles.presetText,
                    parseInt(minutes, 10) === preset && styles.presetTextActive,
                  ]}
                >
                  +{preset}m
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.modalLabel}>Raison (optionnel)</Text>
          <TextInput
            style={[styles.modalInput, { minHeight: 70 }]}
            value={reason}
            onChangeText={setReason}
            placeholder="Ex: Pour finir mes devoirs..."
            placeholderTextColor={Colors.neutral[400]}
            multiline
            textAlignVertical="top"
          />

          <TouchableOpacity style={styles.sendButton} onPress={handleSend} disabled={sending}>
            {sending ? (
              <ActivityIndicator color={Colors.neutral[0]} />
            ) : (
              <>
                <Send size={18} color={Colors.neutral[0]} strokeWidth={2} />
                <Text style={styles.sendButtonText}>Envoyer la demande</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.neutral[50] },
  content: { padding: 20, paddingBottom: 32 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.neutral[50] },
  title: { fontSize: 24, fontWeight: '700', color: Colors.neutral[900], marginBottom: 20 },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  summaryCard: {
    flex: 1, backgroundColor: Colors.neutral[0], borderRadius: 16, padding: 18,
    alignItems: 'center', gap: 6, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  summaryValue: { fontSize: 24, fontWeight: '700', color: Colors.neutral[900] },
  summaryLabel: { fontSize: 12, color: Colors.neutral[500] },
  chartCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 20, padding: 20,
    marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', color: Colors.neutral[800], marginBottom: 16 },
  chart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 160 },
  chartBarContainer: { flex: 1, alignItems: 'center', gap: 6 },
  chartBarTrack: { width: 24, height: 120, justifyContent: 'flex-end', alignItems: 'center' },
  chartBar: { width: 20, borderRadius: 6, minHeight: 2 },
  chartLabel: { fontSize: 11, color: Colors.neutral[500] },
  chartValue: { fontSize: 10, color: Colors.neutral[400] },
  requestButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary[50], paddingVertical: 14, borderRadius: 14,
    borderWidth: 1.5, borderColor: Colors.primary[200], borderStyle: 'dashed',
    marginBottom: 24,
  },
  requestButtonText: { fontSize: 15, fontWeight: '600', color: Colors.primary[600] },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: Colors.neutral[800], marginBottom: 12 },
  emptyCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 16, padding: 32,
    alignItems: 'center', gap: 10,
  },
  emptyText: { fontSize: 14, color: Colors.neutral[400] },
  sessionList: { gap: 8 },
  sessionItem: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.neutral[0],
    borderRadius: 14, padding: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  sessionIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.primary[50],
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  sessionInfo: { flex: 1 },
  sessionApp: { fontSize: 15, fontWeight: '500', color: Colors.neutral[900] },
  sessionDate: { fontSize: 12, color: Colors.neutral[400], marginTop: 2 },
  sessionDuration: { fontSize: 16, fontWeight: '700', color: Colors.primary[600] },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: Colors.neutral[0], borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: Colors.neutral[900] },
  closeButton: { padding: 4 },
  modalLabel: { fontSize: 14, fontWeight: '600', color: Colors.neutral[700], marginBottom: 8 },
  presetRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  presetChip: {
    flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: Colors.neutral[100],
    alignItems: 'center',
  },
  presetChipActive: { backgroundColor: Colors.primary[600] },
  presetText: { fontSize: 15, fontWeight: '600', color: Colors.neutral[600] },
  presetTextActive: { color: Colors.neutral[0] },
  modalInput: {
    borderWidth: 1.5, borderColor: Colors.neutral[200], borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: Colors.neutral[900],
    marginBottom: 20,
  },
  sendButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary[600], paddingVertical: 16, borderRadius: 14,
  },
  sendButtonText: { fontSize: 16, fontWeight: '600', color: Colors.neutral[0] },
});
