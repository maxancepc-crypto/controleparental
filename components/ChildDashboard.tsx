import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Platform,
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
import { getRule, getUsageDay, listRequests, localDayKey, saveUsageDay } from '@/lib/data';
import { Colors } from '@/lib/theme';
import { AppUsage, Rule, ExtensionRequest } from '@/lib/types';
import { getTodayUsage, hasUsageAccess, isUsageStatsAvailable } from '@parental-control/usage-stats';

const USAGE_SYNC_INTERVAL_MS = 5 * 60 * 1000;

export default function ChildDashboard() {
  const { profile, family, user } = useAuth();
  const [rule, setRule] = useState<Rule | null>(null);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [recentRequests, setRecentRequests] = useState<ExtensionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const usageSyncInProgress = useRef(false);

  const syncUsage = useCallback(async () => {
    if (!family || !user || Platform.OS !== 'android' || usageSyncInProgress.current) return;
    usageSyncInProgress.current = true;
    try {
      if (!isUsageStatsAvailable() || !hasUsageAccess()) return;
      const result = await getTodayUsage();
      if (!result.authorized || result.date !== localDayKey()) return;
      const apps: AppUsage[] = result.apps.map((app) => ({
        package_name: app.packageName,
        app_name: app.appName,
        minutes: app.minutes,
      }));
      setTodayMinutes(apps.reduce((total, app) => total + app.minutes, 0));
      await saveUsageDay(family.id, user.uid, apps);
    } catch {
      // Garder le dernier relevé enregistré si la lecture ou l’envoi échoue.
    } finally {
      usageSyncInProgress.current = false;
    }
  }, [family, user]);

  const loadData = useCallback(async (showLoading = true) => {
    if (!family || !user) {
      if (showLoading) setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    try {
      const [ruleData, usage, requests] = await Promise.all([
        getRule(family.id, user.uid),
        getUsageDay(family.id, user.uid, localDayKey()),
        listRequests(family.id, false, user.uid),
      ]);
      setRule(ruleData);
      setTodayMinutes(usage?.total_minutes ?? 0);
      setRecentRequests(requests.slice(0, 3));
      await syncUsage();
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [family, user, syncUsage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    let wasInactive = AppState.currentState !== 'active';
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (wasInactive) {
          wasInactive = false;
          void syncUsage();
        }
        return;
      }
      wasInactive = true;
    });
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void syncUsage();
    }, USAGE_SYNC_INTERVAL_MS);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [syncUsage]);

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
              Les alertes de règle sont en pause. Cet écran ne verrouille pas l’appareil.
            </Text>
          </>
        ) : (
          <>
            <View style={styles.timeRing}>
            <Text style={styles.timeRemaining}>{limit > 0 ? remaining : '—'}</Text>
              <Text style={styles.timeUnit}>{limit > 0 ? 'min restantes' : 'aucune limite définie'}</Text>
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
              {todayMinutes}m rapportées sur {limit > 0 ? `${limit}m` : 'aucune limite'}
            </Text>
          </>
        )}
      </View>

      <Text style={styles.platformNote}>
        Android : relevé envoyé à l’ouverture, au retour et toutes les 5 min lorsque l’app reste ouverte. En arrière-plan, Android tente une synchronisation à partir de 15 min d’intervalle, qu’il peut retarder. PC : les logiciels Windows ne sont pas mesurés.
      </Text>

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
              <Text style={styles.ruleLabel}>Applications à limiter</Text>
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
  platformNote: { fontSize: 12, color: Colors.neutral[500], lineHeight: 18, marginBottom: 16, paddingHorizontal: 3 },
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
