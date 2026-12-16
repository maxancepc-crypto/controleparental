import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Shield, User, Baby, Mail, Lock, Eye, EyeOff, ChevronRight } from 'lucide-react-native';
import { useAuth } from '@/lib/auth-context';
import { Colors } from '@/lib/theme';
import { UserRole } from '@/lib/types';

type Mode = 'signin' | 'signup';

export default function AuthScreen() {
  const { signIn, signUp, firebaseReady } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [role, setRole] = useState<UserRole>('parent');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError('Veuillez remplir tous les champs');
      return;
    }
    if (mode === 'signup' && !displayName.trim()) {
      setError('Veuillez entrer un nom');
      return;
    }
    if (password.length < 6) {
      setError('Le mot de passe doit faire au moins 6 caractères');
      return;
    }

    setBusy(true);
    const result =
      mode === 'signin'
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password, displayName.trim(), role);
    setBusy(false);

    if (result.error) {
      setError(result.error);
    }
  };

  return (
    <LinearGradient
      colors={[Colors.primary[900], Colors.primary[700], Colors.primary[500]]}
      style={styles.container}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Logo */}
          <View style={styles.logoContainer}>
            <View style={styles.logoCircle}>
              <Shield size={40} color={Colors.neutral[0]} strokeWidth={2} />
            </View>
            <Text style={styles.appName}>Parental Control</Text>
            <Text style={styles.tagline}>Des règles claires, en famille</Text>
          </View>

          {/* Card */}
          <View style={styles.card}>
            {/* Mode tabs */}
            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tab, mode === 'signin' && styles.tabActive]}
                onPress={() => { setMode('signin'); setError(null); }}
              >
                <Text style={[styles.tabText, mode === 'signin' && styles.tabTextActive]}>
                  Connexion
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tab, mode === 'signup' && styles.tabActive]}
                onPress={() => { setMode('signup'); setError(null); }}
              >
                <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
                  Inscription
                </Text>
              </TouchableOpacity>
            </View>

            {/* Role selector (signup only) */}
            {mode === 'signup' && (
              <View style={styles.roleContainer}>
                <Text style={styles.label}>Je suis un...</Text>
                <View style={styles.roleRow}>
                  <TouchableOpacity
                    style={[styles.roleCard, role === 'parent' && styles.roleCardActive]}
                    onPress={() => setRole('parent')}
                  >
                    <User
                      size={28}
                      color={role === 'parent' ? Colors.neutral[0] : Colors.primary[600]}
                      strokeWidth={2}
                    />
                    <Text style={[styles.roleText, role === 'parent' && styles.roleTextActive]}>
                      Parent
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.roleCard, role === 'child' && styles.roleCardActive]}
                    onPress={() => setRole('child')}
                  >
                    <Baby
                      size={28}
                      color={role === 'child' ? Colors.neutral[0] : Colors.primary[600]}
                      strokeWidth={2}
                    />
                    <Text style={[styles.roleText, role === 'child' && styles.roleTextActive]}>
                      Enfant
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Form fields */}
            {mode === 'signup' && (
              <View style={styles.inputContainer}>
                <Text style={styles.label}>Nom d'affichage</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    placeholder="Ex: Marie"
                    placeholderTextColor={Colors.neutral[400]}
                    value={displayName}
                    onChangeText={setDisplayName}
                    autoCapitalize="words"
                  />
                </View>
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Email</Text>
              <View style={styles.inputRow}>
                <Mail size={20} color={Colors.neutral[400]} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="exemple@email.com"
                  placeholderTextColor={Colors.neutral[400]}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Mot de passe</Text>
              <View style={styles.inputRow}>
                <Lock size={20} color={Colors.neutral[400]} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor={Colors.neutral[400]}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  {showPassword ? (
                    <EyeOff size={20} color={Colors.neutral[400]} />
                  ) : (
                    <Eye size={20} color={Colors.neutral[400]} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {!firebaseReady && (
              <View style={styles.configNotice}>
                <Text style={styles.configNoticeText}>
                  Firebase n’est pas configuré. Copiez .env.example en .env.local, renseignez votre projet Firebase puis relancez l’application.
                </Text>
              </View>
            )}

            {/* Error */}
            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Submit */}
            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleSubmit}
              disabled={busy || !firebaseReady}
            >
              {busy ? (
                <ActivityIndicator color={Colors.neutral[0]} />
              ) : (
                <>
                  <Text style={styles.submitText}>
                    {mode === 'signin' ? 'Se connecter' : "S'inscrire"}
                  </Text>
                  <ChevronRight size={20} color={Colors.neutral[0]} strokeWidth={2} />
                </>
              )}
            </TouchableOpacity>

            {mode === 'signup' && role === 'child' && (
              <Text style={styles.hint}>
                Vous aurez besoin du code d'invitation de votre famille après l'inscription.
              </Text>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    paddingVertical: 40,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  appName: {
    fontSize: 32,
    fontWeight: '700',
    color: Colors.neutral[0],
    marginBottom: 4,
  },
  tagline: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.7)',
  },
  card: {
    backgroundColor: Colors.neutral[0],
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.neutral[100],
    borderRadius: 12,
    padding: 4,
    marginBottom: 24,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: Colors.neutral[0],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontSize: 15,
    fontWeight: '500',
    color: Colors.neutral[500],
  },
  tabTextActive: {
    color: Colors.primary[700],
  },
  roleContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.neutral[700],
    marginBottom: 8,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 12,
  },
  roleCard: {
    flex: 1,
    paddingVertical: 20,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.neutral[200],
    alignItems: 'center',
    gap: 8,
  },
  roleCardActive: {
    borderColor: Colors.primary[600],
    backgroundColor: Colors.primary[600],
  },
  roleText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primary[600],
  },
  roleTextActive: {
    color: Colors.neutral[0],
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.neutral[200],
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 2,
    gap: 10,
  },
  inputIcon: {
    marginRight: 4,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: Colors.neutral[900],
  },
  errorBox: {
    backgroundColor: Colors.error[50],
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.error[100],
  },
  configNotice: {
    backgroundColor: Colors.warning[50],
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.warning[100],
  },
  configNoticeText: {
    fontSize: 13,
    color: Colors.neutral[700],
    textAlign: 'center',
    lineHeight: 19,
  },
  errorText: {
    fontSize: 14,
    color: Colors.error[700],
    textAlign: 'center',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary[600],
    paddingVertical: 16,
    borderRadius: 14,
  },
  submitText: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.neutral[0],
  },
  hint: {
    fontSize: 13,
    color: Colors.neutral[500],
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 20,
  },
});
