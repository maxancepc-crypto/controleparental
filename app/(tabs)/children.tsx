import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  TextInput,
  Switch,
  Alert,
} from 'react-native';
import {
  Clock,
  Moon,
  ShieldCheck,
  Pause,
  Play,
  Trash2,
  Plus,
  X,
  Settings2,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { getChildOverviews, removeChild, saveRule } from '@/lib/data';
import { Colors } from '@/lib/theme';
import { AppUsage, Profile, Rule } from '@/lib/types';

interface ChildItem {
  profile: Profile;
  rule: Rule | null;
  availableApps: AppUsage[];
}

export default function ChildrenScreen() {
  const { family } = useAuth();
  const [children, setChildren] = useState<ChildItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editingChild, setEditingChild] = useState<ChildItem | null>(null);
  const wasInactive = useRef(AppState.currentState !== 'active');

  const loadChildren = useCallback(async (showLoading = true) => {
    if (!family) {
      setChildren([]);
      if (showLoading) setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    try {
      const items = await getChildOverviews(family.id);
      setChildren(items.map(({ profile, rule, todayUsage }) => ({
        profile,
        rule,
        availableApps: todayUsage?.by_package ?? [],
      })));
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [family]);

  useEffect(() => {
    loadChildren();
  }, [loadChildren]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (wasInactive.current) {
          wasInactive.current = false;
          void loadChildren(false).catch(() => undefined);
        }
        return;
      }
      wasInactive.current = true;
    });
    return () => subscription.remove();
  }, [loadChildren]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadChildren();
    setRefreshing(false);
  };

  const handleRemoveChild = (child: ChildItem) => {
    Alert.alert(
      'Retirer cet enfant ?',
      `${child.profile.display_name} ne sera plus lié à votre famille. Ses règles seront supprimées.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Retirer',
          style: 'destructive',
          onPress: async () => {
            if (!family) return;
            try {
              await removeChild(family.id, child.profile.id);
              await loadChildren();
            } catch (error) {
              Alert.alert('Erreur', error instanceof Error ? error.message : 'Impossible de retirer cet enfant.');
            }
          },
        },
      ],
    );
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
      <Text style={styles.title}>Gestion des enfants</Text>
      <Text style={styles.subtitle}>
        Configurez des repères de temps visibles par toute la famille. Ils ne verrouillent pas les appareils.
      </Text>

      {children.length === 0 ? (
        <View style={styles.emptyCard}>
          <Plus size={40} color={Colors.neutral[300]} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>Aucun enfant</Text>
          <Text style={styles.emptyText}>
            Vos enfants doivent d'abord créer un compte enfant et rejoindre votre famille avec le code
            {' '}
            <Text style={styles.emptyCode}>{'Le code est disponible uniquement dans les réglages du parent.'}</Text>
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {children.map((child) => (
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
                {child.rule?.is_paused ? (
                  <View style={[styles.statusPill, styles.statusPaused]}>
                    <Pause size={12} color={Colors.neutral[0]} strokeWidth={2.5} />
                    <Text style={styles.statusPillText}>Pause</Text>
                  </View>
                ) : child.rule ? (
                  <View style={[styles.statusPill, styles.statusActive]}>
                    <Play size={12} color={Colors.neutral[0]} strokeWidth={2.5} />
                    <Text style={styles.statusPillText}>Actif</Text>
                  </View>
                ) : null}
              </View>

              {child.rule ? (
                <View style={styles.ruleSummary}>
                  <View style={styles.ruleChip}>
                    <Clock size={14} color={Colors.neutral[600]} strokeWidth={2} />
                    <Text style={styles.ruleChipText}>{child.rule.daily_limit_minutes} min/jour</Text>
                  </View>
                  <View style={styles.ruleChip}>
                    <Moon size={14} color={Colors.neutral[600]} strokeWidth={2} />
                    <Text style={styles.ruleChipText}>
                      {child.rule.bedtime_start} - {child.rule.bedtime_end}
                    </Text>
                  </View>
                  {child.rule.blocked_apps.length > 0 && (
                    <View style={styles.ruleChip}>
                      <ShieldCheck size={14} color={Colors.neutral[600]} strokeWidth={2} />
                      <Text style={styles.ruleChipText}>
                        {child.rule.blocked_apps.length} à limiter
                      </Text>
                    </View>
                  )}
                </View>
              ) : (
                <Text style={styles.noRuleText}>Aucune règle configurée</Text>
              )}

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => setEditingChild(child)}
                >
                  <Settings2 size={16} color={Colors.primary[600]} strokeWidth={2} />
                  <Text style={styles.editButtonText}>
                    {child.rule ? 'Modifier les règles' : 'Créer les règles'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => handleRemoveChild(child)}
                >
                  <Trash2 size={16} color={Colors.error[600]} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Edit modal */}
      {editingChild && (
        <EditRulesModal
          child={editingChild}
          familyId={family?.id ?? ''}
          onClose={() => setEditingChild(null)}
          onSaved={() => {
            setEditingChild(null);
            loadChildren();
          }}
        />
      )}
    </ScrollView>
  );
}

interface EditModalProps {
  child: ChildItem;
  familyId: string;
  onClose: () => void;
  onSaved: () => void;
}

function EditRulesModal({ child, familyId, onClose, onSaved }: EditModalProps) {
  const [dailyLimit, setDailyLimit] = useState(
    child.rule?.daily_limit_minutes?.toString() ?? '120',
  );
  const [bedtimeStart, setBedtimeStart] = useState(child.rule?.bedtime_start ?? '21:00');
  const [bedtimeEnd, setBedtimeEnd] = useState(child.rule?.bedtime_end ?? '07:00');
  const [blockedApps, setBlockedApps] = useState<string[]>(child.rule?.blocked_apps ?? []);
  const [newApp, setNewApp] = useState('');
  const [isPaused, setIsPaused] = useState(child.rule?.is_paused ?? false);
  const [saving, setSaving] = useState(false);

  const handleAddApp = () => {
    const trimmed = newApp.trim();
    if (trimmed && !blockedApps.includes(trimmed)) {
      setBlockedApps([...blockedApps, trimmed]);
      setNewApp('');
    }
  };

  const handleRemoveApp = (app: string) => {
    setBlockedApps(blockedApps.filter((a) => a !== app));
  };

  const handleSave = async () => {
    setSaving(true);
    const limitNum = parseInt(dailyLimit, 10);
    if (isNaN(limitNum) || limitNum < 0) {
      Alert.alert('Erreur', 'Le temps quotidien doit être un nombre valide');
      setSaving(false);
      return;
    }

    try {
      await saveRule(familyId, child.profile.id, {
      daily_limit_minutes: limitNum,
      bedtime_start: bedtimeStart,
      bedtime_end: bedtimeEnd,
      blocked_apps: blockedApps,
      is_paused: isPaused,
      });
      setSaving(false);
      onSaved();
    } catch (error) {
      Alert.alert('Erreur', error instanceof Error ? error.message : 'Impossible d’enregistrer les règles.');
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Règles — {child.profile.display_name}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <X size={22} color={Colors.neutral[500]} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
            {/* Daily limit */}
            <Text style={styles.modalLabel}>Temps quotidien (minutes)</Text>
            <View style={styles.limitPresets}>
              {[30, 60, 90, 120, 180, 240].map((preset) => (
                <TouchableOpacity
                  key={preset}
                  style={[
                    styles.presetChip,
                    parseInt(dailyLimit, 10) === preset && styles.presetChipActive,
                  ]}
                  onPress={() => setDailyLimit(preset.toString())}
                >
                  <Text
                    style={[
                      styles.presetText,
                      parseInt(dailyLimit, 10) === preset && styles.presetTextActive,
                    ]}
                  >
                    {preset}m
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.modalInput}
              value={dailyLimit}
              onChangeText={setDailyLimit}
              keyboardType="numeric"
            />

            {/* Bedtime */}
            <Text style={styles.modalLabel}>Heure de coucher (début)</Text>
            <TextInput
              style={styles.modalInput}
              value={bedtimeStart}
              onChangeText={setBedtimeStart}
              placeholder="21:00"
              keyboardType="numbers-and-punctuation"
            />

            <Text style={styles.modalLabel}>Heure de coucher (fin)</Text>
            <TextInput
              style={styles.modalInput}
              value={bedtimeEnd}
              onChangeText={setBedtimeEnd}
              placeholder="07:00"
              keyboardType="numbers-and-punctuation"
            />

            {/* App watchlist: values are package IDs from the child device's authorized usage report. */}
            <Text style={styles.modalLabel}>Applications à limiter</Text>
            <Text style={styles.appHelpText}>
              Choisissez depuis le relevé de l’appareil enfant. Ces règles restent informatives : elles ne bloquent pas les applications dans cette version.
            </Text>
            {child.availableApps.length > 0 ? (
              <View style={styles.appList}>
                {child.availableApps.map((app) => {
                  const selected = blockedApps.includes(app.package_name);
                  return (
                    <TouchableOpacity
                      key={app.package_name}
                      style={[styles.appChip, selected && styles.appChipSelected]}
                      onPress={() => setBlockedApps(selected
                        ? blockedApps.filter((value) => value !== app.package_name)
                        : [...blockedApps, app.package_name])}
                    >
                      <Text style={[styles.appChipText, selected && styles.appChipTextSelected]}>
                        {app.app_name} · {app.minutes} min
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.appHelpText}>Aucun relevé d’applications reçu aujourd’hui. Vous pouvez encore ajouter un identifiant de paquet ci-dessous.</Text>
            )}
            <View style={styles.appInputRow}>
              <TextInput
                style={[styles.modalInput, { flex: 1 }]}
                value={newApp}
                onChangeText={setNewApp}
                placeholder="Identifiant de paquet Android"
                placeholderTextColor={Colors.neutral[400]}
              />
              <TouchableOpacity style={styles.addAppButton} onPress={handleAddApp}>
                <Plus size={20} color={Colors.neutral[0]} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            {blockedApps.length > 0 && (
              <View style={styles.appList}>
                {blockedApps.map((app) => (
                  <View key={app} style={styles.appChip}>
                    <Text style={styles.appChipText}>
                      {child.availableApps.find((item) => item.package_name === app)?.app_name ?? app}
                    </Text>
                    <TouchableOpacity onPress={() => handleRemoveApp(app)}>
                      <X size={14} color={Colors.neutral[500]} strokeWidth={2} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {/* Pause toggle */}
            <View style={styles.pauseRow}>
              <View style={styles.pauseInfo}>
                <Text style={styles.modalLabel}>Mettre en pause</Text>
                <Text style={styles.pauseHint}>
                  Met en pause les alertes affichées ici; aucun verrouillage système
                </Text>
              </View>
              <Switch
                value={isPaused}
                onValueChange={setIsPaused}
                trackColor={{ false: Colors.neutral[300], true: Colors.error[500] }}
                thumbColor={isPaused ? Colors.neutral[0] : Colors.neutral[0]}
              />
            </View>
          </ScrollView>

          <TouchableOpacity
            style={styles.saveButton}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={Colors.neutral[0]} />
            ) : (
              <Text style={styles.saveButtonText}>Enregistrer</Text>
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
  title: { fontSize: 24, fontWeight: '700', color: Colors.neutral[900] },
  subtitle: { fontSize: 14, color: Colors.neutral[500], marginTop: 4, marginBottom: 24, lineHeight: 20 },
  emptyCard: {
    backgroundColor: Colors.neutral[0], borderRadius: 20, padding: 32,
    alignItems: 'center', gap: 12,
  },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: Colors.neutral[700] },
  emptyText: { fontSize: 14, color: Colors.neutral[500], textAlign: 'center', lineHeight: 20 },
  emptyCode: { fontWeight: '700', color: Colors.primary[600] },
  list: { gap: 14 },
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
  ruleSummary: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  ruleChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: Colors.neutral[100], paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10,
  },
  ruleChipText: { fontSize: 12, color: Colors.neutral[600], fontWeight: '500' },
  noRuleText: { fontSize: 14, color: Colors.neutral[400], marginBottom: 14, fontStyle: 'italic' },
  actionRow: { flexDirection: 'row', gap: 10 },
  editButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.primary[50], paddingVertical: 12, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.primary[200],
  },
  editButtonText: { fontSize: 14, fontWeight: '600', color: Colors.primary[600] },
  removeButton: {
    backgroundColor: Colors.error[50], padding: 12, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.error[100],
  },
  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.neutral[0], borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, maxHeight: '90%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: Colors.neutral[900] },
  closeButton: { padding: 4 },
  modalScroll: { marginBottom: 16 },
  modalLabel: { fontSize: 14, fontWeight: '600', color: Colors.neutral[700], marginBottom: 8 },
  limitPresets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  presetChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    backgroundColor: Colors.neutral[100],
  },
  presetChipActive: { backgroundColor: Colors.primary[600] },
  presetText: { fontSize: 14, fontWeight: '500', color: Colors.neutral[600] },
  presetTextActive: { color: Colors.neutral[0] },
  modalInput: {
    borderWidth: 1.5, borderColor: Colors.neutral[200], borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: Colors.neutral[900],
    marginBottom: 16,
  },
  appInputRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  addAppButton: {
    backgroundColor: Colors.primary[600], borderRadius: 12,
    paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center',
  },
  appList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  appChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: Colors.neutral[100], paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
  },
  appChipText: { fontSize: 13, color: Colors.neutral[700] },
  appChipSelected: { backgroundColor: Colors.primary[100], borderWidth: 1, borderColor: Colors.primary[300] },
  appChipTextSelected: { color: Colors.primary[800], fontWeight: '600' },
  appHelpText: { fontSize: 12, lineHeight: 17, color: Colors.neutral[500], marginTop: -2, marginBottom: 10 },
  pauseRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: Colors.neutral[50], borderRadius: 14, padding: 16, marginBottom: 16,
  },
  pauseInfo: { flex: 1 },
  pauseHint: { fontSize: 12, color: Colors.neutral[500], marginTop: 2 },
  saveButton: {
    backgroundColor: Colors.primary[600], paddingVertical: 16, borderRadius: 14,
    alignItems: 'center',
  },
  saveButtonText: { fontSize: 17, fontWeight: '600', color: Colors.neutral[0] },
});
