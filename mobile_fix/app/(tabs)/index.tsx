import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Image, Platform, Modal, TextInput } from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import storage from '../../services/storage';
import api from '../../services/api';
import SelfieVerification from '../../components/SelfieVerification';
import DoodleBackground from '../../components/DoodleBackground';
import { useAlert } from '../../components/AlertProvider';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Linking from 'expo-linking';
import { useAuth } from '../../context/AuthContext';
import syncService from '../../services/syncService';
import notificationService from '../../services/notificationService';
import { format, differenceInSeconds, startOfDay, endOfDay, addMinutes, addHours, isAfter } from 'date-fns';

export default function DashboardScreen() {
  const { logout } = useAuth();
  const [userName, setUserName] = useState('');
  const [currentStatus, setCurrentStatus] = useState('logged_out'); 
  const [showBlinkDetector, setShowBlinkDetector] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [canManual, setCanManual] = useState(false);
  const [branding, setBranding] = useState<{ logo_url: string; product_name: string } | null>(null);
  
  // Shift Timer States
  const [loginTimestamp, setLoginTimestamp] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [extensionUntil, setExtensionUntil] = useState<number | null>(null);
  const [showExtensionModal, setShowExtensionModal] = useState(false);
  const [extensionType, setExtensionType] = useState<string | null>(null); // 'eight_hour' | 'extension_end'
  const [customMins, setCustomMins] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  
  const router = useRouter();
  const { showAlert } = useAlert();

  useEffect(() => {
    loadUserData();
    requestPermissions();
    fetchBranding();
    syncService.sync(); // Process any pending offline captures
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

    const shiftStart = await storage.getItem('shift_start_timestamp');
    if (shiftStart) {
        setLoginTimestamp(parseInt(shiftStart));
    } else if (status === 'logged_in') {
        // RECOVERY: If logged in but no timestamp, fetch from server
        try {
            const userId = await storage.getItem('user_id');
            const res = await api.get(`/get_current_session.php?employee_id=${userId}`);
            if (res.data.status === 'success' && res.data.is_logged_in) {
                const ts = res.data.timestamp;
                setLoginTimestamp(ts);
                await storage.setItem('shift_start_timestamp', ts.toString());
            }
        } catch (e) {
            // Silence recovery errors (e.g. 404 if script not uploaded yet)
            console.log('Session recovery skipped (File may not be on server yet)');
            // Fallback: If we can't recover from server, at least show a "Syncing" state
            // or use today's 9:00 AM as a temporary fallback if appropriate? 
            // Better to just wait for the next Clock In or the File Upload.
        }
    }

    const extUntil = await storage.getItem('extension_until_timestamp');
    if (extUntil) setExtensionUntil(parseInt(extUntil));
  };
  
  // Shift Timer Loop
  useEffect(() => {
    if (currentStatus === 'logged_in' && loginTimestamp) {
      const interval = setInterval(() => {
        const now = Date.now();
        const diff = differenceInSeconds(now, loginTimestamp);
        setElapsedSeconds(diff);

        // Check for 8-Hour limit or Extension limit
        const limitSeconds = 8 * 3600;
        const reachedLimit = diff >= limitSeconds;
        const reachedExtension = extensionUntil ? now >= extensionUntil : false;
        
        if ((reachedLimit && !extensionUntil && !showExtensionModal) || (reachedExtension && !showExtensionModal)) {
            setExtensionType(reachedExtension ? 'extension_end' : 'eight_hour');
            setShowExtensionModal(true);
        }

        // Check for Midnight limit
        const midnight = endOfDay(new Date()).getTime();
        if (now >= midnight) {
            handleAutoLogoutMidnight();
        }
      }, 1000);
      return () => clearInterval(interval);
    } else {
      setElapsedSeconds(0);
    }
  }, [currentStatus, loginTimestamp, extensionUntil]);

  const handleAutoLogoutMidnight = async () => {
     if (currentStatus !== 'logged_in') return;
     
     setLoading(true);
     try {
        const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => Location.getLastKnownPositionAsync());
        const userId = await storage.getItem('user_id');
        
        const syncData = {
            employee_id: userId!,
            type: 'logout',
            latitude: location?.coords.latitude.toString() || '0',
            longitude: location?.coords.longitude.toString() || '0',
            is_auto_logout: '1'
        };

        await syncService.addToQueue({
            type: 'attendance',
            data: syncData,
            photoUri: '' // Skip selfie for midnight auto-logout
        });

        await handleLogoutCleanup();
        showAlert({ title: 'Midnight Auto-Logout', message: 'You have been automatically logged out as it is past midnight.', type: 'info' });
     } catch (e) {
        console.error('Midnight logout failed', e);
     } finally {
        setLoading(false);
     }
  };

  const handleLogoutCleanup = async () => {
    setCurrentStatus('logged_out');
    await storage.setItem('status', 'logged_out');
    await storage.removeItem('shift_start_timestamp');
    await storage.removeItem('extension_until_timestamp');
    setLoginTimestamp(null);
    setExtensionUntil(null);
    setElapsedSeconds(0);
    setShowExtensionModal(false);
    await notificationService.cancelShiftAlerts();
  };

  const handleBlinkSuccess = (photoUri: string) => {
    // 1. IMMEDIATE UI TRANSITION
    setShowBlinkDetector(false);
    setLoading(true);

    // 2. DEFERRED HEAVY PROCESSING
    // This delay ensures the camera component has completely unmounted 
    // and the bridge is clear before we start heavy GPS and Image tasks.
    setTimeout(async () => {
      try {
        // 3. PARALLEL PREP (IMAGE + LOCATION)
        const [manipResult, location] = await Promise.all([
          ImageManipulator.manipulateAsync(
            photoUri,
            [{ resize: { width: 500 } }],
            { compress: 0.4, format: ImageManipulator.SaveFormat.JPEG }
          ),
          (async () => {
            try {
              return await Location.getCurrentPositionAsync({ 
                  accuracy: Location.Accuracy.High,
              });
            } catch (e) {
              console.warn('GPS Timeout, using last known');
              return await Location.getLastKnownPositionAsync();
            }
          })()
        ]);

        const finalUri = manipResult.uri;
        const latitude = location?.coords.latitude || 0;
        const longitude = location?.coords.longitude || 0;
        const userId = await storage.getItem('user_id');

        // 4. OFFLINE QUEUE (INSTANT SUCCESS)
        const type = currentStatus === 'logged_in' ? 'logout' : 'login';
        const syncData = {
            employee_id: userId!,
            type: type,
            latitude: latitude.toString(),
            longitude: longitude.toString()
        };

        await syncService.addToQueue({
            type: 'attendance',
            data: syncData,
            photoUri: finalUri
        });

        // 5. UPDATE UI STATUS LOCALLY
        if (type === 'login') {
            const now = new Date();
            setLoginTimestamp(now.getTime());
            await storage.setItem('shift_start_timestamp', now.getTime().toString());
            await notificationService.scheduleShiftAlert(addHours(now, 8), 'eight_hour');
        } else {
            await handleLogoutCleanup();
        }

        const newStatus = type === 'login' ? 'logged_in' : 'logged_out';
        setCurrentStatus(newStatus);
        await storage.setItem('status', newStatus);

        setIsSuccess(true);
        setLoading(false);
        
        showAlert({ 
            title: 'Success', 
            message: `You have successfully ${type === 'login' ? 'Clocked In' : 'Clocked Out'}.`, 
            type: 'success' 
        });

        setTimeout(() => {
            setIsSuccess(false);
        }, 2000);

      } catch (error: any) {
        setLoading(false);
        console.error('Submission prep failed', error);
        showAlert({ title: 'Error', message: 'Could not process attendance. Please try again.', type: 'error' });
      }
    }, 150); // 150ms buffer for bridge flushing
  };

  const handleExtensionSelfie = (photoUri: string) => {
    setShowBlinkDetector(false);
    setLoading(true);

    setTimeout(async () => {
        try {
            const [manipResult, location] = await Promise.all([
              ImageManipulator.manipulateAsync(
                photoUri,
                [{ resize: { width: 500 } }],
                { compress: 0.4, format: ImageManipulator.SaveFormat.JPEG }
              ),
              Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => Location.getLastKnownPositionAsync())
            ]);

            const finalUri = manipResult.uri;
            const userId = await storage.getItem('user_id');

            // 1. Mark Extension in Server
            const syncData = {
                employee_id: userId!,
                type: 'extend',
                latitude: location?.coords.latitude.toString() || '0',
                longitude: location?.coords.longitude.toString() || '0'
            };

            await syncService.addToQueue({
                type: 'attendance',
                data: syncData,
                photoUri: finalUri
            });

            // 2. Local State update
            const newExpiry = pendingExtensionTime!;
            setExtensionUntil(newExpiry);
            await storage.setItem('extension_until_timestamp', newExpiry.toString());
            
            // 3. Reschedule Notification
            await notificationService.cancelShiftAlerts();
            await notificationService.scheduleShiftAlert(new Date(newExpiry), 'extension_end');

            setShowExtensionModal(false);
            setLoading(false);
            showAlert({ title: 'Shift Extended', message: `Your shift has been extended until ${format(newExpiry, 'hh:mm a')}.`, type: 'success' });
            
        } catch (e) {
            setLoading(false);
            console.error('Extension failed', e);
            showAlert({ title: 'Extension Failed', message: 'Could not process extension. Please try again.', type: 'error' });
        }
    }, 150);
  };

  const [pendingExtensionTime, setPendingExtensionTime] = useState<number | null>(null);

  const startExtensionFlow = (minutes: number) => {
    const now = new Date();
    let expiry = addMinutes(now, minutes).getTime();
    
    // Cap at Midnight
    const midnight = endOfDay(now).getTime();
    if (expiry > midnight) expiry = midnight;

    setPendingExtensionTime(expiry);
    setShowExtensionModal(false);
    setShowBlinkDetector(true); // Open selfie camera for extension
  };

  if (showBlinkDetector) {
    const isExt = !!pendingExtensionTime;
    return (
      <SelfieVerification 
        title={isExt ? "EXTENSION VERIFICATION" : (currentStatus === 'logged_in' ? "Logging Out..." : "Logging In...")}
        onCaptureSuccess={isExt ? handleExtensionSelfie : handleBlinkSuccess} 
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

      {currentStatus === 'logged_in' && (
        <View style={styles.timerCard}>
           <View style={styles.timerRow}>
              <MaterialIcons name="access-time" size={20} color="#4a69bd" />
              <Text style={styles.timerLabel}>Logged in since: </Text>
              <Text style={styles.timerValue}>{loginTimestamp ? format(loginTimestamp, 'hh:mm a') : '...'}</Text>
           </View>
           <View style={styles.clockContainer}>
              <Text style={styles.clockText}>
                {loginTimestamp ? (
                  <>
                    {Math.floor(elapsedSeconds / 3600).toString().padStart(2, '0')}:
                    {Math.floor((elapsedSeconds % 3600) / 60).toString().padStart(2, '0')}:
                    {(elapsedSeconds % 60).toString().padStart(2, '0')}
                  </>
                ) : (
                  "00:00:00"
                )}
              </Text>
           </View>
           {extensionUntil && (
             <Text style={styles.extText}>Extension active until {format(extensionUntil, 'hh:mm a')}</Text>
           )}
           {!loginTimestamp && (
             <Text style={[styles.extText, { color: '#7f8c8d' }]}>Initializing timer...</Text>
           )}
        </View>
      )}

      <TouchableOpacity 
        style={[styles.actionBtn, { backgroundColor: isSuccess ? '#44bd32' : (currentStatus === 'logged_in' ? '#FF5252' : '#4a69bd') }]}
        onPress={() => setShowBlinkDetector(true)}
        disabled={loading || isSuccess}
      >
        <View style={styles.btnContent}>
          {isSuccess ? (
            <Ionicons name="checkmark-done-circle" size={32} color="white" />
          ) : (
            <>
              <MaterialIcons 
                name={currentStatus === 'logged_in' ? "logout" : "login"} 
                size={24} 
                color="white" 
                style={{ marginRight: 10 }} 
              />
              <Text style={styles.actionBtnText}>
                {loading ? 'Processing...' : (currentStatus === 'logged_in' ? 'Clock Out' : 'Clock In')}
              </Text>
            </>
          )}
        </View>
      </TouchableOpacity>
      <Text style={styles.hint}>* Requires front-camera selfie verification</Text>

      <TouchableOpacity 
        style={styles.footerContainer} 
        onPress={() => Linking.openURL('https://sandslab.com')}
      >
        <Text style={styles.footerText}>Powered by </Text>
        <Text style={[styles.footerText, { fontWeight: 'bold', color: '#4a69bd' }]}>SaNDS Lab</Text>
      </TouchableOpacity>

      {/* SHIFT EXTENSION MODAL */}
      <Modal
        visible={showExtensionModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => {}} // Mandatory action modal
      >
        <View style={styles.modalOverlay}>
            <View style={styles.extensionBox}>
                <Ionicons 
                    name={extensionType === 'eight_hour' ? "time" : "warning"} 
                    size={60} 
                    color={extensionType === 'eight_hour' ? "#4a69bd" : "#e67e22"} 
                    style={styles.alertIcon}
                />
                <Text style={styles.extTitle}>
                    {extensionType === 'eight_hour' ? "Shift Limit Reached" : "Extension Expired"}
                </Text>
                <Text style={styles.extSub}>
                    You have reached your shift limit. Please Clock Out or select an extension to continue working.
                </Text>

                {!showCustomInput ? (
                    <View style={styles.extGrid}>
                        {[15, 30, 60, 120].map(m => (
                            <TouchableOpacity key={m} style={styles.extBtn} onPress={() => startExtensionFlow(m)}>
                                <Text style={styles.extBtnText}>{m >= 60 ? `${m/60}h` : `${m}m`}</Text>
                            </TouchableOpacity>
                        ))}
                        <TouchableOpacity style={styles.extBtn} onPress={() => setShowCustomInput(true)}>
                            <Text style={styles.extBtnText}>Custom</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={{ width: '100%', marginBottom: 20 }}>
                        <TextInput 
                            style={styles.modalInput} 
                            placeholder="Enter minutes..." 
                            keyboardType="numeric"
                            value={customMins}
                            onChangeText={setCustomMins}
                            autoFocus
                        />
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <TouchableOpacity 
                                style={[styles.extBtn, { flex: 1, backgroundColor: '#4a69bd' }]} 
                                onPress={() => {
                                    const m = parseInt(customMins);
                                    if (m > 0) startExtensionFlow(m);
                                    else setShowCustomInput(false);
                                }}
                            >
                                <Text style={[styles.extBtnText, { color: 'white' }]}>Confirm</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.extBtn, { flex: 1 }]} onPress={() => setShowCustomInput(false)}>
                                <Text style={styles.extBtnText}>Cancel</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}

                <TouchableOpacity 
                    style={styles.outBtn} 
                    onPress={() => {
                        setShowExtensionModal(false);
                        setShowBlinkDetector(true); // Triggers Clock Out
                    }}
                >
                    <Text style={styles.outBtnText}>Clock Out Now</Text>
                </TouchableOpacity>
            </View>
        </View>
      </Modal>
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
  footerText: { fontSize: 11, color: '#7f8c8d' },
  // Shift Timer Styles
  timerCard: {
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 20,
    marginBottom: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    elevation: 3
  },
  timerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  timerLabel: { fontSize: 14, color: '#7f8c8d', marginLeft: 8 },
  timerValue: { fontSize: 14, fontWeight: 'bold', color: '#2f3640' },
  clockContainer: { 
    backgroundColor: '#f1f4ff', 
    paddingVertical: 10, 
    paddingHorizontal: 25, 
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#4a69bd'
  },
  clockText: { fontSize: 36, fontWeight: '900', color: '#4a69bd', letterSpacing: 2, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  extText: { marginTop: 10, fontSize: 12, color: '#e67e22', fontWeight: 'bold' },

  // Extension Modal Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  extensionBox: { backgroundColor: 'white', borderRadius: 25, padding: 25, alignItems: 'center' },
  alertIcon: { marginBottom: 15 },
  extTitle: { fontSize: 22, fontWeight: 'bold', color: '#2f3640', textAlign: 'center' },
  extSub: { fontSize: 14, color: '#7f8c8d', textAlign: 'center', marginTop: 8, marginBottom: 25 },
  extGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginBottom: 20 },
  extBtn: { backgroundColor: '#f5f6fa', paddingVertical: 12, paddingHorizontal: 15, borderRadius: 12, borderWidth: 1, borderColor: '#dcdde1', minWidth: 80, alignItems: 'center' },
  extBtnText: { fontWeight: 'bold', color: '#4a69bd' },
  outBtn: { backgroundColor: '#ff5252', width: '100%', padding: 18, borderRadius: 15, alignItems: 'center', marginTop: 10 },
  outBtnText: { color: 'white', fontWeight: 'bold', fontSize: 16 }
});
