import React, { useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Shield, KeyRound, ArrowRight } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth-context';
import { joinFamily } from '@/lib/data';
import { Colors } from '@/lib/theme';

export default function JoinFamilyScreen() {
  const { user, refreshProfile } = useAuth();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async () => {
    setError(null);
    const normalizedCode = normalizeInviteCode(code);
    if (!/^[A-HJ-NP-Z2-9]{16}$/.test(normalizedCode)) {
      setError('Entrez le code familial complet de 16 caractères (lettres et chiffres affichés par le parent).');
      return;
    }
    if (!user) {
      setError('Connectez-vous d’abord avec le compte enfant à associer.');
      return;
    }

    setBusy(true);
    let joined = false;
    try {
      await joinFamily(user.uid, normalizedCode);
      await refreshProfile();
      joined = true;
    } catch (err) {
      setError(joinErrorMessage(err));
    } finally {
      setBusy(false);
    }
    if (joined) router.replace('/(tabs)');
  };

  return (
    <LinearGradient
      colors={[Colors.primary[900], Colors.primary[700]]}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.iconCircle}>
          <Shield size={48} color={Colors.neutral[0]} strokeWidth={2} />
        </View>
        <Text style={styles.title}>Rejoindre votre famille</Text>
        <Text style={styles.subtitle}>
          Demandez le code d'invitation à votre parent pour rejoindre votre famille et profiter
          de la synchronisation.
        </Text>

        <View style={styles.card}>
          <View style={styles.inputRow}>
            <KeyRound size={22} color={Colors.neutral[400]} />
            <TextInput
              style={styles.input}
              placeholder="Code familial (16 caractères)"
              placeholderTextColor={Colors.neutral[400]}
              value={code}
              onChangeText={(t) => setCode(normalizeInviteCode(t))}
              autoCapitalize="characters"
              maxLength={24}
              autoCorrect={false}
            />
          </View>

          {error && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity
            style={[styles.button, busy && styles.buttonDisabled]}
            onPress={handleJoin}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy, busy }}
          >
            {busy ? (
              <>
                <ActivityIndicator size="small" color={Colors.neutral[0]} />
                <Text style={styles.buttonText}>Association en cours…</Text>
              </>
            ) : (
              <>
                <Text style={styles.buttonText}>Rejoindre la famille</Text>
                <ArrowRight size={20} color={Colors.neutral[0]} strokeWidth={2} />
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  iconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: Colors.neutral[0],
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  card: {
    backgroundColor: Colors.neutral[0],
    borderRadius: 24,
    padding: 24,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.neutral[200],
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 4,
    gap: 12,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 18,
    fontWeight: '600',
    color: Colors.neutral[900],
    letterSpacing: 2,
  },
  errorText: {
    fontSize: 14,
    color: Colors.error[600],
    textAlign: 'center',
    marginBottom: 16,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary[600],
    paddingVertical: 16,
    borderRadius: 14,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.neutral[0],
  },
});

function normalizeInviteCode(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, '');
}

function joinErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error
    ? String(error.code).replace(/^firestore\//, '')
    : '';
  if (code === 'permission-denied') {
    return 'Firebase a refusé l’association. Vérifiez que le code est encore valide et que les règles Firestore sont à jour.';
  }
  if (['unavailable', 'deadline-exceeded', 'network-request-failed'].includes(code)) {
    return 'Connexion indisponible. Vérifiez Internet puis réessayez.';
  }
  return error instanceof Error ? error.message : 'L’association a échoué. Réessayez.';
}
