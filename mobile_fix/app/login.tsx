import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, ActivityIndicator, Image, KeyboardAvoidingView, ScrollView, Platform, Modal, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import storage from '../services/storage';
import api from '../services/api';
import DoodleBackground from '../components/DoodleBackground';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAlert } from '../components/AlertProvider';
import * as Linking from 'expo-linking';
import { refreshAPIConfig } from '../services/api';
import { CONFIG } from '../constants/Config';
import { useAuth } from '../context/AuthContext';
import SelfieVerification from '../components/SelfieVerification';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Location from 'expo-location';
import notificationService from '../services/notificationService';
import { addHours } from 'date-fns';

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState<{ logo_url: string; product_name: string } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [tempServerUrl, setTempServerUrl] = useState('');
  const [tapCount, setTapCount] = useState(0);
  const [showSelfie, setShowSelfie] = useState(false);
  const [authData, setAuthData] = useState<any>(null);
  const router = useRouter();
  const { showAlert } = useAlert();

  useEffect(() => {
    loadSettings();
    fetchBranding();
  }, []);

  // Reset tap count after 1 second of inactivity
  useEffect(() => {
    if (tapCount > 0) {
      const timer = setTimeout(() => setTapCount(0), 1000);
      return () => clearTimeout(timer);
    }
  }, [tapCount]);

  const loadSettings = async () => {
    const savedUrl = await storage.getItem('custom_server_url');
    if (savedUrl) {
      setTempServerUrl(savedUrl);
    } else {
      const mode = await storage.getItem('env_mode');
      setTempServerUrl(mode === 'local' ? CONFIG.DEFAULT_LOCAL_IP : CONFIG.DEFAULT_PROD_DOMAIN);
    }
  };

  const fetchBranding = async () => {
    try {
      await refreshAPIConfig(); // Ensure we use the latest environment
      const response = await api.get('/get_settings.php');
      if (response.data.status === 'success') {
        setBranding(response.data.data);
      }
    } catch (e) {
      console.error('Branding error', e);
    }
  };

  const saveServerSettings = async () => {
    if (!tempServerUrl) {
      showAlert({ title: 'Error', message: 'Please enter a valid server URL or IP address.', type: 'error' });
      return;
    }

    try {
      await storage.setItem('custom_server_url', tempServerUrl);
      const newUrl = await refreshAPIConfig();
      setShowSettings(false);
      showAlert({ 
        title: 'Settings Saved', 
        message: `Connecting to: ${newUrl}`, 
        type: 'success' 
      });
      fetchBranding(); // Refresh branding for the new env
    } catch (err) {
      showAlert({ title: 'Error', message: 'Failed to save settings.', type: 'error' });
    }
  };

  const resetToDefault = async (type: 'live' | 'local') => {
    await storage.removeItem('custom_server_url');
    await storage.setItem('env_mode', type);
    const newUrl = await refreshAPIConfig();
    setTempServerUrl(type === 'live' ? CONFIG.DEFAULT_PROD_DOMAIN : CONFIG.DEFAULT_LOCAL_IP);
    setShowSettings(false);
    showAlert({ 
      title: 'Reset Successful', 
      message: `Reverted to ${type} mode: ${newUrl}`, 
      type: 'success' 
    });
    fetchBranding();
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
        setAuthData(response.data.data);
        setShowSelfie(true); // Trigger selfie before finalizing login
      } else {
        showAlert({ title: 'Login Failed', message: response.data.message || 'The credentials you entered are incorrect.', type: 'error' });
      }
    } catch (error: any) {
      let errorMessage = 'Could not connect to the server. Please check your internet connection.';
      
      if (error.response) {
        if (error.response.status === 404) {
          errorMessage = 'API Endpoint not found (404). Please ensure the server files are uploaded correctly.';
        } else if (error.response.status === 500) {
          errorMessage = 'Server Error (500). There might be a database issue.';
        } else {
          errorMessage = `Server Error: ${error.response.status}. ${error.response.data?.message || ''}`;
        }
      } else if (error.request) {
        errorMessage = 'Network Error: No response from server. Check your URL settings.';
      }
      
      showAlert({ title: 'Connection Error', message: errorMessage, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const finalizeLogin = async (photoUri: string) => {
    setLoading(true);
    setShowSelfie(false);
    
    try {
      // Compress the login selfie
      const manipResult = await ImageManipulator.manipulateAsync(
        photoUri,
        [{ resize: { width: 500 } }],
        { compress: 0.4, format: ImageManipulator.SaveFormat.JPEG }
      );

      const user = authData;

      // Request location for the login attendance record
      let location = null;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        }
      } catch (e) {
        console.warn('Location error during login', e);
      }

      // Prepare upload
      const formData = new FormData();
      formData.append('employee_id', user.id.toString());
      formData.append('type', 'login');
      if (location) {
        formData.append('latitude', location.coords.latitude.toString());
        formData.append('longitude', location.coords.longitude.toString());
      }
      
      // @ts-ignore
      formData.append('photo', {
        uri: manipResult.uri,
        name: 'login_selfie.jpg',
        type: 'image/jpeg',
      });

      // Upload the login selfie as an attendance record
      await api.post('/sync_attendance.php', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      await login(user.id.toString());
      await storage.setItem('user_name', user.name);
      await storage.setItem('role', user.role);
      await storage.setItem('can_manual_capture', user.can_manual_capture.toString());
      await storage.setItem('status', 'logged_in'); // Set status to logged_in immediately
      
      // SHIFT TRACKING: Store start time and schedule 8h reminder
      const now = new Date();
      await storage.setItem('shift_start_timestamp', now.getTime().toString());
      await notificationService.scheduleShiftAlert(addHours(now, 8), 'eight_hour');
      
      showAlert({ 
          title: 'Welcome', 
          message: `Login successful! Welcome ${user.name}.`, 
          type: 'success' 
      });

      router.replace('/(tabs)');
    } catch (error) {
      console.error('Finalize login error', error);
      showAlert({ title: 'Error', message: 'Failed to process login selfie.', type: 'error' });
      setShowSelfie(true);
    } finally {
      setLoading(false);
    }
  };

  if (showSelfie) {
    return (
      <SelfieVerification 
        title="LOGIN VERIFICATION"
        onCaptureSuccess={finalizeLogin}
      />
    );
  }

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
    >
      <DoodleBackground />
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity 
          style={styles.logoContainer} 
          onPress={() => {
            const newCount = tapCount + 1;
            if (newCount >= 3) {
              setTapCount(0);
              setShowSettings(true);
            } else {
              setTapCount(newCount);
            }
          }}
          activeOpacity={0.8}
        >
          <Image 
            source={branding?.logo_url ? { uri: branding.logo_url } : require('../assets/images/icon.png')} 
            style={styles.logoImage} 
            resizeMode="contain"
          />
          <Text style={styles.logoText}>ATTENDANCE PRO</Text>
          <Text style={styles.subtext}>Smart Tracking Solution</Text>
        </TouchableOpacity>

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

        {/* Server Settings Modal */}
        <Modal
          visible={showSettings}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowSettings(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalBody}>
              <Text style={styles.modalTitle}>Server Settings</Text>
              <Text style={styles.modalDesc}>Enter your Server Domain or IP Address:</Text>
              
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. 192.168.1.10 or apro.sandslab.com"
                value={tempServerUrl}
                onChangeText={setTempServerUrl}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity style={[styles.modalBtn, styles.saveBtn]} onPress={saveServerSettings}>
                  <Text style={styles.modalBtnText}>Save & Connect</Text>
                </TouchableOpacity>

                <View style={styles.defaultActions}>
                  <TouchableOpacity style={styles.resetBtn} onPress={() => resetToDefault('live')}>
                    <Text style={styles.resetBtnText}>Live Default</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.resetBtn} onPress={() => resetToDefault('local')}>
                    <Text style={styles.resetBtnText}>Local Default</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowSettings(false)}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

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
  footerText: { fontSize: 12, color: '#7f8c8d' },
  
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  modalBody: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 25,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10
  },
  modalTitle: { fontSize: 24, fontWeight: 'bold', color: '#2c3e50', marginBottom: 10 },
  modalDesc: { color: '#7f8c8d', marginBottom: 20 },
  modalInput: {
    backgroundColor: '#f1f2f6',
    padding: 15,
    borderRadius: 10,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#dfe4ea',
    marginBottom: 20
  },
  modalActions: { width: '100%' },
  modalBtn: { padding: 15, borderRadius: 10, alignItems: 'center', marginBottom: 10 },
  saveBtn: { backgroundColor: '#4a69bd' },
  modalBtnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  defaultActions: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  resetBtn: { padding: 10, flex: 1, alignItems: 'center' },
  resetBtnText: { color: '#4a69bd', fontWeight: '600' },
  cancelBtn: { padding: 10, alignItems: 'center' },
  cancelBtnText: { color: '#95a5a6' }
});
