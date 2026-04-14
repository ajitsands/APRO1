import React, { useState } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import storage from '../services/storage';
import api from '../services/api';
import DoodleBackground from '../components/DoodleBackground';
import { useAlert } from '../components/AlertProvider';
import notificationService from '../services/notificationService';

export default function NewAppointmentScreen() {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerMode, setPickerMode] = useState<'date' | 'time'>('date');
  const [loading, setLoading] = useState(false);
  
  // Reminder State
  const [reminderMinutes, setReminderMinutes] = useState<number>(15);
  const [isCustomReminder, setIsCustomReminder] = useState(false);

  const router = useRouter();
  const { showAlert } = useAlert();

  const handleCreate = async () => {
    if (!clientName || !date) {
      showAlert({ title: 'Required', message: 'Client Name and Date are required.', type: 'error' });
      return;
    }

    if (date < new Date()) {
      showAlert({ title: 'Invalid Time', message: 'Appointment date and time must be in the future.', type: 'error' });
      return;
    }

    setLoading(true);
    try {
      const userId = await storage.getItem('user_id');
      const formattedDate = date.toISOString().slice(0, 19).replace('T', ' ');
      
      const payload = new URLSearchParams();
      payload.append('employee_id', userId!);
      payload.append('client_name', clientName);
      payload.append('client_phone', clientPhone);
      payload.append('client_address', clientAddress);
      payload.append('description', description);
      payload.append('scheduled_at', formattedDate);
      payload.append('reminder_minutes', reminderMinutes.toString());

      const response = await api.post('/create_appointment.php', payload.toString());
      
      if (response.data.status === 'success') {
        // Schedule Local Notification
        if (reminderMinutes > 0) {
          await notificationService.scheduleAppointmentReminder(
            Date.now().toString(), // Using current timestamp for now as unique ID
            clientName,
            date,
            reminderMinutes
          );
        }

        showAlert({ title: 'Success', message: 'Appointment added with reminder!', type: 'success' });
        router.back();
      } else {
        showAlert({ title: 'Error', message: response.data.message, type: 'error' });
      }
    } catch (error) {
      showAlert({ title: 'Error', message: 'Could not connect to server.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const presets = [15, 30, 45, 60, 120];

  return (
    <View style={styles.container}>
      <DoodleBackground />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <MaterialIcons name="arrow-back" size={24} color="#2f3640" />
          </TouchableOpacity>
          <Text style={styles.title}>NEW APPOINTMENT</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Client Name *</Text>
          <TextInput style={styles.input} value={clientName} onChangeText={setClientName} placeholder="Enter Client Name" />

          <Text style={styles.label}>Client Phone</Text>
          <TextInput style={styles.input} value={clientPhone} onChangeText={setClientPhone} placeholder="Enter Phone Number" keyboardType="phone-pad" />

          <Text style={styles.label}>Scheduled For</Text>
          <TouchableOpacity style={styles.dateSelector} onPress={() => setShowDatePicker(true)}>
            <MaterialIcons name="calendar-today" size={20} color="#4a69bd" />
            <Text style={styles.dateText}>{date.toLocaleString()}</Text>
          </TouchableOpacity>

          <Text style={styles.label}>Set Reminder (Minutes Before)</Text>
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
            style={[styles.customToggle, isCustomReminder && styles.activeCustomToggle]}
            onPress={() => setIsCustomReminder(true)}
          >
            <Text style={styles.label}>Or enter custom minutes:</Text>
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

          {showDatePicker && (
            <DateTimePicker
              value={date}
              mode={pickerMode}
              is24Hour={true}
              minimumDate={new Date()}
              onChange={(event, selectedDate) => {
                if (event.type === 'dismissed') {
                    setShowDatePicker(false);
                    return;
                }
                if (selectedDate) {
                    const currentDate = selectedDate;
                    if (pickerMode === 'date') {
                        setDate(currentDate);
                        setPickerMode('time');
                    } else {
                        setDate(currentDate);
                        setShowDatePicker(false);
                        setPickerMode('date');
                    }
                }
              }}
            />
          )}

          <TouchableOpacity style={styles.submitBtn} onPress={handleCreate} disabled={loading}>
            {loading ? <ActivityIndicator color="white" /> : <Text style={styles.submitText}>Create Appointment</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  scroll: { padding: 25 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 30, marginTop: 20 },
  backBtn: { marginRight: 15 },
  title: { fontSize: 22, fontWeight: 'bold', color: '#2f3640' },
  form: { backgroundColor: 'white', padding: 20, borderRadius: 15, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 5 },
  label: { fontSize: 13, fontWeight: '700', color: '#7f8c8d', marginBottom: 8, textTransform: 'uppercase' },
  input: { backgroundColor: '#f8f9fa', padding: 12, borderRadius: 10, marginBottom: 20, borderWidth: 1, borderColor: '#eee' },
  dateSelector: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8f9fa', padding: 15, borderRadius: 10, marginBottom: 20, borderWidth: 1, borderColor: '#eee' },
  dateText: { marginLeft: 10, color: '#2f3640', fontSize: 16 },
  
  presetContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 15 },
  presetBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#f1f2f6', borderWidth: 1, borderColor: '#dfe4ea' },
  activePreset: { backgroundColor: '#4a69bd', borderColor: '#4a69bd' },
  presetText: { fontSize: 13, color: '#2f3640', fontWeight: '600' },
  activePresetText: { color: 'white' },
  
  customToggle: { padding: 10, borderRadius: 10, backgroundColor: '#f9f9f9', marginBottom: 30 },
  activeCustomToggle: { backgroundColor: '#f0f4ff', borderWidth: 1, borderColor: '#c4d3ff' },
  customInput: { backgroundColor: 'white', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#ddd', marginTop: 5, fontSize: 16, fontWeight: 'bold', color: '#4a69bd' },

  submitBtn: { backgroundColor: '#4a69bd', padding: 18, borderRadius: 12, alignItems: 'center' },
  submitText: { color: 'white', fontSize: 18, fontWeight: 'bold' }
});
