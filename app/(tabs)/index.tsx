import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Users, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { Colors } from '@/lib/theme';
import { useRouter } from 'expo-router';
import ChildDashboard from '@/components/ChildDashboard';
import ParentDashboard from '@/components/ParentDashboard';

export default function HomeScreen() {
  const { profile, family, loading } = useAuth();
  if (loading) {
    return <View style={styles.loading}><ActivityIndicator size="large" color={Colors.primary[600]} /></View>;
  }
  if (!profile) {
    return (
      <View style={styles.loading}>
        <ShieldCheck size={34} color={Colors.primary[600]} />
        <Text style={styles.message}>Profil familial indisponible. Déconnectez-vous puis reconnectez-vous.</Text>
      </View>
    );
  }
  if (profile.role === 'child' && !family) return <ChildNoFamily />;
  return profile.role === 'parent' ? <ParentDashboard /> : <ChildDashboard />;
}

function ChildNoFamily() {
  const router = useRouter();
  return (
    <View style={styles.noFamilyContainer}>
      <View style={styles.noFamilyIcon}><Users size={46} color={Colors.primary[600]} strokeWidth={1.5} /></View>
      <Text style={styles.noFamilyTitle}>Aucune famille liée</Text>
      <Text style={styles.message}>
        Demande le code familial à ton parent. Le lien est visible et peut être retiré dans les réglages.
      </Text>
      <TouchableOpacity style={styles.button} onPress={() => router.push('/join-family')}>
        <Text style={styles.buttonText}>Saisir le code familial</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.neutral[50], padding: 28, gap: 14 },
  noFamilyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.neutral[50], padding: 32 },
  noFamilyIcon: { width: 88, height: 88, borderRadius: 44, backgroundColor: Colors.primary[50], justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  noFamilyTitle: { fontSize: 22, fontWeight: '700', color: Colors.neutral[800], marginBottom: 8 },
  message: { fontSize: 14, color: Colors.neutral[500], textAlign: 'center', lineHeight: 21, maxWidth: 460 },
  button: { backgroundColor: Colors.primary[600], paddingHorizontal: 26, paddingVertical: 14, borderRadius: 14, marginTop: 22 },
  buttonText: { fontSize: 16, fontWeight: '600', color: Colors.neutral[0] },
});
