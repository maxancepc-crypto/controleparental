import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Profile, Family, UserRole } from './types';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  family: Family | null;
  loading: boolean;
  signUp: (email: string, password: string, displayName: string, role: UserRole) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfileAndFamily = useCallback(async (userId: string) => {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    setProfile(profileData as Profile | null);

    if (profileData) {
      const { data: memberData } = await supabase
        .from('family_members')
        .select('family_id')
        .eq('user_id', userId)
        .maybeSingle();

      if (memberData) {
        const { data: familyData } = await supabase
          .from('families')
          .select('*')
          .eq('id', memberData.family_id)
          .maybeSingle();
        setFamily(familyData as Family | null);
      } else {
        setFamily(null);
      }
    } else {
      setFamily(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      if (!mounted) return;
      setSession(currentSession);
      if (currentSession?.user) {
        loadProfileAndFamily(currentSession.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        setLoading(true);
        (async () => {
          await loadProfileAndFamily(newSession.user.id);
          if (mounted) setLoading(false);
        })();
      } else {
        setProfile(null);
        setFamily(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadProfileAndFamily]);

  const signUp = useCallback(async (
    email: string,
    password: string,
    displayName: string,
    role: UserRole,
  ): Promise<{ error: string | null }> => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    if (!data.user) return { error: "Erreur lors de l'inscription" };

    const { error: profileError } = await supabase.from('profiles').insert({
      id: data.user.id,
      email,
      display_name: displayName,
      role,
    });

    if (profileError) return { error: profileError.message };

    // If parent, create a family
    if (role === 'parent') {
      const { data: familyData, error: familyError } = await supabase.from('families').insert({
        name: `Famille de ${displayName}`,
        created_by: data.user.id,
      }).select().single();

      if (familyError) return { error: familyError.message };

      const { error: memberError } = await supabase.from('family_members').insert({
        family_id: familyData.id,
        user_id: data.user.id,
        role: 'parent',
      });

      if (memberError) return { error: memberError.message };
    }

    return { error: null };
  }, []);

  const signIn = useCallback(async (
    email: string,
    password: string,
  ): Promise<{ error: string | null }> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setFamily(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadProfileAndFamily(session.user.id);
    }
  }, [session, loadProfileAndFamily]);

  const value: AuthContextType = {
    session,
    user: session?.user ?? null,
    profile,
    family,
    loading,
    signUp,
    signIn,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
