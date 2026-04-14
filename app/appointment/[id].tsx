import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, Modal, Image, Animated, Easing } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import storage from '../../services/storage';
import api from '../../services/api';
import BlinkDetector from '../../components/BlinkDetector';
import DoodleBackground from '../../components/DoodleBackground';
import { useAlert } from '../../components/AlertProvider';
import * as ImageManipulator from 'expo-image-manipulator';

interface Appointment {
  id: number;
  client_name: string;
  client_phone: string;
  client_address: string;
  description: string;
  status: string;
  scheduled_at: string;
  started_at: string | null;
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
  const { showAlert } = useAlert();
  
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [showStartDetector, setShowStartDetector] = useState(false);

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

  const handleStartSuccess = async (photoUri: string) => {
    setShowStartDetector(false);
    setLoading(true);
    setIsStarting(true);

    try {
      const [manipResult, location] = await Promise.all([
        ImageManipulator.manipulateAsync(
          photoUri,
          [{ resize: { width: 800 } }],
          { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
        ),
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      ]);

      const finalUri = manipResult.uri;
      const { latitude, longitude } = location.coords;
      const userId = await storage.getItem('user_id');

      const formData = new FormData();
      formData.append('appointment_id', id as string);
      formData.append('employee_id', userId?.toString() || '');
      formData.append('latitude', latitude.toString());
      formData.append('longitude', longitude.toString());

      const filename = finalUri.split('/').pop();
      const match = /\.(\w+)$/.exec(filename!);
      const type = match ? `image/${match[1]}` : `image`;
      formData.append('photo', { uri: finalUri, name: filename, type: type } as any);

      const response = await fetch(`${api.defaults.baseURL}/start_appointment.php`, {
        method: 'POST',
        body: formData,
        headers: { 'Accept': 'application/json' },
      });

      const result = await response.json();
      if (result.status === 'success') {
        showAlert({ title: 'Success', message: 'Meeting started successfully!', type: 'success' });
        fetchDetail();
      } else {
        showAlert({ title: 'Error', message: result.message || 'Failed to start meeting', type: 'error' });
      }
    } catch (error: any) {
      showAlert({ title: 'Error', message: 'Check your connection and try again.', type: 'error' });
    } finally {
      setLoading(false);
      setIsStarting(false);
    }
  };

  const handleBlinkSuccess = async (photoUri: string) => {
    setShowBlinkDetector(false);
    setLoading(true);

    try {
      // 1. Parallelize Compression & Location Fetching (HUGE SPEEDUP)
      const [manipResult, location] = await Promise.all([
        ImageManipulator.manipulateAsync(
          photoUri,
          [{ resize: { width: 800 } }],
          { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
        ),
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      ]);

      const finalUri = manipResult.uri;
      const { latitude, longitude } = location.coords;

      const userId = await storage.getItem('user_id');
      const formData = new FormData();
      formData.append('appointment_id', id as string);
      formData.append('employee_id', userId as string);
      formData.append('notes', notes);
      formData.append('latitude', latitude.toString());
      formData.append('longitude', longitude.toString());
      if (isExtended && extensionDate) formData.append('extension_date', extensionDate);

      const filename = finalUri.split('/').pop();
      const match = /\.(\w+)$/.exec(filename!);
      const type = match ? `image/${match[1]}` : `image`;
      formData.append('photo', { uri: finalUri, name: filename, type: type } as any);

      if (recordingUri) {
          const voiceName = `voice_${id}_${Date.now()}.m4a`;
          formData.append('voice_note', { uri: recordingUri, name: voiceName, type: 'audio/m4a' } as any);
      }

      const response = await fetch(`${api.defaults.baseURL}/complete_appointment.php`, {
        method: 'POST',
        body: formData,
        headers: { 'Accept': 'application/json' },
      });

      const result = await response.json();
      if (result.status === 'success') {
        setIsSuccess(true);
        setTimeout(() => {
            router.replace('/(tabs)/appointments');
        }, 1500);
      } else {
        setLoading(false);
        showAlert({ title: 'Submission Error', message: result.message || 'Server error occurred during submission.', type: 'error' });
      }
    } catch (error: any) {
      setLoading(false);
      showAlert({ title: 'Connection Issue', message: `Submit failed: ${error.message}. Please check your connection.`, type: 'error' });
    }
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
    setShowPicker(false);
  };

  if (showStartDetector) {
    return <BlinkDetector title="Starting Meeting" onBlinkSuccess={handleStartSuccess} />;
  }

  if (showBlinkDetector) {
    return (
      <BlinkDetector 
        title={isExtended ? "Confirm Extension" : "Confirm Completion"}
        onBlinkSuccess={handleBlinkSuccess} 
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
                <Text style={styles.sectionTitle}>Task History</Text>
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
          {!!appointment.started_at && (
            <View style={{ marginTop: 15, padding: 10, backgroundColor: '#f0f4ff', borderRadius: 10 }}>
                <Text style={[styles.label, { marginTop: 0, color: '#4a69bd' }]}>MEETING STARTED AT</Text>
                <Text style={[styles.value, { color: '#4a69bd', fontWeight: 'bold' }]}>{appointment.started_at}</Text>
            </View>
          )}
        </View>

        {!appointment.started_at && appointment.status?.toLowerCase() === 'pending' ? (
            <View style={styles.formSection}>
                <TouchableOpacity 
                    style={[styles.submitBtn, { backgroundColor: '#4a69bd' }]} 
                    onPress={() => setShowStartDetector(true)}
                >
                    <View style={styles.btnRow}>
                        <Ionicons name="play-circle" size={24} color="white" style={{ marginRight: 10 }} />
                        <Text style={styles.submitBtnText}>START MEETING</Text>
                    </View>
                </TouchableOpacity>
                <Text style={styles.infoText}>You must start the meeting to record duration.</Text>
            </View>
        ) : appointment.status?.toLowerCase() === 'pending' ? (
            <View style={styles.formSection}>
                <View style={styles.extensionBox}>
                    <View style={styles.switchRow}>
                        <Text style={styles.sectionTitle}>Extend Appt?</Text>
                        <TouchableOpacity style={[styles.miniBtn, isExtended && styles.miniBtnActive]} onPress={() => setIsExtended(!isExtended)}>
                            <Text style={styles.miniBtnText}>{isExtended ? 'YES' : 'NO'}</Text>
                        </TouchableOpacity>
                    </View>
                    {isExtended && (
                        <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowPicker(true)}>
                            <Text style={styles.datePickerBtnText}>{extensionDate ? extensionDate : '📅 Pick New Date'}</Text>
                        </TouchableOpacity>
                    )}
                </View>

                <Text style={styles.sectionTitle}>Notes</Text>
                <TextInput style={styles.input} multiline placeholder="Enter visit details..." value={notes} onChangeText={setNotes} />

                <Text style={styles.sectionTitle}>Voice Report</Text>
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
                                <Text style={styles.submitBtnText}>{isExtended ? 'Complete & Extend' : 'Finish Job'}</Text>
                            </View>
                        )
                    )}
                </TouchableOpacity>
            </View>
        )}
      </ScrollView>

      <Modal visible={showPicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Choose Postponed Date</Text>
                <View style={styles.presetGrid}>
                    {[0, 1, 3, 7].map(days => {
                        const d = new Date(); d.setDate(d.getDate() + days); d.setHours(10,0,0,0);
                        const label = days === 0 ? 'Today' : (days === 1 ? 'Tomorrow' : (days === 3 ? 'In 3 Days' : 'Next Week'));
                        return (
                            <TouchableOpacity key={days} style={styles.presetBtn} onPress={() => finalizeDate(d)}>
                                <Text style={styles.presetBtnText}>{label}</Text>
                                <Text style={styles.presetSubText}>{d.toLocaleDateString()}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setShowPicker(false)}>
                    <Text style={styles.closeBtnText}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </View>
      </Modal>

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
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: 'white', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 25 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 20 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  presetBtn: { width: '48%', backgroundColor: '#f1f2f6', padding: 15, borderRadius: 12, marginBottom: 10 },
  presetBtnText: { fontWeight: 'bold', textAlign: 'center' },
  presetSubText: { fontSize: 10, textAlign: 'center', color: '#777' },
  closeBtn: { marginTop: 15, padding: 10, alignItems: 'center' },
  closeBtnText: { color: '#e84118', fontWeight: 'bold' },
  infoText: { textAlign: 'center', color: '#7f8c8d', fontSize: 12, marginTop: 10, fontStyle: 'italic' }
});
