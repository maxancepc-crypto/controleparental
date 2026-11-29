import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Shield, KeyRound, ArrowRight } from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/lib/theme';

export default function JoinFamilyScreen() {
  const { user, refreshProfile } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async () => {
    setError(null);
    if (!code.trim()) {
      setError('Veuillez entrer le code d\'invitation');
      return;
    }
    if (!user) return;

    setBusy(true);
    try {
      const { data: family, error: rpcError } = await supabase
        .rpc('get_family_by_invite_code', { p_code: code.trim().toUpperCase() });

      if (rpcError) throw rpcError;
      if (!family || family.length === 0) {
        setError('Code d\'invitation invalide');
        setBusy(false);
        return;
      }

      const familyData = family[0];

      const { error: memberError } = await supabase.from('family_members').insert({
        family_id: familyData.id,
        user_id: user.id,
        role: 'child',
      });

      if (memberError) {
        if (memberError.code === '23505') {
          setError('Vous êtes déjà membre de cette famille');
        } else {
          throw memberError;
        }
        setBusy(false);
        return;
      }

      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue');
    }
    setBusy(false);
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
              placeholder="Code à 6 caractères"
              placeholderTextColor={Colors.neutral[400]}
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase())}
              autoCapitalize="characters"
              maxLength={6}
              autoCorrect={false}
            />
          </View>

          {error && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity
            style={styles.button}
            onPress={handleJoin}
            disabled={busy}
          >
            <Text style={styles.buttonText}>Rejoindre la famille</Text>
            <ArrowRight size={20} color={Colors.neutral[0]} strokeWidth={2} />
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
  buttonText: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.neutral[0],
  },
});
