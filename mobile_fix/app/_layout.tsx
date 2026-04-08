import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { View, Image } from 'react-native';
import api from '../services/api';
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
  const [branding, setBranding] = useState<{ 
    logo_url: string; 
    product_name: string;
    primary_color: string;
    secondary_color: string;
    header_text_color: string;
  } | null>(null);

  const [isAuth, setIsAuth] = useState<boolean | null>(null);

  useEffect(() => {
    checkAuth();
    fetchBranding();
    notificationService.requestPermissions();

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

  const fetchBranding = async () => {
    try {
      const response = await api.get('/get_settings.php');
      if (response.data.status === 'success') {
        setBranding(response.data.data);
      }
    } catch (e) {
      console.error('Branding error', e);
    }
  };

  const BrandingLogo = () => (
    <View style={{ paddingLeft: 15 }}>
      {branding?.logo_url ? (
        <Image 
          source={{ uri: branding.logo_url }} 
          style={{ height: 28, width: 80, resizeMode: 'contain' }} 
        />
      ) : (
        <FontAwesome name="shield" size={24} color={branding?.header_text_color || "#ffffff"} />
      )}
    </View>
  );

  useEffect(() => {
    if (isAuth === null) return;
    const inAuthGroup = segments[0] === '(tabs)';
    if (!isAuth && inAuthGroup) {
      router.replace('/login');
    } else if (isAuth && (segments[0] === 'login' || segments.length === 0)) {
      router.replace('/(tabs)');
    }
  }, [isAuth, segments]);

  return (
    <AlertProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack
          screenOptions={{
            headerTitleAlign: 'center',
            headerTitleStyle: { fontWeight: 'bold', fontSize: 16 },
            headerStyle: {
              backgroundColor: branding?.primary_color || '#4a69bd',
            },
            headerTintColor: branding?.header_text_color || '#ffffff',
            headerLeft: () => <BrandingLogo />,
            headerBackVisible: false,
          }}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen 
            name="new_appointment" 
            options={{ 
              title: 'NEW APPOINTMENT',
            }} 
          />
          <Stack.Screen name="appointment/[id]" options={{ title: 'APPOINTMENT DETAIL' }} />
        </Stack>
      </ThemeProvider>
    </AlertProvider>
  );
}
