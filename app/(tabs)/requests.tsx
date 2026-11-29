import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Send,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/lib/theme';
import { ExtensionRequest, Profile, FamilyMember } from '@/lib/types';

interface RequestWithProfile extends ExtensionRequest {
  childProfile?: Profile;
}

export default function RequestsScreen() {
  const { profile, family, user } = useAuth();
  const isParent = profile?.role === 'parent';
  const [requests, setRequests] = useState<RequestWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [childProfiles, setChildProfiles] = useState<Record<string, Profile>>({});

  const loadRequests = useCallback(async () => {
    if (!family) return;
    setLoading(true);

    let query = supabase
      .from('extension_requests')
      .select('*')
      .eq('family_id', family.id)
      .order('created_at', { ascending: false });

    if (!isParent && user) {
      query = query.eq('child_id', user.id);
    }

    const { data } = await query;
    const allRequests = (data || []) as ExtensionRequest[];

    // Load child profiles for parent view
    if (isParent) {
      const childIds = [...new Set(allRequests.map((r) => r.child_id))];
      const profilesMap: Record<string, Profile> = {};
      for (const childId of childIds) {
        const { data: p } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', childId)
          .maybeSingle();
        if (p) profilesMap[childId] = p as Profile;
      }
      setChildProfiles(profilesMap);
    }

    setRequests(allRequests);
    setLoading(false);
  }, [family, isParent, user]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRequests();
    setRefreshing(false);
  };

  const handleRespond = async (requestId: string, status: 'approved' | 'denied') => {
    if (!user) return;
    const { error } = await supabase
      .from('extension_requests')
      .update({
        status,
        responded_by: user.id,
        responded_at: new Date().toISOString(),
      })
      .eq('id', requestId);

    if (!error) {
      loadRequests();
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[600]} />
      </View>
    );
  }

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const pastRequests = requests.filter((r) => r.status !== 'pending');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary[600]} />}
    >
      <Text style={styles.title}>
        {isParent ? 'Demandes des enfants' : 'Mes demandes'}
      </Text>

      {requests.length === 0 ? (
        <View style={styles.emptyCard}>
          <MessageSquare size={40} color={Colors.neutral[300]} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>Aucune demande</Text>
          <Text style={styles.emptyText}>
            {isParent
              ? 'Vos enfants n\'ont pas encore envoyé de demande de temps supplémentaire.'
              : 'Vous n\'avez pas encore envoyé de demande de temps supplémentaire.'}
          </Text>
        </View>
      ) : (
        <>
          {pendingRequests.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>En attente ({pendingRequests.length})</Text>
              <View style={styles.list}>
                {pendingRequests.map((req) => (
                  <View key={req.id} style={styles.requestCard}>
                    <View style={styles.requestHeader}>
                      <View style={styles.requestAvatar}>
                        <Text style={styles.requestAvatarText}>
                          {(isParent
                            ? childProfiles[req.child_id]?.display_name
                            : profile?.display_name
                          )?.charAt(0).toUpperCase() ?? '?'}
                        </Text>
                      </View>
                      <View style={styles.requestInfo}>
                        <Text style={styles.requestName}>
                          {isParent
                            ? childProfiles[req.child_id]?.display_name ?? 'Enfant'
                            : 'Ma demande'}
                        </Text>
                        <Text style={styles.requestDate}>
                          {new Date(req.created_at).toLocaleDateString('fr-FR', {
                            day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                          })}
                        </Text>
                      </View>
                      <View style={styles.requestMinutesBox}>
                        <Text style={styles.requestMinutesValue}>+{req.requested_minutes}</Text>
                        <Text style={styles.requestMinutesUnit}>min</Text>
                      </View>
                    </View>

                    {req.reason ? (
                      <View style={styles.reasonBox}>
                        <Text style={styles.reasonText}>"{req.reason}"</Text>
                      </View>
                    ) : null}

                    {isParent && (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={[styles.actionButton, styles.approveButton]}
                          onPress={() => handleRespond(req.id, 'approved')}
                        >
                          <CheckCircle2 size={18} color={Colors.neutral[0]} strokeWidth={2} />
                          <Text style={styles.actionButtonText}>Accepter</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.actionButton, styles.denyButton]}
                          onPress={() => handleRespond(req.id, 'denied')}
                        >
                          <XCircle size={18} color={Colors.neutral[0]} strokeWidth={2} />
                          <Text style={styles.actionButtonText}>Refuser</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            </>
          )}

          {pastRequests.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Historique</Text>
              <View style={styles.list}>
                {pastRequests.map((req) => (
                  <View key={req.id} style={styles.pastCard}>
                    <View style={styles.pastHeader}>
                      <View style={styles.requestInfo}>
                        <Text style={styles.pastName}>
                          {isParent
                            ? childProfiles[req.child_id]?.display_name ?? 'Enfant'
                            : `Demande +${req.requested_minutes}min`}
                        </Text>
                        <Text style={styles.requestDate}>
                          {new Date(req.created_at).toLocaleDateString('fr-FR', {
                            day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                          })}
                        </Text>
                      </View>
                      {req.status === 'approved' ? (
                        <View style={[styles.statusBadge, styles.statusApproved]}>
                          <CheckCircle2 size={14} color={Colors.success[600]} strokeWidth={2} />
                          <Text style={[styles.statusBadgeText, { color: Colors.success[600] }]}>
                            Acceptée
                          </Text>
                        </View>
                      ) : (
                        <View style={[styles.statusBadge, styles.statusDenied]}>
                          <XCircle size={14} color={Colors.error[600]} strokeWidth={2} />
                          <Text style={[styles.statusBadgeText, { color: Colors.error[600] }]}>
                            Refusée
                          </Text>
                        </View>
                      )}
                    </View>
                    {req.reason ? (
                      <Text style={styles.pastReason}>"{req.reason}"</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.neutral[50] },
  content: { padding: 20, paddingBottom: 32 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.neutral[50] },
  title: { fontSize: 24, fontWeight: '700', color: Colors.neutral[900], marginBottom: 20 },
  emptyCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 20, padding: 32,
    alignItems: 'center', gap: 12, marginTop: 40,
  },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: Colors.neutral[700] },
  emptyText: { fontSize: 14, color: Colors.neutral[500], textAlign: 'center', lineHeight: 20 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: Colors.neutral[700], marginBottom: 12, marginTop: 8 },
  list: { gap: 12 },
  requestCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 20, padding: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06,
    shadowRadius: 8, elevation: 2,
  },
  requestHeader: { flexDirection: 'row', alignItems: 'center' },
  requestAvatar: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary[100],
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  requestAvatarText: { fontSize: 16, fontWeight: '700', color: Colors.primary[700] },
  requestInfo: { flex: 1 },
  requestName: { fontSize: 16, fontWeight: '600', color: Colors.neutral[900] },
  requestDate: { fontSize: 12, color: Colors.neutral[400], marginTop: 2 },
  requestMinutesBox: { alignItems: 'center' },
  requestMinutesValue: { fontSize: 20, fontWeight: '700', color: Colors.accent[500] },
  requestMinutesUnit: { fontSize: 11, color: Colors.neutral[400] },
  reasonBox: {
    marginTop: 12, backgroundColor: Colors.neutral[50], borderRadius: 12, padding: 12,
  },
  reasonText: { fontSize: 14, color: Colors.neutral[600], fontStyle: 'italic' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRadius: 12,
  },
  approveButton: { backgroundColor: Colors.success[600] },
  denyButton: { backgroundColor: Colors.error[500] },
  actionButtonText: { fontSize: 15, fontWeight: '600', color: Colors.neutral[0] },
  pastCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06,
    shadowRadius: 8, elevation: 2,
  },
  pastHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pastName: { fontSize: 15, fontWeight: '500', color: Colors.neutral[900] },
  pastReason: { fontSize: 13, color: Colors.neutral[500], marginTop: 8, fontStyle: 'italic' },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12,
  },
  statusApproved: { backgroundColor: Colors.success[50] },
  statusDenied: { backgroundColor: Colors.error[50] },
  statusBadgeText: { fontSize: 12, fontWeight: '600' },
});
