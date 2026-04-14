import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, Modal, Image, Animated, Easing } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Audio } from 'expo-av';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import storage from '../../services/storage';
import api from '../../services/api';
import SelfieVerification from '../../components/SelfieVerification';
import DoodleBackground from '../../components/DoodleBackground';
import { useAlert } from '../../components/AlertProvider';
import * as ImageManipulator from 'expo-image-manipulator';
import notificationService from '../../services/notificationService';
import syncService from '../../services/syncService';

interface Appointment {
  id: number;
  client_name: string;
  client_phone: string;
  client_address: string;
  description: string;
  status: string;
  scheduled_at: string;
}

interface TimelineItem {
  id: number;
  date: string;
  status: string;
  notes: string;
  selfie: string | null;
  voice: string | null;
  completed_at: string | null;
}

export default function AppointmentDetail() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [notes, setNotes] = useState('');
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [showBlinkDetector, setShowBlinkDetector] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [isExtended, setIsExtended] = useState(false);
  const [extensionDate, setExtensionDate] = useState('');
  const [extensionDateObj, setExtensionDateObj] = useState<Date | null>(null);
  
  // Reminder State
  const [reminderMinutes, setReminderMinutes] = useState<number>(15);
  const [isCustomReminder, setIsCustomReminder] = useState(false);

  const { showAlert } = useAlert();
  
  const [showPicker, setShowPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState<'date' | 'time'>('date');
  const [tempDate, setTempDate] = useState(new Date());
  const [playbackSound, setPlaybackSound] = useState<Audio.Sound | null>(null);
  const [playingId, setPlayingId] = useState<number | null>(null);

  useEffect(() => {
    fetchDetail();
    fetchTimeline();
    requestPermissions();
    return () => {
        if (playbackSound) {
            playbackSound.unloadAsync();
        }
    };
  }, [id]);

  const requestPermissions = async () => {
    const { status: locStatus } = await Location.requestForegroundPermissionsAsync();
    if (locStatus !== 'granted') {
      showAlert({ title: 'Permission Denied', message: 'Location access is required to verify your visit.', type: 'info' });
    }
  };

  const fetchDetail = async () => {
     try {
       const userId = await storage.getItem('user_id');
       const response = await api.get(`/get_appointments.php?employee_id=${userId}`);
       const detail = response.data.data.find((a: any) => a.id == id);
       setAppointment(detail);
     } catch (e) {
       showAlert({ title: 'Fetch Error', message: 'Could not fetch appointment details. Please try again.', type: 'error' });
     }
  };

  const fetchTimeline = async () => {
      try {
          const response = await api.get(`/get_timeline.php?appointment_id=${id}`);
          if (response.data.status === 'success') {
              setTimeline(response.data.data);
          }
      } catch (e) {
          console.error('Timeline error', e);
      }
  };

  const playAudio = async (filename: string, itemId: number) => {
    try {
        if (playingId === itemId) {
            await playbackSound?.stopAsync();
            setPlayingId(null);
            return;
        }

        if (playbackSound) {
            await playbackSound.unloadAsync();
        }

        const audioUrl = `${api.defaults.baseURL}/../uploads/voice_notes/${filename}`;
        const { sound } = await Audio.Sound.createAsync({ uri: audioUrl });
        setPlaybackSound(sound);
        setPlayingId(itemId);
        await sound.playAsync();
        sound.setOnPlaybackStatusUpdate((status: any) => {
            if (status.didJustFinish) setPlayingId(null);
        });
    } catch (e) {
        showAlert({ title: 'Playback Error', message: 'Could not play the voice note. Please try again.', type: 'error' });
    }
  };

  useEffect(() => {
    if (recording) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true })
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [recording]);

  const handleBlinkSuccess = (photoUri: string) => {
    // 1. IMMEDIATE UI TRANSITION
    setShowBlinkDetector(false);
    setLoading(true); // This will show the loading overlay briefly
    
    // 2. DEFERRED HEAVY PROCESSING
    // Delay ensures bridge is clear and camera is unmounted
    setTimeout(async () => {
      try {
        // 3. PARALLEL PROCESSING (IMAGE + LOCATION)
        const [manipResult, location] = await Promise.all([
          ImageManipulator.manipulateAsync(
            photoUri,
            [{ resize: { width: 500 } }],
            { compress: 0.4, format: ImageManipulator.SaveFormat.JPEG }
          ),
          (async () => {
            try {
              return await Location.getCurrentPositionAsync({ 
                  accuracy: Location.Accuracy.High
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
        const syncData = {
            appointment_id: id as string,
            employee_id: userId as string,
            notes: notes,
            latitude: latitude.toString(),
            longitude: longitude.toString(),
            extension_date: isExtended ? extensionDate : undefined,
            reminder_minutes: isExtended ? reminderMinutes.toString() : undefined
        };

        await syncService.addToQueue({
            type: 'appointment',
            data: syncData,
            photoUri: finalUri,
            voiceUri: recordingUri || undefined
        });

        // 5. SCHEDULE LOCAL REMINDER (IF ANY)
        if (isExtended && extensionDateObj) {
          if (extensionDateObj < new Date()) {
            setLoading(false);
            showAlert({ title: 'Invalid Date', message: 'Extension date must be in the future.', type: 'error' });
            return;
          }
          
          if (reminderMinutes > 0) {
            notificationService.scheduleAppointmentReminder(
              `ext_${id}_${Date.now()}`,
              `EXT: ${appointment?.client_name}`,
              extensionDateObj,
              reminderMinutes
            ).catch(e => console.error('Notification error', e));
          }
        }

        // SHOW SUCCESS IMMEDIATELY
        setLoading(false);
        setIsSuccess(true);
        
        showAlert({ 
            title: 'Success', 
            message: `Appointment ${isExtended ? 'Extended' : 'Completed'} successfully!`, 
            type: 'success' 
        });

        setTimeout(() => {
            router.replace('/(tabs)/appointments');
        }, 2000);

      } catch (error: any) {
        setLoading(false);
        console.error('Submission preparation failed', error);
        showAlert({ title: 'Error', message: 'Something went wrong while preparing your report. Please try again.', type: 'error' });
      }
    }, 150);
  };

  const startRecording = async () => {
    try {
      await Audio.requestPermissionsAsync();
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      setRecording(recording);
    } catch (err) {
      showAlert({ title: 'Recording Error', message: 'Failed to start voice recording. Please check microphone permissions.', type: 'error' });
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    setRecording(null);
    await recording.stopAndUnloadAsync();
    setRecordingUri(recording.getURI());
    showAlert({ title: 'Voice Captured', message: 'Your voice report has been successfully recorded and attached.', type: 'success' });
  };

  const finalizeDate = (d: Date) => {
    const formatted = d.getDate().toString().padStart(2, '0') + '/' + 
                      ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] + '/' +
                      d.getFullYear() + ' ' + 
                      (d.getHours() % 12 || 12).toString().padStart(2, '0') + ':' + 
                      d.getMinutes().toString().padStart(2, '0') + ' ' +
                      (d.getHours() >= 12 ? 'PM' : 'AM');
    setExtensionDate(formatted);
    setExtensionDateObj(d);
    setShowPicker(false);
  };

  const presets = [15, 30, 45, 60, 120];

  if (showBlinkDetector) {
    return (
      <SelfieVerification 
        title={isExtended ? "Confirm Extension" : "Confirm Completion"}
        onCaptureSuccess={handleBlinkSuccess} 
        canManualCapture={true}
      />
    );
  }

  if (loading && !isSuccess) {
    return (
        <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#4a69bd" />
            <Text style={styles.loadingText}>Submitting Visit Report...</Text>
        </View>
    );
  }

  if (!appointment) return <ActivityIndicator style={{ flex: 1 }} />;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
      <DoodleBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 60 }}>
        
        {/* TIMELINE SECTION */}
        {timeline.length > 1 && (
            <View style={styles.timelineContainer}>
                <Text style={styles.sectionTitle}>TASK HISTORY</Text>
                {timeline.map((item, index) => (
                    <View key={item.id} style={styles.timelineItem}>
                        <View style={styles.timelineLine}>
                           <View style={[styles.timelineDot, item.status === 'completed' ? styles.dotCompleted : styles.dotExtended]} />
                           {index < timeline.length - 1 && <View style={styles.verticalLink} />}
                        </View>
                        <View style={styles.timelineContent}>
                            <Text style={styles.timelineDate}>{item.date}</Text>
                            <Text style={styles.timelineNotes} numberOfLines={2}>{item.notes}</Text>
                            <View style={styles.timelineMedia}>
                                {item.selfie && (
                                    <Image 
                                      source={{ uri: `${(api.defaults.baseURL || '').replace('/api', '')}/uploads/selfies/${item.selfie}` }} 
                                      style={styles.timelineThumb} 
                                    />
                                )}
                                {item.voice && (
                                    <TouchableOpacity style={styles.miniPlayBtn} onPress={() => playAudio(item.voice!, item.id)}>
                                        <Ionicons name={playingId === item.id ? "stop-circle" : "play-circle"} size={32} color="#4a69bd" />
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    </View>
                ))}
            </View>
        )}

        <View style={styles.card}>
          <Text style={styles.label}>CLIENT</Text>
          <Text style={styles.value}>{appointment.client_name} - {appointment.client_phone}</Text>
          <Text style={styles.label}>TASK</Text>
          <Text style={styles.value}>{appointment.description}</Text>
          <Text style={styles.label}>SCHEDULED FOR</Text>
          <Text style={styles.value}>{appointment.scheduled_at}</Text>
        </View>

        <View style={styles.formSection}>
          <View style={styles.extensionBox}>
              <View style={styles.switchRow}>
                  <Text style={styles.sectionTitle}>EXTEND APPT?</Text>
                  <TouchableOpacity style={[styles.miniBtn, isExtended && styles.miniBtnActive]} onPress={() => setIsExtended(!isExtended)}>
                      <Text style={styles.miniBtnText}>{isExtended ? 'YES' : 'NO'}</Text>
                  </TouchableOpacity>
              </View>
              {isExtended && (
                <View>
                  <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowPicker(true)}>
                      <Text style={styles.datePickerBtnText}>{extensionDate ? extensionDate : '📅 Pick New Date'}</Text>
                  </TouchableOpacity>

                  <Text style={[styles.label, { marginTop: 20 }]}>REMINDER FOR EXTENSION</Text>
                  <View style={styles.presetContainer}>
                     <TouchableOpacity 
                      style={[styles.presetBtn, reminderMinutes === 0 && styles.activePreset]} 
                      onPress={() => { setReminderMinutes(0); setIsCustomReminder(false); }}
                     >
                        <Text style={[styles.presetText, reminderMinutes === 0 && styles.activePresetText]}>None</Text>
                     </TouchableOpacity>
                     {presets.map(p => (
                       <TouchableOpacity 
                        key={p}
                        style={[styles.presetBtn, !isCustomReminder && reminderMinutes === p && styles.activePreset]} 
                        onPress={() => { setReminderMinutes(p); setIsCustomReminder(false); }}
                       >
                          <Text style={[styles.presetText, !isCustomReminder && reminderMinutes === p && styles.activePresetText]}>
                            {p >= 60 ? `${p/60}h` : `${p}m`}
                          </Text>
                       </TouchableOpacity>
                     ))}
                  </View>
                  
                  <TouchableOpacity 
                    style={[styles.customToggle, isCustomReminder && { backgroundColor: '#f0f4ff', borderWidth: 1, borderColor: '#c4d3ff' }]}
                    onPress={() => setIsCustomReminder(true)}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#7f8c8d' }}>OR ENTER CUSTOM MINUTES:</Text>
                    {isCustomReminder && (
                      <TextInput 
                        style={styles.customInput}
                        keyboardType="numeric"
                        value={reminderMinutes.toString()}
                        autoFocus
                        onChangeText={(val) => setReminderMinutes(parseInt(val) || 0)}
                      />
                    )}
                  </TouchableOpacity>
                </View>
              )}
          </View>

          <Text style={styles.sectionTitle}>NOTES</Text>
          <TextInput style={styles.input} multiline placeholder="Enter visit details..." value={notes} onChangeText={setNotes} />

          <Text style={styles.sectionTitle}>VOICE REPORT</Text>
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <TouchableOpacity style={[styles.voiceBtn, recording && styles.recordingBtn]} onPress={recording ? stopRecording : startRecording}>
                  <View style={styles.btnRow}>
                      <Ionicons name={recording ? "mic" : "mic-outline"} size={22} color="white" style={{ marginRight: 8 }} />
                      <Text style={styles.voiceBtnText}>{recording ? 'Stop Recording' : (recordingUri ? 'Re-record Voice' : 'Record Voice Note')}</Text>
                  </View>
              </TouchableOpacity>
          </Animated.View>

          <TouchableOpacity 
            style={[styles.submitBtn, isSuccess && styles.successBtn]} 
            onPress={() => setShowBlinkDetector(true)} 
            disabled={loading || isSuccess}
          >
              {isSuccess ? (
                  <Ionicons name="checkmark-done-circle" size={32} color="white" />
              ) : (
                  loading ? (
                      <ActivityIndicator color="white" />
                  ) : (
                      <View style={styles.btnRow}>
                          <Ionicons name={isExtended ? "calendar-outline" : "checkmark-circle-outline"} size={24} color="white" style={{ marginRight: 10 }} />
                          <Text style={styles.submitBtnText}>{isExtended ? 'COMPLETE & EXTEND' : 'FINISH JOB'}</Text>
                      </View>
                  )
              )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {showPicker && (
        <DateTimePicker
          value={tempDate}
          mode={pickerMode}
          is24Hour={true}
          minimumDate={new Date()}
          onChange={(event, selectedDate) => {
            if (event.type === 'dismissed') {
                setShowPicker(false);
                setPickerMode('date');
                return;
            }
            
            if (selectedDate) {
                const currentDate = selectedDate;
                setTempDate(currentDate);
                
                if (pickerMode === 'date') {
                    setPickerMode('time');
                } else {
                    setShowPicker(false);
                    setPickerMode('date');
                    finalizeDate(currentDate);
                }
            }
          }}
        />
      )}

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingOverlay: { flex: 1, backgroundColor: 'white', justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 15, fontSize: 16, color: '#44bd32', fontWeight: 'bold' },
  timelineContainer: { padding: 20, backgroundColor: 'white', marginBottom: 15 },
  timelineItem: { flexDirection: 'row', marginBottom: 20 },
  timelineLine: { alignItems: 'center', width: 20 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, zIndex: 2 },
  dotCompleted: { backgroundColor: '#44bd32' },
  dotExtended: { backgroundColor: '#fbc531' },
  verticalLink: { width: 2, flex: 1, backgroundColor: '#dcdde1', marginVertical: 4 },
  timelineContent: { flex: 1, marginLeft: 15 },
  timelineDate: { fontSize: 13, fontWeight: 'bold', color: '#7f8c8d' },
  timelineNotes: { fontSize: 15, color: '#2f3640', marginTop: 4 },
  timelineMedia: { flexDirection: 'row', marginTop: 10, alignItems: 'center' },
  timelineThumb: { width: 60, height: 60, borderRadius: 8, backgroundColor: '#eee' },
  miniPlayBtn: { marginLeft: 15 },
  card: { backgroundColor: 'white', padding: 20, marginHorizontal: 15, borderRadius: 15, elevation: 2 },
  label: { fontSize: 11, color: '#7f8c8d', fontWeight: 'bold', marginBottom: 2, marginTop: 10 },
  value: { fontSize: 16, color: '#2f3640' },
  formSection: { padding: 15 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: '#333', marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: 'white', padding: 15, borderRadius: 12, minHeight: 80, borderWidth: 1, borderColor: '#eee' },
  voiceBtn: { backgroundColor: '#4a69bd', padding: 15, borderRadius: 12, alignItems: 'center' },
  recordingBtn: { backgroundColor: '#e84118' },
  voiceBtnText: { color: 'white', fontWeight: 'bold' },
  submitBtn: { backgroundColor: '#44bd32', padding: 18, borderRadius: 15, alignItems: 'center', marginTop: 25 },
  successBtn: { backgroundColor: '#44bd32', transform: [{ scale: 1.05 }] },
  submitBtnText: { color: 'white', fontSize: 18, fontWeight: 'bold' },
  btnRow: { flexDirection: 'row', alignItems: 'center' },
  extensionBox: { backgroundColor: 'white', padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#dcdde1' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  miniBtn: { paddingHorizontal: 18, paddingVertical: 6, backgroundColor: '#dcdde1', borderRadius: 20 },
  miniBtnActive: { backgroundColor: '#4a69bd' },
  miniBtnText: { color: 'white', fontWeight: 'bold' },
  datePickerBtn: { marginTop: 10, padding: 12, borderWidth: 1, borderColor: '#4a69bd', borderStyle: 'dashed', borderRadius: 10 },
  datePickerBtnText: { color: '#4a69bd', textAlign: 'center', fontWeight: 'bold' },
  
  presetContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 15, marginTop: 10 },
  presetBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#f1f2f6', borderWidth: 1, borderColor: '#dfe4ea' },
  activePreset: { backgroundColor: '#4a69bd', borderColor: '#4a69bd' },
  presetText: { fontSize: 13, color: '#2f3640', fontWeight: '600' },
  activePresetText: { color: 'white' },
  
  customToggle: { padding: 10, borderRadius: 10, backgroundColor: '#f9f9f9', marginBottom: 20 },
  customInput: { backgroundColor: 'white', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#ddd', marginTop: 10, fontSize: 16, fontWeight: 'bold', color: '#4a69bd' }
});
