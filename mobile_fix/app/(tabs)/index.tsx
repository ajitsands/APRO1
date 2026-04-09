import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Image } from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import storage from '../../services/storage';
import api from '../../services/api';
import BlinkDetector from '../../components/BlinkDetector';
import DoodleBackground from '../../components/DoodleBackground';
import { useAlert } from '../../components/AlertProvider';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Linking from 'expo-linking';
import { useAuth } from '../../context/AuthContext';

export default function DashboardScreen() {
  const { logout } = useAuth();
  const [userName, setUserName] = useState('');
  const [currentStatus, setCurrentStatus] = useState('logged_out'); // 'logged_in' or 'logged_out'
  const [showBlinkDetector, setShowBlinkDetector] = useState(false);
  const [loading, setLoading] = useState(false);
  const [canManual, setCanManual] = useState(false);
  const [branding, setBranding] = useState<{ logo_url: string; product_name: string } | null>(null);
  const router = useRouter();
  const { showAlert } = useAlert();

  useEffect(() => {
    loadUserData();
    requestPermissions();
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

  const requestPermissions = async () => {
    try {
      const { status: locStatus } = await Location.requestForegroundPermissionsAsync();
      if (locStatus !== 'granted') {
        showAlert({ title: 'Permission Denied', message: 'Location access is required for attendance.', type: 'info' });
      }
    } catch (e) {
      console.error('Permission error', e);
    }
  };

  const loadUserData = async () => {
    const name = await storage.getItem('user_name');
    setUserName(name || 'Employee');
    const status = await storage.getItem('status');
    setCurrentStatus(status || 'logged_out');
    const manual = await storage.getItem('can_manual_capture');
    setCanManual(manual === '1');
  };

  const handleBlinkSuccess = async (photoUri: string) => {
    setShowBlinkDetector(false);
    setLoading(true);

    const startTime = Date.now();

    try {
      // 1 & 2. PARALLEL PROCESSING: IMAGE + LOCATION
      const [manipResult, location] = await Promise.all([
        ImageManipulator.manipulateAsync(
          photoUri,
          [{ resize: { width: 600 } }], // Reduced size for faster upload
          { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG } // Optimized quality
        ),
        (async () => {
          try {
            // High accuracy with 10-second timeout
            return await Location.getCurrentPositionAsync({ 
                accuracy: Location.Accuracy.High,
                timeout: 10000 
            });
          } catch (e) {
            console.warn('GPS Timeout or Error, falling back to last known position', e);
            return await Location.getLastKnownPositionAsync();
          }
        })()
      ]);

      const finalUri = manipResult.uri;
      const latitude = location?.coords.latitude || 0;
      const longitude = location?.coords.longitude || 0;

      // 3. PREPARE FORM DATA
      const userId = await storage.getItem('user_id');
      const formData = new FormData();
      formData.append('employee_id', userId!);
      formData.append('type', currentStatus === 'logged_in' ? 'logout' : 'login');
      formData.append('latitude', latitude.toString());
      formData.append('longitude', longitude.toString());
      
      const filename = finalUri.split('/').pop();
      const match = /\.(\w+)$/.exec(filename!);
      const type = match ? `image/${match[1]}` : `image`;

      formData.append('photo', { 
        uri: finalUri, 
        name: filename, 
        type: type 
      } as any);

      // 4. UPLOAD
      const apiUrl = `${api.defaults.baseURL}/sync_attendance.php`;
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        body: formData,
        headers: { 'Accept': 'application/json' },
      });

      const result = await response.json();
      const endTime = Date.now();
      console.log(`Verification completed in ${endTime - startTime}ms`);

      if (result.status === 'success') {
        const newStatus = currentStatus === 'logged_in' ? 'logged_out' : 'logged_in';
        setCurrentStatus(newStatus);
        await storage.setItem('status', newStatus);
        showAlert({ title: 'Success', message: `Attendance marked as ${newStatus.replace('_', ' ')} successfully.`, type: 'success' });
      } else {
        showAlert({ title: 'Attendance Error', message: result.message || 'Server error occurred.', type: 'error' });
      }
    } catch (error: any) {
      console.error('Attendance Failure:', error);
      showAlert({ title: 'Connection Issue', message: `Attendance failed: ${error.message}. Please check your internet connection.`, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  if (showBlinkDetector) {
    return (
      <BlinkDetector 
        title={currentStatus === 'logged_in' ? "Logging Out..." : "Logging In..."}
        onBlinkSuccess={handleBlinkSuccess} 
        canManualCapture={canManual}
      />
    );
  }

  return (
    <View style={styles.container}>
      <DoodleBackground />
      <TouchableOpacity 
        style={styles.logoutBtn} 
        onPress={async () => {
          await logout();
          router.replace('/login');
        }}
      >
        <MaterialIcons name="logout" size={20} color="#7f8c8d" />
      </TouchableOpacity>
      
      <Image 
        source={branding?.logo_url ? { uri: branding.logo_url } : require('../../assets/images/icon.png')} 
        style={styles.dashboardLogo} 
        resizeMode="contain"
      />
      <View style={styles.header}>
        <Text style={styles.greeting}>Hello, {userName}</Text>
        <Text style={styles.date}>{new Date().toDateString()}</Text>
      </View>

      <View style={styles.statusCard}>
         <View style={[styles.statusIndicator, { backgroundColor: currentStatus === 'logged_in' ? '#4CAF50' : '#FF5252' }]} />
         <Text style={styles.statusText}>Current Status: {currentStatus.replace('_', ' ').toUpperCase()}</Text>
      </View>

      <TouchableOpacity 
        style={[styles.actionBtn, { backgroundColor: currentStatus === 'logged_in' ? '#FF5252' : '#4a69bd' }]}
        onPress={() => setShowBlinkDetector(true)}
        disabled={loading}
      >
        <View style={styles.btnContent}>
          <MaterialIcons 
            name={currentStatus === 'logged_in' ? "logout" : "login"} 
            size={24} 
            color="white" 
            style={{ marginRight: 10 }} 
          />
          <Text style={styles.actionBtnText}>
            {loading ? 'Processing...' : (currentStatus === 'logged_in' ? 'Clock Out' : 'Clock In')}
          </Text>
        </View>
      </TouchableOpacity>
      <Text style={styles.hint}>* Requires front-camera blink detection</Text>

      <TouchableOpacity 
        style={styles.footerContainer} 
        onPress={() => Linking.openURL('https://sandslab.com')}
      >
        <Text style={styles.footerText}>Powered by </Text>
        <Text style={[styles.footerText, { fontWeight: 'bold', color: '#4a69bd' }]}>SaNDS Lab</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 30, justifyContent: 'center' },
  logoutBtn: { 
    position: 'absolute', 
    top: 50, 
    right: 30, 
    zIndex: 10,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderRadius: 20
  },
  dashboardLogo: { width: 120, height: 120, alignSelf: 'center', marginBottom: 30 },
  header: { marginBottom: 40, alignItems: 'center' },
  greeting: { fontSize: 24, fontWeight: 'bold', color: '#2f3640' },
  date: { fontSize: 16, color: '#7f8c8d' },
  statusCard: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 30,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 5
  },
  statusIndicator: { width: 12, height: 12, borderRadius: 6, marginRight: 15 },
  statusText: { fontSize: 18, fontWeight: '500', color: '#2f3640' },
  actionBtn: {
    padding: 20,
    borderRadius: 15,
    alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 8
  },
  btnContent: { flexDirection: 'row', alignItems: 'center' },
  actionBtnText: { color: 'white', fontSize: 20, fontWeight: 'bold' },
  hint: { marginTop: 15, textAlign: 'center', color: '#7f8c8d', fontStyle: 'italic' },
  footerContainer: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    position: 'absolute', 
    bottom: 20, 
    left: 20, 
    right: 20 
  },
  footerText: { fontSize: 11, color: '#7f8c8d' }
});
