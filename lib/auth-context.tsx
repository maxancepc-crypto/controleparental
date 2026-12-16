import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { collection, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { getRandomBytesAsync } from 'expo-crypto';
import { auth, db } from './firebase';
import { getFamily, getProfile, hasFamilyMembership } from './data';
import { Family, Profile, UserRole } from './types';

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  family: Family | null;
  loading: boolean;
  firebaseReady: boolean;
  signUp: (email: string, password: string, displayName: string, role: UserRole) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

async function createInviteCode(): Promise<string> {
  const bytes = await getRandomBytesAsync(10);
  return Array.from(bytes, (byte) => INVITE_ALPHABET[byte % INVITE_ALPHABET.length]).join('');
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfileAndFamily = useCallback(async (userId: string) => {
    let profileData = await getProfile(userId);
    if (profileData?.family_id) {
      const membershipExists = await hasFamilyMembership(profileData.family_id, userId);
      if (!membershipExists) {
        profileData = { ...profileData, family_id: null };
        const database = db;
        if (database) void updateDoc(doc(database, 'profiles', userId), { family_id: null }).catch(() => undefined);
        setFamily(null);
      } else {
        setFamily(await getFamily(profileData.family_id));
      }
    } else {
      setFamily(null);
    }
    setProfile(profileData);
  }, []);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setLoading(true);
        try {
          await loadProfileAndFamily(currentUser.uid);
        } catch {
          setProfile(null);
          setFamily(null);
        }
      } else {
        setProfile(null);
        setFamily(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, [loadProfileAndFamily]);

  const signUp = useCallback(async (
    email: string,
    password: string,
    displayName: string,
    role: UserRole,
  ): Promise<{ error: string | null }> => {
    if (!auth || !db) return { error: 'Firebase n’est pas configuré. Consultez le fichier README.' };
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const uid = credential.user.uid;
      const createdAt = new Date().toISOString();
      const batch = writeBatch(db);
      const profileRef = doc(db, 'profiles', uid);
      let familyId: string | null = null;

      if (role === 'parent') {
        const familyRef = doc(collection(db, 'families'));
        familyId = familyRef.id;
        const memberRef = doc(db, 'families', familyId, 'members', uid);
        const inviteCode = await createInviteCode();
        batch.set(familyRef, {
          id: familyId,
          name: `Famille de ${displayName}`,
          invite_code: inviteCode,
          created_by: uid,
          created_at: createdAt,
        });
        batch.set(memberRef, {
          id: uid,
          family_id: familyId,
          user_id: uid,
          role: 'parent',
          joined_by_code: '',
          created_at: createdAt,
        });
        batch.set(doc(db, 'inviteCodes', inviteCode), {
          family_id: familyId,
          created_by: uid,
          created_at: createdAt,
        });
      }

      batch.set(profileRef, {
        id: uid,
        email: credential.user.email ?? email,
        display_name: displayName,
        role,
        family_id: familyId,
        avatar_url: null,
        created_at: createdAt,
      });
      await batch.commit();
      await loadProfileAndFamily(uid);
      return { error: null };
    } catch (error) {
      return { error: firebaseErrorMessage(error) };
    }
  }, [loadProfileAndFamily]);

  const signIn = useCallback(async (
    email: string,
    password: string,
  ): Promise<{ error: string | null }> => {
    if (!auth) return { error: 'Firebase n’est pas configuré. Consultez le fichier README.' };
    try {
      await signInWithEmailAndPassword(auth, email, password);
      return { error: null };
    } catch (error) {
      return { error: firebaseErrorMessage(error) };
    }
  }, []);

  const signOut = useCallback(async () => {
    if (auth) await firebaseSignOut(auth);
    setProfile(null);
    setFamily(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfileAndFamily(user.uid);
  }, [user, loadProfileAndFamily]);

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      family,
      loading,
      firebaseReady: Boolean(auth && db),
      signUp,
      signIn,
      signOut,
      refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

function firebaseErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  const friendly: Record<string, string> = {
    'auth/email-already-in-use': 'Cette adresse email est déjà utilisée.',
    'auth/invalid-email': 'L’adresse email semble invalide.',
    'auth/invalid-credential': 'Email ou mot de passe incorrect.',
    'auth/weak-password': 'Choisissez un mot de passe d’au moins 6 caractères.',
    'auth/too-many-requests': 'Trop de tentatives. Réessayez plus tard.',
    'permission-denied': 'Firebase a refusé l’opération. Vérifiez les règles Firestore.',
  };
  if (friendly[code]) return friendly[code];
  return error instanceof Error ? error.message : 'Une erreur est survenue.';
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
