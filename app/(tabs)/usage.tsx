import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CalendarDays, Clock3, Download, ShieldCheck, Plus, X, Send, Smartphone, Monitor } from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { createRequest, getRule, getUsageDay, localDayKey, saveUsageDay } from '@/lib/data';
import { AppUsage, Rule, UsageDay } from '@/lib/types';
import { Colors } from '@/lib/theme';
import { getTodayUsage, hasUsageAccess, isUsageStatsAvailable, requestUsageAccess } from '@parental-control/usage-stats';

const WEEKDAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

export default function UsageScreen() {
  const { user, family } = useAuth();
  const [week, setWeek] = useState<UsageDay[]>([]);
  const [rule, setRule] = useState<Rule | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [showRequest, setShowRequest] = useState(false);

  const loadData = useCallback(async () => {
    if (!user || !family) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const dayKeys = Array.from({ length: 7 }, (_, index) => {
        const day = new Date();
        day.setDate(day.getDate() - (6 - index));
        return localDayKey(day);
      });
      const [days, currentRule] = await Promise.all([
        Promise.all(dayKeys.map((key) => getUsageDay(family.id, user.uid, key))),
        getRule(family.id, user.uid),
      ]);
      setWeek(days.map((day, index) => day ?? {
        id: dayKeys[index],
        child_id: user.uid,
        family_id: family.id,
        date: dayKeys[index],
        total_minutes: 0,
        by_package: [],
        source: 'android',
        updated_at: '',
      }));
      setRule(currentRule);
      setPermissionGranted(isUsageStatsAvailable() && hasUsageAccess());
    } finally {
      setLoading(false);
    }
  }, [user, family]);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setPermissionGranted(isUsageStatsAvailable() && hasUsageAccess());
    });
    return () => subscription.remove();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const syncAndroidUsage = async () => {
    if (!user || !family) return;
    setSyncing(true);
    try {
      const result = await getTodayUsage();
      if (!result.authorized) {
        setPermissionGranted(false);
        Alert.alert('Autorisation requise', 'Activez « accès aux données d’utilisation » dans les réglages Android, puis revenez ici.');
        return;
      }
      const apps: AppUsage[] = result.apps.map((app) => ({
        package_name: app.packageName,
        app_name: app.appName,
        minutes: app.minutes,
      }));
      await saveUsageDay(family.id, user.uid, apps);
      await loadData();
    } catch (error) {
      Alert.alert('Synchronisation impossible', error instanceof Error ? error.message : 'Réessayez dans un instant.');
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return <View style={styles.loading}><ActivityIndicator size="large" color={Colors.primary[600]} /></View>;
  }

  const today = week[week.length - 1];
  const todayMinutes = today?.total_minutes ?? 0;
  const weekMinutes = week.reduce((sum, day) => sum + day.total_minutes, 0);
  const maxMinutes = Math.max(60, ...week.map((day) => day.total_minutes));
  const hasNativeUsage = Platform.OS === 'android' && isUsageStatsAvailable();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary[600]} />}
    >
      <Text style={styles.title}>Mon temps d’écran</Text>
      <Text style={styles.subtitle}>Sur Android, le relevé est envoyé à l’ouverture, au retour et toutes les 5 minutes lorsque l’app reste ouverte. En arrière-plan, Android ne promet pas d’intervalle exact : le minimum de sa tâche standard est de 15 minutes.</Text>

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <CalendarDays size={20} color={Colors.primary[600]} />
          <Text style={styles.summaryValue}>{todayMinutes} min</Text>
          <Text style={styles.summaryLabel}>Aujourd’hui</Text>
        </View>
        <View style={styles.summaryCard}>
          <Clock3 size={20} color={Colors.accent[500]} />
          <Text style={styles.summaryValue}>{weekMinutes} min</Text>
          <Text style={styles.summaryLabel}>7 derniers jours</Text>
        </View>
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.cardTitle}>Cette semaine</Text>
        <View style={styles.chart}>
          {week.map((day, index) => {
            const date = new Date(`${day.date}T12:00:00`);
            const height = day.total_minutes > 0 ? Math.max(8, (day.total_minutes / maxMinutes) * 100) : 2;
            return (
              <View key={day.id} style={styles.chartColumn}>
                <View style={styles.barTrack}>
                  <View style={[styles.bar, { height: `${height}%`, backgroundColor: index === week.length - 1 ? Colors.primary[600] : Colors.primary[300] }]} />
                </View>
                <Text style={styles.dayLabel}>{index === week.length - 1 ? 'Auj.' : WEEKDAYS[date.getDay()]}</Text>
                <Text style={styles.dayValue}>{day.total_minutes}m</Text>
              </View>
            );
          })}
        </View>
      </View>

      {hasNativeUsage ? (
        <View style={styles.permissionCard}>
          <View style={styles.permissionHeader}>
            <Smartphone size={19} color={Colors.primary[700]} />
            <Text style={styles.permissionTitle}>Rapport Android</Text>
          </View>
          <Text style={styles.permissionText}>
            {permissionGranted
              ? 'L’accès est activé. L’application envoie le relevé toutes les 5 minutes au premier plan et tente une tâche de fond à partir de 15 minutes d’intervalle. Android peut la retarder selon la batterie, le réseau et les réglages du fabricant. Tu peux aussi actualiser maintenant.'
              : 'Android doit d’abord autoriser « accès aux données d’utilisation ». Sans cette autorisation, le relevé reste celui de la dernière synchronisation.'}
          </Text>
          <Text style={styles.privacyText}>
            Seuls les noms d’applications et leurs durées sont lus et partagés. Pas de messages, frappes clavier, captures cachées ni historique de navigation.
          </Text>
          {!permissionGranted ? (
            <TouchableOpacity style={styles.actionButton} onPress={() => void requestUsageAccess()}>
              <ShieldCheck size={18} color={Colors.neutral[0]} />
              <Text style={styles.actionButtonText}>Ouvrir les autorisations Android</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.actionButton} onPress={() => void syncAndroidUsage()} disabled={syncing}>
              {syncing ? <ActivityIndicator color={Colors.neutral[0]} /> : <Download size={18} color={Colors.neutral[0]} />}
              <Text style={styles.actionButtonText}>{syncing ? 'Synchronisation…' : 'Actualiser maintenant'}</Text>
            </TouchableOpacity>
          )}
          {today?.updated_at ? <Text style={styles.syncedAt}>Dernière synchronisation : {new Date(today.updated_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</Text> : null}
        </View>
      ) : (
        <View style={styles.platformCard}>
          <Monitor size={20} color={Colors.primary[700]} />
          <View style={styles.platformTextWrap}>
            <Text style={styles.platformTitle}>Version PC</Text>
            <Text style={styles.platformText}>Le client PC permet d’utiliser les espaces parent et enfant, mais ne mesure pas les logiciels Windows.</Text>
          </View>
        </View>
      )}

      <View style={styles.rulesCard}>
        <Text style={styles.cardTitle}>Mes repères</Text>
        {rule ? (
          <>
            <Text style={styles.ruleText}>Temps quotidien souhaité : {rule.daily_limit_minutes} min</Text>
            <Text style={styles.ruleText}>Plage calme : {rule.bedtime_start} – {rule.bedtime_end}</Text>
            {rule.blocked_apps.length > 0 ? <Text style={styles.ruleText}>Applications à limiter : {rule.blocked_apps.join(', ')}</Text> : null}
            <Text style={styles.ruleHint}>Ces repères sont informatifs : ils ne bloquent pas l’appareil dans cette version.</Text>
          </>
        ) : <Text style={styles.ruleText}>Ton parent n’a pas encore ajouté de repères.</Text>}
      </View>

      {today?.by_package?.length ? (
        <View style={styles.appsCard}>
          <Text style={styles.cardTitle}>Applications aujourd’hui</Text>
          {today.by_package.slice(0, 8).map((app) => (
            <View key={app.package_name || app.app_name} style={styles.appRow}>
              <Text style={styles.appName} numberOfLines={1}>{app.app_name}</Text>
              <Text style={styles.appMinutes}>{app.minutes} min</Text>
            </View>
          ))}
        </View>
      ) : null}

      <TouchableOpacity style={styles.requestButton} onPress={() => setShowRequest(true)}>
        <Plus size={19} color={Colors.primary[700]} />
        <Text style={styles.requestButtonText}>Demander du temps supplémentaire</Text>
      </TouchableOpacity>

      <RequestTimeModal
        visible={showRequest}
        onClose={() => setShowRequest(false)}
        onSent={async () => { setShowRequest(false); await loadData(); }}
      />
    </ScrollView>
  );
}

function RequestTimeModal({ visible, onClose, onSent }: { visible: boolean; onClose: () => void; onSent: () => void }) {
  const { user, family } = useAuth();
  const [minutes, setMinutes] = useState('30');
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!user || !family) return;
    const value = Number.parseInt(minutes, 10);
    if (!Number.isFinite(value) || value < 1 || value > 240) {
      Alert.alert('Durée invalide', 'Choisis entre 1 et 240 minutes.');
      return;
    }
    setSending(true);
    try {
      await createRequest(family.id, user.uid, value, reason);
      setMinutes('30');
      setReason('');
      await onSent();
    } catch (error) {
      Alert.alert('Envoi impossible', error instanceof Error ? error.message : 'Réessaie plus tard.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Demander du temps</Text>
            <TouchableOpacity onPress={onClose}><X size={22} color={Colors.neutral[500]} /></TouchableOpacity>
          </View>
          <Text style={styles.fieldLabel}>Minutes supplémentaires</Text>
          <View style={styles.presets}>
            {[15, 30, 45, 60].map((value) => (
              <TouchableOpacity key={value} onPress={() => setMinutes(String(value))} style={[styles.preset, Number(minutes) === value && styles.presetActive]}>
                <Text style={[styles.presetText, Number(minutes) === value && styles.presetTextActive]}>+{value}m</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput style={styles.input} keyboardType="number-pad" value={minutes} onChangeText={setMinutes} placeholder="30" />
          <Text style={styles.fieldLabel}>Pourquoi ? (facultatif)</Text>
          <TextInput style={[styles.input, styles.reasonInput]} value={reason} onChangeText={setReason} multiline placeholder="Ex. terminer mes devoirs" />
          <TouchableOpacity style={styles.actionButton} onPress={() => void send()} disabled={sending}>
            {sending ? <ActivityIndicator color={Colors.neutral[0]} /> : <Send size={18} color={Colors.neutral[0]} />}
            <Text style={styles.actionButtonText}>{sending ? 'Envoi…' : 'Envoyer la demande'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.neutral[50] },
  content: { padding: 20, paddingBottom: 36, maxWidth: 840, width: '100%', alignSelf: 'center' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.neutral[50] },
  title: { fontSize: 26, fontWeight: '700', color: Colors.neutral[900] },
  subtitle: { fontSize: 14, color: Colors.neutral[500], marginTop: 4, marginBottom: 20 },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  summaryCard: { flex: 1, backgroundColor: Colors.neutral[0], borderRadius: 18, padding: 17, alignItems: 'center', gap: 5, borderWidth: 1, borderColor: Colors.neutral[100] },
  summaryValue: { fontSize: 23, fontWeight: '700', color: Colors.neutral[900] },
  summaryLabel: { fontSize: 12, color: Colors.neutral[500] },
  chartCard: { backgroundColor: Colors.neutral[0], borderRadius: 18, padding: 20, marginBottom: 14, borderWidth: 1, borderColor: Colors.neutral[100] },
  cardTitle: { fontSize: 16, fontWeight: '700', color: Colors.neutral[800], marginBottom: 14 },
  chart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 150, gap: 6 },
  chartColumn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  barTrack: { width: '72%', height: 102, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: Colors.neutral[50], borderRadius: 7, overflow: 'hidden' },
  bar: { width: '100%', borderRadius: 7 },
  dayLabel: { fontSize: 11, color: Colors.neutral[500] },
  dayValue: { fontSize: 10, color: Colors.neutral[400] },
  permissionCard: { backgroundColor: Colors.primary[50], borderRadius: 18, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: Colors.primary[100] },
  permissionHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8 },
  permissionTitle: { fontSize: 16, fontWeight: '700', color: Colors.primary[800] },
  permissionText: { fontSize: 13, color: Colors.neutral[700], lineHeight: 19 },
  privacyText: { fontSize: 12, color: Colors.neutral[600], lineHeight: 17, marginTop: 8, marginBottom: 14 },
  actionButton: { minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, backgroundColor: Colors.primary[700], borderRadius: 13, paddingHorizontal: 16, paddingVertical: 12 },
  actionButtonText: { color: Colors.neutral[0], fontSize: 14, fontWeight: '700' },
  syncedAt: { fontSize: 11, color: Colors.neutral[500], marginTop: 9, textAlign: 'center' },
  platformCard: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: Colors.neutral[0], borderRadius: 18, padding: 17, marginBottom: 14, borderWidth: 1, borderColor: Colors.neutral[100] },
  platformTextWrap: { flex: 1 },
  platformTitle: { fontSize: 15, fontWeight: '700', color: Colors.neutral[800], marginBottom: 3 },
  platformText: { fontSize: 13, color: Colors.neutral[600], lineHeight: 19 },
  rulesCard: { backgroundColor: Colors.neutral[0], borderRadius: 18, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: Colors.neutral[100] },
  ruleText: { fontSize: 14, color: Colors.neutral[700], lineHeight: 21, marginBottom: 5 },
  ruleHint: { fontSize: 12, color: Colors.neutral[500], lineHeight: 18, marginTop: 5 },
  appsCard: { backgroundColor: Colors.neutral[0], borderRadius: 18, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: Colors.neutral[100] },
  appRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: Colors.neutral[100], gap: 12 },
  appName: { flex: 1, fontSize: 14, color: Colors.neutral[800] },
  appMinutes: { fontSize: 13, fontWeight: '600', color: Colors.primary[700] },
  requestButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.neutral[0], borderRadius: 14, padding: 14, borderWidth: 1, borderColor: Colors.primary[200], marginTop: 3 },
  requestButtonText: { fontSize: 14, fontWeight: '700', color: Colors.primary[700] },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,24,17,0.45)' },
  modal: { backgroundColor: Colors.neutral[0], borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxWidth: 640, width: '100%', alignSelf: 'center' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: Colors.neutral[900] },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: Colors.neutral[700], marginBottom: 8 },
  presets: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  preset: { flex: 1, backgroundColor: Colors.neutral[100], borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  presetActive: { backgroundColor: Colors.primary[700] },
  presetText: { fontSize: 13, fontWeight: '600', color: Colors.neutral[700] },
  presetTextActive: { color: Colors.neutral[0] },
  input: { borderWidth: 1, borderColor: Colors.neutral[200], borderRadius: 12, padding: 12, fontSize: 15, color: Colors.neutral[900], marginBottom: 16 },
  reasonInput: { minHeight: 70, textAlignVertical: 'top' },
});
