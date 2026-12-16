import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { UserRound, Users, KeyRound, LogOut, Unlink, ShieldCheck, Info, ChevronRight } from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { leaveFamily, rotateInviteCode } from '@/lib/data';
import { Colors } from '@/lib/theme';

export default function SettingsScreen() {
  const { profile, family, inviteCode, user, signOut, refreshProfile } = useAuth();
  const router = useRouter();

  const handleSignOut = () => {
    Alert.alert('Se déconnecter', 'La session Firebase sera fermée sur cet appareil.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Déconnecter', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  const handleRotateInvite = () => {
    if (!family) return;
    Alert.alert('Renouveler le code ?', 'L’ancien code sera immédiatement révoqué et le nouveau restera valable 30 jours.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Renouveler', style: 'destructive', onPress: async () => {
        try { await rotateInviteCode(family.id); await refreshProfile(); }
        catch (error) { Alert.alert('Renouvellement impossible', error instanceof Error ? error.message : 'Réessayez plus tard.'); }
      } },
    ]);
  };
  const handleLeaveFamily = () => {
    if (!family || !user) return;
    Alert.alert(
      'Dissocier ce compte ?',
      'Le lien familial et l’accès parent aux futurs rapports seront retirés. Les anciennes données restent sur Firebase selon les règles du projet.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Dissocier',
          style: 'destructive',
          onPress: async () => {
            try {
              await leaveFamily(family.id, user.uid);
              await refreshProfile();
            } catch (error) {
              Alert.alert('Dissociation impossible', error instanceof Error ? error.message : 'Réessayez plus tard.');
            }
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Réglages</Text>
      <View style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{profile?.display_name?.charAt(0).toUpperCase() ?? '?'}</Text></View>
        <Text style={styles.profileName}>{profile?.display_name ?? 'Compte'}</Text>
        <Text style={styles.profileEmail}>{profile?.email ?? user?.email}</Text>
        <View style={[styles.roleBadge, profile?.role === 'parent' ? styles.parentBadge : styles.childBadge]}>
          <UserRound size={14} color={Colors.neutral[0]} />
          <Text style={styles.roleText}>{profile?.role === 'parent' ? 'Parent' : 'Enfant'}</Text>
        </View>
      </View>

      {family ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Famille associée</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <Users size={19} color={Colors.primary[700]} />
              <View style={styles.rowContent}><Text style={styles.rowLabel}>Nom</Text><Text style={styles.rowValue}>{family.name}</Text></View>
            </View>
            {profile?.role === 'parent' ? (
              <>
              <View style={[styles.row, styles.divided]}>
                <KeyRound size={19} color={Colors.primary[700]} />
                <View style={styles.rowContent}><Text style={styles.rowLabel}>Code familial</Text><Text style={styles.code}>{inviteCode ?? 'Code expiré — faites-le tourner'}</Text><Text style={styles.rowValue}>Valable 30 jours · réservé à cet écran parent</Text></View>
              </View>
              <TouchableOpacity style={[styles.row, styles.divided]} onPress={handleRotateInvite}>
                <KeyRound size={19} color={Colors.error[600]} />
                <View style={styles.rowContent}><Text style={[styles.rowLabel, { color: Colors.error[600] }]}>Renouveler le code</Text><Text style={styles.rowValue}>Révoque immédiatement l’ancien code</Text></View><ChevronRight size={18} color={Colors.neutral[300]} />
              </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity style={[styles.row, styles.divided]} onPress={handleLeaveFamily}>
                <Unlink size={19} color={Colors.error[600]} />
                <View style={styles.rowContent}><Text style={[styles.rowLabel, { color: Colors.error[600] }]}>Dissocier de la famille</Text><Text style={styles.rowValue}>Retire le lien parent-enfant</Text></View>
                <ChevronRight size={18} color={Colors.neutral[300]} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : profile?.role === 'child' ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Famille</Text>
          <TouchableOpacity style={styles.card} onPress={() => router.push('/join-family')}>
            <View style={styles.row}><Users size={19} color={Colors.primary[700]} /><View style={styles.rowContent}><Text style={styles.rowLabel}>Rejoindre une famille</Text><Text style={styles.rowValue}>Saisis le code familial donné par ton parent</Text></View><ChevronRight size={18} color={Colors.neutral[300]} /></View>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Données et transparence</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <ShieldCheck size={19} color={Colors.primary[700]} />
            <View style={styles.rowContent}>
              <Text style={styles.rowLabel}>Suivi visible et contrôlable</Text>
              <Text style={styles.rowValue}>Android demande l’accès aux statistiques dans les réglages du système. La synchronisation se fait à la demande.</Text>
            </View>
          </View>
          <View style={[styles.row, styles.divided]}>
            <Info size={19} color={Colors.primary[700]} />
            <View style={styles.rowContent}>
              <Text style={styles.rowLabel}>Ce que l’application ne collecte pas</Text>
              <Text style={styles.rowValue}>Messages, frappes clavier, captures cachées, contenu de pages et position ne sont pas suivis.</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>À propos</Text>
        <View style={styles.card}>
          <View style={styles.row}><ShieldCheck size={19} color={Colors.primary[700]} /><View style={styles.rowContent}><Text style={styles.rowLabel}>Parental Control</Text><Text style={styles.rowValue}>MVP familial · version 0.1.0</Text></View></View>
        </View>
      </View>

      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
        <LogOut size={19} color={Colors.error[600]} /><Text style={styles.signOutText}>Se déconnecter</Text>
      </TouchableOpacity>
      <Text style={styles.footer}>Un cadre clair, sans surveillance cachée.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.neutral[50] },
  content: { padding: 20, paddingBottom: 36, maxWidth: 840, width: '100%', alignSelf: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: Colors.neutral[900], marginBottom: 18 },
  profileCard: { backgroundColor: Colors.neutral[0], borderRadius: 20, alignItems: 'center', padding: 22, marginBottom: 24, borderWidth: 1, borderColor: Colors.neutral[100] },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.primary[600], justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  avatarText: { fontSize: 26, fontWeight: '700', color: Colors.neutral[0] },
  profileName: { fontSize: 20, fontWeight: '700', color: Colors.neutral[900] },
  profileEmail: { fontSize: 13, color: Colors.neutral[500], marginTop: 3 },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginTop: 10 },
  parentBadge: { backgroundColor: Colors.primary[700] },
  childBadge: { backgroundColor: Colors.accent[600] },
  roleText: { fontSize: 12, fontWeight: '700', color: Colors.neutral[0] },
  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: Colors.neutral[500], marginBottom: 8, paddingHorizontal: 4 },
  card: { backgroundColor: Colors.neutral[0], borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: Colors.neutral[100] },
  row: { flexDirection: 'row', alignItems: 'flex-start', padding: 16, gap: 12 },
  rowContent: { flex: 1 },
  rowLabel: { fontSize: 14, fontWeight: '600', color: Colors.neutral[900] },
  rowValue: { fontSize: 12, color: Colors.neutral[500], marginTop: 3, lineHeight: 18 },
  code: { fontSize: 16, fontWeight: '700', letterSpacing: 2, color: Colors.primary[700], marginTop: 4 },
  divided: { borderTopWidth: 1, borderTopColor: Colors.neutral[100] },
  signOutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.error[50], paddingVertical: 15, borderRadius: 14, borderWidth: 1, borderColor: Colors.error[100] },
  signOutText: { fontSize: 15, fontWeight: '700', color: Colors.error[600] },
  footer: { fontSize: 12, color: Colors.neutral[400], textAlign: 'center', marginTop: 18 },
});
