import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { NotificationProvider } from '@/context/NotificationContext';
import { AppThemeProvider, useAppTheme } from '@/context/ThemeContext';
import { AnimatedSplashOverlay } from '@/components/AnimatedSplashOverlay';
import { AppDialogHost } from '@/components/AppDialog';
import { GlobalRealtimeOverlay } from '@/components/GlobalRealtimeOverlay';
import { initSoundEngine } from '@/services/sound';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      initSoundEngine();
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <AppThemeProvider>
      <AuthProvider>
        <NotificationProvider>
          <RootLayoutNav />
        </NotificationProvider>
      </AuthProvider>
    </AppThemeProvider>
  );
}

function RootLayoutNav() {
  const { user } = useAuth();
  const { isDark, colors, splashVisible, dismissSplash } = useAppTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const inLogin = segments[0] === 'login';
    if (!user && !inLogin) {
      router.replace('/login');
    } else if (user && inLogin) {
      router.replace('/(tabs)');
    }
  }, [user, segments]);

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.headerBg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800', fontSize: 18, color: colors.text },
        }}
      >
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="group/[id]" options={{ title: 'Chi tiết nhóm', headerBackTitle: 'Nhóm' }} />
        <Stack.Screen name="group/event/[eventId]" options={{ title: 'Chi tiết cuộc vui', headerBackTitle: 'Quay lại' }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Thanh toán VietQR' }} />
      </Stack>
      <GlobalRealtimeOverlay />
      <AppDialogHost />
      <AnimatedSplashOverlay visible={splashVisible} onDone={dismissSplash} />
    </ThemeProvider>
  );
}
