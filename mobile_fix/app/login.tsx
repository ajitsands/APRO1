import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, ActivityIndicator, Image, KeyboardAvoidingView, ScrollView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import storage from '../services/storage';
import api from '../services/api';
import DoodleBackground from '../components/DoodleBackground';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAlert } from '../components/AlertProvider';
import * as Linking from 'expo-linking';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState<{ logo_url: string; product_name: string } | null>(null);
  const router = useRouter();
  const { showAlert } = useAlert();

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

  const handleLogin = async () => {
    if (!email || !password) {
      showAlert({ title: 'Input Required', message: 'Please enter both your email and password to proceed.', type: 'error' });
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/login.php', `email=${email}&password=${password}`);
      if (response.data.status === 'success') {
        const user = response.data.data;
        await storage.setItem('user_id', user.id.toString());
        await storage.setItem('user_name', user.name);
        await storage.setItem('role', user.role);
        await storage.setItem('can_manual_capture', user.can_manual_capture.toString());
        router.replace('/(tabs)');
      } else {
        showAlert({ title: 'Login Failed', message: response.data.message || 'The credentials you entered are incorrect.', type: 'error' });
      }
    } catch (error) {
      showAlert({ title: 'Connection Error', message: 'Could not connect to the server. Please check your internet connection.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
    >
      <DoodleBackground />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.logoContainer}>
          <Image 
            source={branding?.logo_url ? { uri: branding.logo_url } : require('../assets/images/icon.png')} 
            style={styles.logoImage} 
            resizeMode="contain"
          />
          <Text style={styles.logoText}>ATTENDANCE PRO</Text>
          <Text style={styles.subtext}>Smart Tracking Solution</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Email Address</Text>
          <TextInput 
            style={styles.input} 
            placeholder="email@example.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <Text style={styles.label}>Password</Text>
          <TextInput 
            style={styles.input} 
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity 
            style={styles.loginBtnContainer} 
            onPress={handleLogin}
            disabled={loading}
          >
            <LinearGradient
              colors={['#4a69bd', '#6a89cc']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.loginBtn}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <View style={styles.btnContent}>
                  <MaterialIcons name="login" size={22} color="white" style={{ marginRight: 10 }} />
                  <Text style={styles.loginBtnText}>Secure Login</Text>
                </View>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <TouchableOpacity 
          style={styles.footerContainer} 
          onPress={() => Linking.openURL('https://sandslab.com')}
        >
          <Text style={styles.footerText}>Powered by </Text>
          <Text style={[styles.footerText, { fontWeight: 'bold', color: '#4a69bd' }]}>SaNDS Lab</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 30, justifyContent: 'center' },
  logoContainer: { alignItems: 'center', marginBottom: 50, marginTop: 40 },
  logoImage: { width: 120, height: 120, marginBottom: 20 },
  logoText: { fontSize: 32, fontWeight: 'bold', color: '#4a69bd' },
  subtext: { color: '#7f8c8d' },
  form: { width: '100%', marginBottom: 40 },
  label: { fontSize: 16, fontWeight: '500', marginBottom: 8, color: '#2f3640' },
  input: { 
    backgroundColor: '#f5f6fa', 
    padding: 15, 
    borderRadius: 10, 
    fontSize: 16, 
    marginBottom: 20,
    borderWidth: 1, borderColor: '#dcdde1'
  },
  loginBtnContainer: { 
    marginTop: 25,
    shadowColor: '#4a69bd', 
    shadowOffset: { width: 0, height: 6 }, 
    shadowOpacity: 0.35, 
    shadowRadius: 12, 
    elevation: 8 
  },
  loginBtn: { 
    paddingHorizontal: 20,
    paddingVertical: 18, 
    borderRadius: 16, 
    alignItems: 'center', 
    justifyContent: 'center',
  },
  btnContent: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  loginBtnText: { color: 'white', fontSize: 18, fontWeight: 'bold', letterSpacing: 0.5 },
  footerContainer: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    marginTop: 'auto',
    paddingTop: 40,
    paddingBottom: 10
  },
  footerText: { fontSize: 12, color: '#7f8c8d' }
});
