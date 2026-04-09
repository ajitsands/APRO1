import React, { useState } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import storage from '../services/storage';
import api from '../services/api';
import DoodleBackground from '../components/DoodleBackground';
import { useAlert } from '../components/AlertProvider';

export default function NewAppointmentScreen() {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { showAlert } = useAlert();

  const handleCreate = async () => {
    if (!clientName || !date) {
      showAlert({ title: 'Required', message: 'Client Name and Date are required.', type: 'error' });
      return;
    }

    setLoading(true);
    try {
      const userId = await storage.getItem('user_id');
      // Format date for MySQL: YYYY-MM-DD HH:MM:SS
      const formattedDate = date.toISOString().slice(0, 19).replace('T', ' ');
      
      const payload = new URLSearchParams();
      payload.append('employee_id', userId!);
      payload.append('client_name', clientName);
      payload.append('client_phone', clientPhone);
      payload.append('client_address', clientAddress);
      payload.append('description', description);
      payload.append('scheduled_at', formattedDate);

      const response = await api.post('/create_appointment.php', payload.toString());
      
      if (response.data.status === 'success') {
        showAlert({ title: 'Success', message: 'Appointment added successfully.', type: 'success' });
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

  return (
    <View style={styles.container}>
      <DoodleBackground />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <MaterialIcons name="arrow-back" size={24} color="#2f3640" />
          </TouchableOpacity>
          <Text style={styles.title}>New Appointment</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Client Name *</Text>
          <TextInput style={styles.input} value={clientName} onChangeText={setClientName} placeholder="Enter Client Name" />

          <Text style={styles.label}>Client Phone</Text>
          <TextInput style={styles.input} value={clientPhone} onChangeText={setClientPhone} placeholder="Enter Phone Number" keyboardType="phone-pad" />

          <Text style={styles.label}>Client Address</Text>
          <TextInput style={styles.input} value={clientAddress} onChangeText={setClientAddress} placeholder="Enter Address" />

          <Text style={styles.label}>Description</Text>
          <TextInput style={[styles.input, { height: 80 }]} value={description} onChangeText={setDescription} placeholder="Enter extra details..." multiline />

          <Text style={styles.label}>Scheduled For</Text>
          <TouchableOpacity style={styles.dateSelector} onPress={() => setShowDatePicker(true)}>
            <MaterialIcons name="calendar-today" size={20} color="#4a69bd" />
            <Text style={styles.dateText}>{date.toLocaleString()}</Text>
          </TouchableOpacity>

          {showDatePicker && (
            <DateTimePicker
              value={date}
              mode="datetime"
              is24Hour={true}
              onChange={(event, selectedDate) => {
                setShowDatePicker(false);
                if (selectedDate) setDate(selectedDate);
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
  dateSelector: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8f9fa', padding: 15, borderRadius: 10, marginBottom: 30, borderWidth: 1, borderColor: '#eee' },
  dateText: { marginLeft: 10, color: '#2f3640', fontSize: 16 },
  submitBtn: { backgroundColor: '#4a69bd', padding: 18, borderRadius: 12, alignItems: 'center' },
  submitText: { color: 'white', fontSize: 18, fontWeight: 'bold' }
});
