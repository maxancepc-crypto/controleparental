import { useEffect } from 'react';
import { Stack, useRouter, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppState, Platform, View, ActivityIndicator, StyleSheet } from 'react-native';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import '@/lib/background-sync';
import { configureBackgroundUsageSync } from '@/lib/background-sync';
import { hasUsageAccess } from '@parental-control/usage-stats';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';
import { Colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

function AppContent() {
  useFrameworkReady();
  const { user, profile, family, loading } = useAuth();
  const router = useRouter();
  const navigationState = useRootNavigationState();

  const [fontsLoaded, fontError] = useFonts({
    'Inter-Regular': Inter_400Regular,
    'Inter-Medium': Inter_500Medium,
    'Inter-SemiBold': Inter_600SemiBold,
    'Inter-Bold': Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);

  useEffect(() => {
    const isEligibleChild = Platform.OS === 'android'
      && profile?.role === 'child'
      && Boolean(family?.id);
    void configureBackgroundUsageSync(isEligibleChild && hasUsageAccess());
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void configureBackgroundUsageSync(isEligibleChild && hasUsageAccess());
    });
    return () => subscription.remove();
  }, [user?.uid, profile?.role, family?.id]);

  useEffect(() => {
    if (!navigationState?.key || loading) return;
    router.replace(user ? '/(tabs)' : '/auth');
  }, [user, loading, navigationState?.key]);

  if (!fontsLoaded && !fontError) return null;
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[600]} />
      </View>
    );
  }

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="auth" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="join-family" />
        <Stack.Screen name="+not-found" />
      </Stack>
      <StatusBar style="auto" />
    </>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.neutral[50],
  },
});

export default function RootLayout() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
