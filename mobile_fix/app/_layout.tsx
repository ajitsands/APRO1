import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import storage from '../services/storage';
import { useColorScheme } from '@/components/useColorScheme';
import { AlertProvider } from '../components/AlertProvider';
import * as Notifications from 'expo-notifications';
import notificationService from '../services/notificationService';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const const_unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  initialRouteName: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const segments = useSegments();
  const router = useRouter();
  const [isAuth, setIsAuth] = useState<boolean | null>(null);

  useEffect(() => {
    checkAuth();
    notificationService.requestPermissions();

    // Listen for notification clicks
    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const { appointmentId } = response.notification.request.content.data;
      if (appointmentId) {
        router.push(`/appointment/${appointmentId}`);
      }
    });

    return () => subscription.remove();
  }, []);

  const checkAuth = async () => {
    const userId = await storage.getItem('user_id');
    setIsAuth(!!userId);
  };

  useEffect(() => {
    checkAuth(); // Re-check whenever navigation segments change
  }, [segments]);

  useEffect(() => {
    if (isAuth === null) return;

    const inAuthGroup = segments[0] === '(tabs)';

    if (!isAuth && inAuthGroup) {
      // Avoid redirecting if we just cleared the state or are in the middle of login
      router.replace('/login');
    } else if (isAuth && (segments[0] === 'login' || segments.length === 0)) {
      router.replace('/(tabs)');
    }
  }, [isAuth, segments]);

  return (
    <AlertProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="new_appointment" options={{ title: 'NEW APPOINTMENT' }} />
          <Stack.Screen name="appointment/[id]" options={{ title: 'APPOINTMENT DETAIL' }} />
        </Stack>
      </ThemeProvider>
    </AlertProvider>
  );
}
