import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import storage from '../../services/storage';
import api from '../../services/api';
import DoodleBackground from '../../components/DoodleBackground';

export default function AppointmentsScreen() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'completed'>('all');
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

  const filteredAppointments = appointments.filter((item: any) => {
    if (activeTab === 'all') return true;
    return item.status === activeTab;
  });

  const stats = {
    completed: appointments.filter((a: any) => a.status === 'completed').length,
    pending: appointments.filter((a: any) => a.status === 'pending').length,
    extended: appointments.filter((a: any) => a.parent_appointment_id !== null).length,
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.card}
      onPress={() => router.push(`/appointment/${item.id}`)}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.clientName}>{item.client_name}</Text>
        <View style={[styles.statusBadge, { backgroundColor: item.status === 'completed' ? '#4CAF50' : '#FF9800' }]}>
          <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
        </View>
      </View>
      <Text style={styles.time}><Text style={styles.label}>Time:</Text> {item.scheduled_at}</Text>
      <Text style={styles.address} numberOfLines={1}><Text style={styles.label}>Location:</Text> {item.client_address}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <DoodleBackground />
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
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 5, elevation: 3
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
  }
});
