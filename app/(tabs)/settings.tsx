import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import {
  User,
  Bell,
  Shield,
  LogOut,
  ChevronRight,
  Info,
  KeyRound,
  Users,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { Colors } from '@/lib/theme';
import { useRouter } from 'expo-router';

export default function SettingsScreen() {
  const { profile, family, signOut } = useAuth();
  const router = useRouter();

  const handleSignOut = () => {
    Alert.alert('Déconnexion', 'Voulez-vous vraiment vous déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Déconnecter', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile header */}
      <View style={styles.profileHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {profile?.display_name.charAt(0).toUpperCase() ?? '?'}
          </Text>
        </View>
        <Text style={styles.profileName}>{profile?.display_name}</Text>
        <Text style={styles.profileEmail}>{profile?.email}</Text>
        <View style={[styles.roleBadge, profile?.role === 'parent' ? styles.roleParent : styles.roleChild]}>
          <User size={14} color={Colors.neutral[0]} strokeWidth={2} />
          <Text style={styles.roleBadgeText}>
            {profile?.role === 'parent' ? 'Parent' : 'Enfant'}
          </Text>
        </View>
      </View>

      {/* Family section */}
      {family && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Famille</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <Users size={20} color={Colors.primary[600]} strokeWidth={2} />
              <View style={styles.rowContent}>
                <Text style={styles.rowLabel}>Nom de la famille</Text>
                <Text style={styles.rowValue}>{family.name}</Text>
              </View>
            </View>
            <View style={styles.divider} />
            <View style={styles.row}>
              <KeyRound size={20} color={Colors.primary[600]} strokeWidth={2} />
              <View style={styles.rowContent}>
                <Text style={styles.rowLabel}>Code d'invitation</Text>
                <Text style={styles.rowCode}>{family.invite_code}</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Join family (child without family) */}
      {!family && profile?.role === 'child' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Famille</Text>
          <TouchableOpacity
            style={styles.card}
            onPress={() => router.push('/join-family')}
          >
            <View style={styles.row}>
              <Users size={20} color={Colors.primary[600]} strokeWidth={2} />
              <View style={styles.rowContent}>
                <Text style={styles.rowLabel}>Rejoindre une famille</Text>
                <Text style={styles.rowValue}>Entrez le code d'invitation</Text>
              </View>
              <ChevronRight size={20} color={Colors.neutral[300]} strokeWidth={2} />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Preferences */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Préférences</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Bell size={20} color={Colors.neutral[600]} strokeWidth={2} />
            <View style={styles.rowContent}>
              <Text style={styles.rowLabel}>Notifications</Text>
              <Text style={styles.rowValue}>Alertes de temps et demandes</Text>
            </View>
            <ChevronRight size={20} color={Colors.neutral[300]} strokeWidth={2} />
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Shield size={20} color={Colors.neutral[600]} strokeWidth={2} />
            <View style={styles.rowContent}>
              <Text style={styles.rowLabel}>Confidentialité</Text>
              <Text style={styles.rowValue}>Données et sécurité</Text>
            </View>
            <ChevronRight size={20} color={Colors.neutral[300]} strokeWidth={2} />
          </View>
        </View>
      </View>

      {/* About */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>À propos</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Info size={20} color={Colors.neutral[600]} strokeWidth={2} />
            <View style={styles.rowContent}>
              <Text style={styles.rowLabel}>SafeGuard</Text>
              <Text style={styles.rowValue}>Version 1.0.0</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Sign out */}
      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
        <LogOut size={20} color={Colors.error[600]} strokeWidth={2} />
        <Text style={styles.signOutText}>Se déconnecter</Text>
      </TouchableOpacity>

      <Text style={styles.footer}>SafeGuard — Contrôle parental</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.neutral[50] },
  content: { padding: 20, paddingBottom: 32 },
  profileHeader: { alignItems: 'center', marginBottom: 32, paddingTop: 20 },
  avatar: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.primary[600],
    justifyContent: 'center', alignItems: 'center', marginBottom: 14,
  },
  avatarText: { fontSize: 32, fontWeight: '700', color: Colors.neutral[0] },
  profileName: { fontSize: 22, fontWeight: '700', color: Colors.neutral[900] },
  profileEmail: { fontSize: 14, color: Colors.neutral[400], marginTop: 4 },
  roleBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, marginTop: 12,
  },
  roleParent: { backgroundColor: Colors.primary[600] },
  roleChild: { backgroundColor: Colors.accent[500] },
  roleBadgeText: { fontSize: 13, fontWeight: '600', color: Colors.neutral[0] },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 14, fontWeight: '600', color: Colors.neutral[500], marginBottom: 8, paddingHorizontal: 4 },
  card: {
    backgroundColor: Colors.neutral[0], borderRadius: 16, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06,
    shadowRadius: 8, elevation: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
  rowContent: { flex: 1 },
  rowLabel: { fontSize: 15, fontWeight: '500', color: Colors.neutral[900] },
  rowValue: { fontSize: 13, color: Colors.neutral[400], marginTop: 2 },
  rowCode: { fontSize: 18, fontWeight: '700', color: Colors.primary[600], letterSpacing: 2, marginTop: 2 },
  divider: { height: 1, backgroundColor: Colors.neutral[100], marginLeft: 50 },
  signOutButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: Colors.error[50], paddingVertical: 16, borderRadius: 14,
    borderWidth: 1, borderColor: Colors.error[100], marginTop: 8,
  },
  signOutText: { fontSize: 16, fontWeight: '600', color: Colors.error[600] },
  footer: { fontSize: 13, color: Colors.neutral[400], textAlign: 'center', marginTop: 24 },
});
