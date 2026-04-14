import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert, Modal } from 'react-native';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import * as ImageManipulator from 'expo-image-manipulator';
import storage from '../../services/storage';
import api from '../../services/api';
import DoodleBackground from '../../components/DoodleBackground';
import SelfieVerification from '../../components/SelfieVerification';
import { useAlert } from '../../components/AlertProvider';

export default function AppointmentsScreen() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'completed'>('all');
  const [showCamera, setShowCamera] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const { showAlert } = useAlert();
  const router = useRouter();

  useFocusEffect(
    React.useCallback(() => {
      fetchAppointments();
    }, [])
  );

  const fetchAppointments = async () => {
    try {
      const userId = await storage.getItem('user_id');
      const response = await api.get(`/get_appointments.php?employee_id=${userId}`);
      if (response.data.status === 'success') {
        setAppointments(response.data.data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const startMeetingFlow = (id: number) => {
    setSelectedId(id);
    setShowCamera(true);
  };

  const handleCaptureSuccess = async (photoUri: string) => {
    setShowCamera(false);
    setIsStarting(true);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
          Alert.alert("Permission Error", "Location access is required.");
          setIsStarting(false);
          return;
      }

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
      formData.append('appointment_id', selectedId?.toString() || '');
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
        showAlert({ 
          title: "Meeting Started", 
          message: "Meeting started successfully! You can now proceed.", 
          type: 'success' 
        });
        fetchAppointments();
      } else {
        showAlert({ 
          title: "Start Error", 
          message: result.message || "Failed to start meeting", 
          type: 'error' 
        });
      }
    } catch (error: any) {
      showAlert({ 
        title: "Connection Error", 
        message: "Check your connection and try again.", 
        type: 'error' 
      });
    } finally {
      setIsStarting(false);
      setSelectedId(null);
    }
  };

  const filteredAppointments = appointments.filter((item: any) => {
    if (activeTab === 'all') return true;
    return item.status?.toLowerCase() === activeTab;
  });

  const stats = {
    completed: appointments.filter((a: any) => a.status?.toLowerCase() === 'completed').length,
    pending: appointments.filter((a: any) => a.status?.toLowerCase() === 'pending').length,
    extended: appointments.filter((a: any) => a.parent_appointment_id !== null).length,
  };

  const renderItem = ({ item }: { item: any }) => {
    const isPending = item.status?.toLowerCase() === 'pending';
    const isStarted = !!item.started_at;

    return (
      <View style={styles.card}>
        <TouchableOpacity 
          style={{ flex: 1 }}
          onPress={() => router.push(`/appointment/${item.id}`)}
        >
          <View style={styles.cardHeader}>
            <Text style={styles.clientName}>{item.client_name}</Text>
            <View style={[styles.statusBadge, { backgroundColor: item.status?.toLowerCase() === 'completed' ? '#4CAF50' : '#FF9800' }]}>
              <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
            </View>
          </View>
          <Text style={styles.time}><Text style={styles.label}>Time:</Text> {item.scheduled_at}</Text>
          <Text style={styles.address} numberOfLines={1}><Text style={styles.label}>Location:</Text> {item.client_address}</Text>
          
          {isStarted && isPending && (
            <View style={styles.startedBanner}>
               <Ionicons name="time" size={12} color="#4a69bd" />
               <Text style={styles.startedText}>Started at {item.started_at}</Text>
            </View>
          )}
        </TouchableOpacity>

        {isPending && !isStarted && (
          <TouchableOpacity 
            style={styles.startButton}
            onPress={() => startMeetingFlow(item.id)}
          >
            <Ionicons name="play-circle" size={24} color="white" />
            <Text style={styles.startButtonText}>START</Text>
          </TouchableOpacity>
        )}
        
        {isPending && isStarted && (
          <TouchableOpacity 
            style={[styles.startButton, { backgroundColor: '#44bd32' }]}
            onPress={() => router.push(`/appointment/${item.id}`)}
          >
            <Ionicons name="checkmark-circle" size={24} color="white" />
            <Text style={styles.startButtonText}>FINISH</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  if (showCamera) {
    return <SelfieVerification onCaptureSuccess={handleCaptureSuccess} title="START MEETING SELFIE" />;
  }

  return (
    <View style={styles.container}>
      <DoodleBackground />

      <Modal visible={isStarting} transparent>
          <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                  <ActivityIndicator size="large" color="#4a69bd" />
                  <Text style={{ marginTop: 10, fontWeight: 'bold' }}>Recording Start Location...</Text>
              </View>
          </View>
      </Modal>

      <View style={styles.tabContainer}>
        {['all', 'pending', 'completed'].map((tab) => (
          <TouchableOpacity 
            key={tab}
            onPress={() => setActiveTab(tab as any)}
            style={[styles.tabButton, activeTab === tab ? styles.activeTabButton : null]}
          >
            <Text style={[styles.tabButtonText, activeTab === tab ? styles.activeTabButtonText : null]}>
              {tab.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.summaryRow}>
        <View style={[styles.statBox, { borderLeftColor: '#4CAF50' }]}>
          <Text style={styles.statValue}>{stats.completed}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </View>
        <View style={[styles.statBox, { borderLeftColor: '#4a69bd' }]}>
          <Text style={styles.statValue}>{stats.extended}</Text>
          <Text style={styles.statLabel}>Extended</Text>
        </View>
        <View style={[styles.statBox, { borderLeftColor: '#FF9800' }]}>
          <Text style={styles.statValue}>{stats.pending}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#4a69bd" />
      ) : (
        <FlatList
          data={filteredAppointments}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {activeTab === 'all' ? 'No appointments for today.' : `No ${activeTab} appointments found.`}
            </Text>
          }
        />
      )}

      <TouchableOpacity 
        style={styles.fab}
        onPress={() => router.push('/new_appointment')}
      >
        <MaterialIcons name="add" size={30} color="white" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  tabContainer: { 
    flexDirection: 'row', 
    backgroundColor: '#eee', 
    borderRadius: 12, 
    padding: 4, 
    marginBottom: 20 
  },
  tabButton: { 
    flex: 1, 
    paddingVertical: 10, 
    alignItems: 'center', 
    borderRadius: 10 
  },
  activeTabButton: { 
    backgroundColor: 'white',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  tabButtonText: { 
    fontSize: 12, 
    fontWeight: 'bold', 
    color: '#7f8c8d' 
  },
  activeTabButtonText: { 
    color: '#4a69bd' 
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
    gap: 10
  },
  statBox: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 10,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    borderLeftWidth: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2f3640',
  },
  statLabel: {
    fontSize: 10,
    color: '#7f8c8d',
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, color: '#2f3640' },
  card: { 
    backgroundColor: 'white', 
    padding: 15, 
    borderRadius: 12, 
    marginBottom: 15,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 5, elevation: 3,
    flexDirection: 'row',
    alignItems: 'center'
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  clientName: { fontSize: 18, fontWeight: 'bold', color: '#2f3640' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusText: { color: 'white', fontSize: 10, fontWeight: 'bold' },
  time: { fontSize: 14, color: '#7f8c8d', marginBottom: 5 },
  address: { fontSize: 14, color: '#7f8c8d' },
  label: { fontWeight: 'bold', color: '#2f3640' },
  empty: { textAlign: 'center', marginTop: 50, color: '#95a5a6' },
  fab: {
    position: 'absolute',
    bottom: 30,
    right: 30,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#4a69bd',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    zIndex: 100
  },
  startButton: {
    backgroundColor: '#4a69bd',
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    minWidth: 70
  },
  startButtonText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 4
  },
  startedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    padding: 5,
    backgroundColor: '#f0f4ff',
    borderRadius: 5
  },
  startedText: {
    fontSize: 10,
    color: '#4a69bd',
    marginLeft: 5,
    fontWeight: 'bold'
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  modalContent: {
    backgroundColor: 'white',
    padding: 30,
    borderRadius: 20,
    alignItems: 'center'
  }
});
