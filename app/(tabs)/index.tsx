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
  Moon,
  Pause,
  Play,
  Users,
  ShieldCheck,
  Bell,
  AlertTriangle,
} from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/lib/theme';
import { Profile, Rule, FamilyMember, UsageSession, ExtensionRequest } from '@/lib/types';
import { useRouter } from 'expo-router';
import ChildDashboard from '@/components/ChildDashboard';
import ParentDashboard from '@/components/ParentDashboard';

export default function HomeScreen() {
  const { profile, family, loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[600]} />
      </View>
    );
  }

  // Child without family → redirect to join
  if (profile?.role === 'child' && !family) {
    return <ChildNoFamily />;
  }

  if (profile?.role === 'parent') {
    return <ParentDashboard />;
  }

  return <ChildDashboard />;
}

function ChildNoFamily() {
  const router = useRouter();
  return (
    <View style={styles.noFamilyContainer}>
      <View style={styles.noFamilyIcon}>
        <Users size={48} color={Colors.primary[600]} strokeWidth={1.5} />
      </View>
      <Text style={styles.noFamilyTitle}>Aucune famille</Text>
      <Text style={styles.noFamilyText}>
        Vous n'avez pas encore rejoint de famille. Demandez le code d'invitation à votre parent.
      </Text>
      <TouchableOpacity
        style={styles.noFamilyButton}
        onPress={() => router.push('/join-family')}
      >
        <Text style={styles.noFamilyButtonText}>Rejoindre ma famille</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.neutral[50],
  },
  noFamilyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.neutral[50],
    padding: 32,
  },
  noFamilyIcon: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: Colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  noFamilyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.neutral[800],
    marginBottom: 8,
  },
  noFamilyText: {
    fontSize: 15,
    color: Colors.neutral[500],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  noFamilyButton: {
    backgroundColor: Colors.primary[600],
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 14,
  },
  noFamilyButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.neutral[0],
  },
});
