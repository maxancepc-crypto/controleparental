import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  AppState,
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
  Play,
  Users,
  ShieldCheck,
  Bell,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { getChildOverviews, listRequests } from '@/lib/data';
import { Colors } from '@/lib/theme';
import { Profile, Rule } from '@/lib/types';

interface ChildOverview {
  profile: Profile;
  rule: Rule | null;
  todayMinutes: number;
  lastSyncedAt: string | null;
}

export default function ParentDashboard() {
  const { inviteCode,  profile, family } = useAuth();
  const [children, setChildren] = useState<ChildOverview[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshAt, setLastRefreshAt] = useState<number | null>(null);
  const wasInactive = useRef(AppState.currentState !== 'active');

  const loadData = useCallback(async (showLoading = true) => {
    if (!family) {
      setChildren([]);
      if (showLoading) setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    try {
      const [overviews, requests] = await Promise.all([
        getChildOverviews(family.id),
        listRequests(family.id, true, ''),
      ]);
      setChildren(overviews.map(({ profile: childProfile, rule, todayMinutes, todayUsage }) => ({
        profile: childProfile,
        rule,
        todayMinutes,
        lastSyncedAt: todayUsage?.updated_at ?? null,
      })));
      setPendingCount(requests.filter((request) => request.status === 'pending').length);
      setLastRefreshAt(Date.now());
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [family]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (wasInactive.current) {
          wasInactive.current = false;
          void loadData(false).catch(() => undefined);
        }
        return;
      }
      wasInactive.current = true;
    });
    return () => subscription.remove();
  }, [loadData]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void loadData(false).catch(() => undefined);
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary[600]} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Bonjour {profile?.display_name}</Text>
          <Text style={styles.familyName}>{family?.name}</Text>
        </View>
        <View style={styles.badge}>
          <ShieldCheck size={16} color={Colors.success[600]} strokeWidth={2} />
          <Text style={styles.badgeText}>Actif</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Users size={22} color={Colors.primary[600]} strokeWidth={2} />
          <Text style={styles.statValue}>{children.length}</Text>
          <Text style={styles.statLabel}>Enfants</Text>
        </View>
        <View style={styles.statCard}>
          <Bell size={22} color={Colors.warning[600]} strokeWidth={2} />
          <Text style={styles.statValue}>{pendingCount}</Text>
          <Text style={styles.statLabel}>Demandes</Text>
        </View>
        <View style={styles.statCard}>
          <Clock size={22} color={Colors.accent[500]} strokeWidth={2} />
          <Text style={styles.statValue}>
            {children.reduce((sum, c) => sum + c.todayMinutes, 0)}m
          </Text>
          <Text style={styles.statLabel}>Aujourd'hui</Text>
        </View>
      </View>

      <Text style={styles.platformNote}>
        Actualisation du parent à l’ouverture, au retour et toutes les 5 min tant que cet écran reste ouvert. L’appareil enfant envoie ses relevés séparément; le PC ne lit pas l’usage des logiciels Windows.
      </Text>
      {lastRefreshAt ? (
        <Text style={styles.refreshTimestamp}>
          Données familiales actualisées à {new Date(lastRefreshAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
        </Text>
      ) : null}

      <Text style={styles.sectionTitle}>Mes enfants</Text>

      {children.length === 0 ? (
        <View style={styles.emptyCard}>
          <Users size={40} color={Colors.neutral[300]} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>Aucun enfant lié</Text>
          <Text style={styles.emptyText}>
            Partagez le code d'invitation avec votre enfant pour qu'il rejoigne la famille.
          </Text>
          <View style={styles.codeBox}>
            <Text style={styles.codeText}>{inviteCode ?? 'Code expiré'}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.childrenList}>
          {children.map((child) => {
            const limit = child.rule?.daily_limit_minutes ?? 0;
            const remaining = Math.max(0, limit - child.todayMinutes);
            const pct = limit > 0 ? Math.min(100, (child.todayMinutes / limit) * 100) : 0;
            const isPaused = child.rule?.is_paused ?? false;

            return (
              <View key={child.profile.id} style={styles.childCard}>
                <View style={styles.childHeader}>
                  <View style={styles.childAvatar}>
                    <Text style={styles.childAvatarText}>
                      {child.profile.display_name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.childInfo}>
                    <Text style={styles.childName}>{child.profile.display_name}</Text>
                    <Text style={styles.childEmail}>{child.profile.email}</Text>
                  </View>
                  {isPaused ? (
                    <View style={[styles.statusPill, styles.statusPaused]}>
                      <Pause size={12} color={Colors.neutral[0]} strokeWidth={2.5} />
                      <Text style={styles.statusPillText}>Alertes en pause</Text>
                    </View>
                  ) : (
                    <View style={[styles.statusPill, styles.statusActive]}>
                      <Play size={12} color={Colors.neutral[0]} strokeWidth={2.5} />
                      <Text style={styles.statusPillText}>Règles visibles</Text>
                    </View>
                  )}
                </View>

                <View style={styles.progressContainer}>
                  <View style={styles.progressLabels}>
                    <Text style={styles.progressLabel}>
                      {child.todayMinutes}m / {limit}m
                    </Text>
                    <Text style={styles.progressRemaining}>{remaining}m restantes</Text>
                  </View>
                  <Text style={styles.childSyncedAt}>
                    {child.lastSyncedAt
                      ? `Dernier relevé reçu à ${new Date(child.lastSyncedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Aucun relevé reçu aujourd’hui'}
                  </Text>
                  <View style={styles.progressBar}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${pct}%` },
                        pct >= 100 && styles.progressFull,
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.ruleRow}>
                  <View style={styles.ruleChip}>
                    <Clock size={14} color={Colors.neutral[600]} strokeWidth={2} />
                    <Text style={styles.ruleChipText}>{limit}min/jour</Text>
                  </View>
                  {child.rule && (
                    <View style={styles.ruleChip}>
                      <Moon size={14} color={Colors.neutral[600]} strokeWidth={2} />
                      <Text style={styles.ruleChipText}>
                        {child.rule.bedtime_start} - {child.rule.bedtime_end}
                      </Text>
                    </View>
                  )}
                  {(child.rule?.blocked_apps?.length ?? 0) > 0 && (
                    <View style={styles.ruleChip}>
                      <ShieldCheck size={14} color={Colors.neutral[600]} strokeWidth={2} />
                      <Text style={styles.ruleChipText}>
                        {child.rule!.blocked_apps.length} à limiter
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.inviteCard}>
        <View style={styles.inviteHeader}>
          <Users size={20} color={Colors.primary[600]} strokeWidth={2} />
          <Text style={styles.inviteTitle}>Code d'invitation familial</Text>
        </View>
        <Text style={styles.inviteDesc}>
          Donnez ce code à votre enfant lors de son inscription pour qu'il rejoigne votre famille.
        </Text>
        <View style={styles.codeBoxLarge}>
          <Text style={styles.codeTextLarge}>{inviteCode ?? 'Code expiré'}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.neutral[50] },
  content: { padding: 20, paddingBottom: 32 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.neutral[50] },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
  greeting: { fontSize: 24, fontWeight: '700', color: Colors.neutral[900] },
  familyName: { fontSize: 15, color: Colors.neutral[500], marginTop: 2 },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: Colors.success[50], paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1, borderColor: Colors.success[100],
  },
  badgeText: { fontSize: 13, fontWeight: '600', color: Colors.success[700] },
  platformNote: { fontSize: 12, color: Colors.neutral[500], lineHeight: 18, marginTop: -10, marginBottom: 8, paddingHorizontal: 3 },
  refreshTimestamp: { fontSize: 11, color: Colors.neutral[400], marginBottom: 18, paddingHorizontal: 3 },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  statCard: {
    flex: 1, backgroundColor: Colors.neutral[0], borderRadius: 16, padding: 16,
    alignItems: 'center', gap: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  statValue: { fontSize: 22, fontWeight: '700', color: Colors.neutral[900] },
  statLabel: { fontSize: 12, color: Colors.neutral[500] },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: Colors.neutral[800], marginBottom: 12 },
  emptyCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 20, padding: 32,
    alignItems: 'center', gap: 12, marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: Colors.neutral[700] },
  emptyText: { fontSize: 14, color: Colors.neutral[500], textAlign: 'center', lineHeight: 20 },
  codeBox: {
    marginTop: 8, backgroundColor: Colors.primary[50], borderRadius: 12,
    paddingHorizontal: 20, paddingVertical: 10,
  },
  codeText: { fontSize: 20, fontWeight: '700', color: Colors.primary[700], letterSpacing: 3 },
  childrenList: { gap: 14 },
  childCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 20, padding: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06,
    shadowRadius: 8, elevation: 2,
  },
  childHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  childAvatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primary[100],
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  childAvatarText: { fontSize: 18, fontWeight: '700', color: Colors.primary[700] },
  childInfo: { flex: 1 },
  childName: { fontSize: 16, fontWeight: '600', color: Colors.neutral[900] },
  childEmail: { fontSize: 13, color: Colors.neutral[400], marginTop: 1 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16 },
  statusActive: { backgroundColor: Colors.success[500] },
  statusPaused: { backgroundColor: Colors.error[500] },
  statusPillText: { fontSize: 12, fontWeight: '600', color: Colors.neutral[0] },
  progressContainer: { marginBottom: 12 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressLabel: { fontSize: 13, fontWeight: '500', color: Colors.neutral[700] },
  progressRemaining: { fontSize: 13, color: Colors.neutral[500] },
  childSyncedAt: { fontSize: 11, color: Colors.neutral[400], marginBottom: 7 },
  progressBar: { height: 8, backgroundColor: Colors.neutral[100], borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: Colors.primary[500], borderRadius: 4 },
  progressFull: { backgroundColor: Colors.error[500] },
  ruleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ruleChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: Colors.neutral[100], paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10,
  },
  ruleChipText: { fontSize: 12, color: Colors.neutral[600], fontWeight: '500' },
  inviteCard: {
    backgroundColor: Colors.primary[50], borderRadius: 20, padding: 20,
    marginTop: 24, borderWidth: 1, borderColor: Colors.primary[100],
  },
  inviteHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  inviteTitle: { fontSize: 16, fontWeight: '600', color: Colors.primary[800] },
  inviteDesc: { fontSize: 13, color: Colors.neutral[600], lineHeight: 18, marginBottom: 12 },
  codeBoxLarge: {
    backgroundColor: Colors.neutral[0], borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', borderWidth: 1.5, borderColor: Colors.primary[200],
  },
  codeTextLarge: { fontSize: 28, fontWeight: '700', color: Colors.primary[700], letterSpacing: 4 },
});
