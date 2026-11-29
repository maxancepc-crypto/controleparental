import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {
  Clock,
  Moon,
  Pause,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/lib/theme';
import { Rule, UsageSession, ExtensionRequest } from '@/lib/types';

export default function ChildDashboard() {
  const { profile, family, user } = useAuth();
  const [rule, setRule] = useState<Rule | null>(null);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [recentRequests, setRecentRequests] = useState<ExtensionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (!family || !user) return;
    setLoading(true);

    const { data: ruleData } = await supabase
      .from('rules')
      .select('*')
      .eq('child_id', user.id)
      .maybeSingle();
    setRule(ruleData as Rule | null);

    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();

    const { data: sessions } = await supabase
      .from('usage_sessions')
      .select('duration_minutes')
      .eq('child_id', user.id)
      .gte('started_at', todayStart);

    const total = (sessions || []).reduce(
      (sum: number, s: UsageSession) => sum + s.duration_minutes,
      0,
    );
    setTodayMinutes(total);

    const { data: reqs } = await supabase
      .from('extension_requests')
      .select('*')
      .eq('child_id', user.id)
      .order('created_at', { ascending: false })
      .limit(3);

    setRecentRequests((reqs || []) as ExtensionRequest[]);
    setLoading(false);
  }, [family, user]);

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

  const limit = rule?.daily_limit_minutes ?? 0;
  const remaining = Math.max(0, limit - todayMinutes);
  const pct = limit > 0 ? Math.min(100, (todayMinutes / limit) * 100) : 0;
  const isPaused = rule?.is_paused ?? false;
  const isBedtimeNow = checkBedtime(rule?.bedtime_start, rule?.bedtime_end);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary[600]} />}
    >
      <Text style={styles.greeting}>Salut {profile?.display_name}</Text>
      <Text style={styles.subGreeting}>Voici ton temps d'écran aujourd'hui</Text>

      {/* Main time card */}
      <View style={[styles.timeCard, isPaused && styles.timeCardPaused]}>
        {isPaused ? (
          <>
            <View style={styles.pausedIcon}>
              <Pause size={32} color={Colors.neutral[0]} strokeWidth={2} />
            </View>
            <Text style={styles.timeCardTitle}>Temps en pause</Text>
            <Text style={styles.timeCardSubtitle}>
              Votre parent a mis votre temps en pause
            </Text>
          </>
        ) : (
          <>
            <View style={styles.timeRing}>
              <Text style={styles.timeRemaining}>{remaining}</Text>
              <Text style={styles.timeUnit}>min restantes</Text>
            </View>
            <View style={styles.timeBar}>
              <View
                style={[
                  styles.timeBarFill,
                  { width: `${pct}%` },
                  pct >= 100 && styles.timeBarFull,
                ]}
              />
            </View>
            <Text style={styles.timeCardFooter}>
              {todayMinutes}m utilisées sur {limit}m
            </Text>
          </>
        )}
      </View>

      {/* Status alerts */}
      {isBedtimeNow && !isPaused && (
        <View style={styles.alertCard}>
          <Moon size={20} color={Colors.warning[600]} strokeWidth={2} />
          <View style={styles.alertTextContainer}>
            <Text style={styles.alertTitle}>Heure de coucher</Text>
            <Text style={styles.alertText}>
              Il est temps de ranger votre appareil. Coucher de {rule?.bedtime_start} à {rule?.bedtime_end}.
            </Text>
          </View>
        </View>
      )}

      {!isPaused && remaining === 0 && limit > 0 && (
        <View style={[styles.alertCard, styles.alertCardError]}>
          <AlertTriangle size={20} color={Colors.error[600]} strokeWidth={2} />
          <View style={styles.alertTextContainer}>
            <Text style={[styles.alertTitle, { color: Colors.error[700] }]}>Temps écoulé</Text>
            <Text style={styles.alertText}>
              Vous avez utilisé tout votre temps d'écran pour aujourd'hui.
            </Text>
          </View>
        </View>
      )}

      {/* Rules summary */}
      <Text style={styles.sectionTitle}>Mes règles</Text>
      <View style={styles.rulesCard}>
        {rule ? (
          <>
            <View style={styles.ruleItem}>
              <View style={styles.ruleIcon}>
                <Clock size={18} color={Colors.primary[600]} strokeWidth={2} />
              </View>
              <View style={styles.ruleContent}>
                <Text style={styles.ruleLabel}>Temps quotidien</Text>
                <Text style={styles.ruleValue}>{limit} minutes par jour</Text>
              </View>
            </View>
            <View style={styles.ruleItem}>
              <View style={styles.ruleIcon}>
                <Moon size={18} color={Colors.primary[600]} strokeWidth={2} />
              </View>
              <View style={styles.ruleContent}>
                <Text style={styles.ruleLabel}>Heure de coucher</Text>
                <Text style={styles.ruleValue}>
                  {rule.bedtime_start} à {rule.bedtime_end}
                </Text>
              </View>
            </View>
            {rule.blocked_apps.length > 0 && (
              <View style={styles.ruleItem}>
                <View style={styles.ruleIcon}>
                  <ShieldCheck size={18} color={Colors.primary[600]} strokeWidth={2} />
                </View>
                <View style={styles.ruleContent}>
                  <Text style={styles.ruleLabel}>Applications bloquées</Text>
                  <Text style={styles.ruleValue}>{rule.blocked_apps.join(', ')}</Text>
                </View>
              </View>
            )}
          </>
        ) : (
          <Text style={styles.noRulesText}>
            Aucune règle définie. Votre parent n'a pas encore configuré vos règles.
          </Text>
        )}
      </View>

      {/* Recent requests */}
      {recentRequests.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Demandes récentes</Text>
          <View style={styles.requestsList}>
            {recentRequests.map((req) => (
              <View key={req.id} style={styles.requestItem}>
                <View style={styles.requestInfo}>
                  <Text style={styles.requestMinutes}>+{req.requested_minutes} min</Text>
                  {req.reason ? (
                    <Text style={styles.requestReason}>{req.reason}</Text>
                  ) : null}
                </View>
                {req.status === 'pending' ? (
                  <View style={[styles.reqStatus, styles.reqStatusPending]}>
                    <Clock size={14} color={Colors.warning[600]} strokeWidth={2} />
                    <Text style={[styles.reqStatusText, { color: Colors.warning[600] }]}>En attente</Text>
                  </View>
                ) : req.status === 'approved' ? (
                  <View style={[styles.reqStatus, styles.reqStatusApproved]}>
                    <CheckCircle2 size={14} color={Colors.success[600]} strokeWidth={2} />
                    <Text style={[styles.reqStatusText, { color: Colors.success[600] }]}>Acceptée</Text>
                  </View>
                ) : (
                  <View style={[styles.reqStatus, styles.reqStatusDenied]}>
                    <XCircle size={14} color={Colors.error[600]} strokeWidth={2} />
                    <Text style={[styles.reqStatusText, { color: Colors.error[600] }]}>Refusée</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function checkBedtime(start?: string, end?: string): boolean {
  if (!start || !end) return false;
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;

  if (startMin <= endMin) {
    return currentMinutes >= startMin && currentMinutes < endMin;
  }
  // Spans midnight
  return currentMinutes >= startMin || currentMinutes < endMin;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.neutral[50] },
  content: { padding: 20, paddingBottom: 32 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.neutral[50] },
  greeting: { fontSize: 24, fontWeight: '700', color: Colors.neutral[900] },
  subGreeting: { fontSize: 15, color: Colors.neutral[500], marginTop: 2, marginBottom: 24 },
  timeCard: {
    backgroundColor: Colors.primary[600],
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: Colors.primary[900],
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  },
  timeCardPaused: {
    backgroundColor: Colors.error[600],
  },
  pausedIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  timeCardTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.neutral[0],
    marginBottom: 8,
  },
  timeCardSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
  },
  timeRing: {
    alignItems: 'center',
    marginBottom: 20,
  },
  timeRemaining: {
    fontSize: 56,
    fontWeight: '700',
    color: Colors.neutral[0],
  },
  timeUnit: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 4,
  },
  timeBar: {
    width: '100%',
    height: 10,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 12,
  },
  timeBarFill: {
    height: '100%',
    backgroundColor: Colors.neutral[0],
    borderRadius: 5,
  },
  timeBarFull: {
    backgroundColor: Colors.error[100],
  },
  timeCardFooter: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.warning[50],
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.warning[100],
  },
  alertCardError: {
    backgroundColor: Colors.error[50],
    borderColor: Colors.error[100],
  },
  alertTextContainer: { flex: 1 },
  alertTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.warning[700],
    marginBottom: 2,
  },
  alertText: {
    fontSize: 13,
    color: Colors.neutral[600],
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.neutral[800],
    marginBottom: 12,
    marginTop: 8,
  },
  rulesCard: {
    backgroundColor: Colors.neutral[0],
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[100],
  },
  ruleIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  ruleContent: { flex: 1 },
  ruleLabel: {
    fontSize: 13,
    color: Colors.neutral[500],
    marginBottom: 2,
  },
  ruleValue: {
    fontSize: 15,
    fontWeight: '500',
    color: Colors.neutral[900],
  },
  noRulesText: {
    fontSize: 14,
    color: Colors.neutral[500],
    textAlign: 'center',
    lineHeight: 20,
    paddingVertical: 8,
  },
  requestsList: {
    gap: 10,
  },
  requestItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.neutral[0],
    borderRadius: 14,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  requestInfo: { flex: 1 },
  requestMinutes: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.neutral[900],
  },
  requestReason: {
    fontSize: 13,
    color: Colors.neutral[500],
    marginTop: 2,
  },
  reqStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  reqStatusPending: { backgroundColor: Colors.warning[50] },
  reqStatusApproved: { backgroundColor: Colors.success[50] },
  reqStatusDenied: { backgroundColor: Colors.error[50] },
  reqStatusText: { fontSize: 12, fontWeight: '600' },
});
