import React, { useState, useEffect } from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Link, Tabs } from 'expo-router';
import { Pressable, Image, View, Text } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import api from '../../services/api';

// You can explore the built-in icon families and icons on the web at https://icons.expo.fyi/
function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>['name'];
  color: string;
}) {
  return <FontAwesome size={28} style={{ marginBottom: -3 }} {...props} />;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const [branding, setBranding] = useState<{ 
    logo_url: string; 
    product_name: string;
    primary_color: string;
    secondary_color: string;
    header_text_color: string;
  } | null>(null);

  useEffect(() => {
    fetchBranding();
  }, []);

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

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: branding?.primary_color || Colors[colorScheme ?? 'light'].tint,
        headerShown: useClientOnlyValue(false, true),
        headerLeft: () => <BrandingLogo />,
        headerTitleAlign: 'center',
        headerTitleStyle: { fontWeight: 'bold', fontSize: 16, letterSpacing: 0.5 },
        headerStyle: {
          backgroundColor: branding?.primary_color || '#4a69bd',
        },
        headerTintColor: branding?.header_text_color || '#ffffff',
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'HOME',
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
        }}
      />
      <Tabs.Screen
        name="appointments"
        options={{
          title: 'APPOINTMENTS',
          tabBarIcon: ({ color }) => <TabBarIcon name="calendar-check-o" color={color} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: 'ATTENDANCE CHART',
          tabBarIcon: ({ color }) => <TabBarIcon name="bar-chart" color={color} />,
        }}
      />
      <Tabs.Screen
        name="two"
        options={{
          href: null, // Hide placeholders
        }}
      />
    </Tabs>
  );
}
