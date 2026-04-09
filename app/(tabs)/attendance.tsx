import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Modal, Pressable } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import api, { getUserId } from '../../services/api';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import DoodleBackground from '../../components/DoodleBackground';

export default function AttendanceChartScreen() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Record<string, { duration: string; is_holiday: boolean; holiday_name?: string }>>({});
  const [apiStats, setApiStats] = useState({ today: 31, total_holidays: 0 });
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [selectedHoliday, setSelectedHoliday] = useState<{ day: number; name: string } | null>(null);

  const months = [
    { label: 'January', value: 1 }, { label: 'February', value: 2 },
    { label: 'March', value: 3 }, { label: 'April', value: 4 },
    { label: 'May', value: 5 }, { label: 'June', value: 6 },
    { label: 'July', value: 7 }, { label: 'August', value: 8 },
    { label: 'September', value: 9 }, { label: 'October', value: 10 },
    { label: 'November', value: 11 }, { label: 'December', value: 12 }
  ];

  const years = [2023, 2024, 2025, 2026];

  const fetchData = async () => {
    try {
      setLoading(true);
      const userId = await getUserId();
      const response = await api.get(`/get_attendance_summary.php?user_id=${userId}&month=${month}&year=${year}`);
      if (response.data.status === 'success') {
        setData(response.data.data);
        setApiStats({
          today: response.data.today,
          total_holidays: response.data.total_holidays
        });
      }
    } catch (error) {
      console.error('Failed to fetch attendance summary', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [month, year]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <View style={styles.container}>
      <DoodleBackground />
      {/* Filter Section */}
      <View style={styles.filterCard}>
        <View style={styles.pickerContainer}>
          <Text style={styles.pickerLabel}>Month</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={month}
              onValueChange={(v: number) => setMonth(v)}
              style={styles.picker}
              dropdownIconColor="#4a69bd"
            >
              {months.map((m) => (
                <Picker.Item key={m.value} label={m.label} value={m.value} color="#333" />
              ))}
            </Picker>
          </View>
        </View>

        <View style={styles.pickerContainer}>
          <Text style={styles.pickerLabel}>Year</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={year}
              onValueChange={(v: number) => setYear(v)}
              style={styles.picker}
              dropdownIconColor="#4a69bd"
            >
              {years.map((y) => (
                <Picker.Item key={y} label={y.toString()} value={y} color="#333" />
              ))}
            </Picker>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4a69bd" />
          <Text style={styles.loadingText}>Analyzing records... v1.5</Text>
        </View>
      ) : (
        <ScrollView style={styles.content}>
          <View style={styles.grid}>
            {daysArray.map((day) => {
              const dayData = data[day.toString()] || { duration: "-", is_holiday: false };
              const hasWork = dayData.duration !== '-';
              const isHoliday = dayData.is_holiday;
              const isAbsent = !hasWork && !isHoliday && day <= apiStats.today;
              
              return (
                <TouchableOpacity 
                  key={day} 
                  activeOpacity={isHoliday ? 0.7 : 1}
                  onPress={() => isHoliday && setSelectedHoliday({ day, name: dayData.holiday_name || 'Organization Holiday' })}
                  style={[styles.dayCell, isHoliday ? styles.holidayCell : null]}
                >
                  <View style={[
                    styles.dayHeader, 
                    hasWork ? styles.dayHeaderActive : (isHoliday ? styles.dayHeaderHoliday : (isAbsent ? styles.dayHeaderAbsent : null))
                  ]}>
                    <Text style={[
                      styles.dayText, 
                      hasWork ? styles.whiteText : (isHoliday ? styles.holidayText : (isAbsent ? styles.absentText : null))
                    ]}>
                      {day}
                      {isHoliday && !hasWork ? " H" : ""}
                    </Text>
                  </View>
                  <Text style={[
                    styles.durationText, 
                    isHoliday && !hasWork ? styles.holidayText : (isAbsent ? styles.absentText : null)
                  ]}>
                    {dayData.duration}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          
          <View style={styles.summaryContainer}>
            <View style={[styles.statCard, { borderLeftColor: '#4a69bd' }]}>
              <Text style={styles.statValue}>
                {(() => {
                  const totalSeconds = Object.values(data).reduce((acc, d) => {
                    if (d.duration === '-') return acc;
                    const [h, m] = d.duration.split(':').map(Number);
                    return acc + (h * 3600) + (m * 60);
                  }, 0);
                  const h = Math.floor(totalSeconds / 3600);
                  const m = Math.floor((totalSeconds % 3600) / 60);
                  return `${h}h ${m}m`;
                })()}
              </Text>
              <Text style={styles.statLabel}>Total Worked</Text>
            </View>

            <View style={[styles.statCard, { borderLeftColor: '#2ecc71' }]}>
              <Text style={styles.statValue}>
                {Object.values(data).filter(d => d.duration !== '-').length}
              </Text>
              <Text style={styles.statLabel}>Worked Days</Text>
            </View>

            <View style={[styles.statCard, { borderLeftColor: '#e74c3c' }]}>
              <Text style={styles.statValue}>
                {(() => {
                  const workedDays = Object.values(data).filter((d, idx) => (idx + 1) <= apiStats.today && d.duration !== '-').length;
                  const absent = Math.max(0, apiStats.today - workedDays - apiStats.total_holidays);
                  return absent;
                })()}
              </Text>
              <Text style={styles.statLabel}>Absent Days</Text>
            </View>
          </View>
          
          <View style={styles.footer}>
            <View style={styles.legendItem}>
               <View style={[styles.dot, { backgroundColor: '#4a69bd' }]} />
               <Text style={styles.legendText}>Duty Logged</Text>
            </View>
            <View style={styles.legendItem}>
               <View style={[styles.dot, { backgroundColor: '#6c5ce7' }]} />
               <Text style={styles.legendText}>Holiday/Off</Text>
            </View>
            <View style={styles.legendItem}>
               <View style={[styles.dot, { backgroundColor: '#eee' }]} />
               <Text style={styles.legendText}>No Log</Text>
            </View>
          </View>
        </ScrollView>
      )}

      <Modal
        animationType="slide"
        transparent={true}
        visible={!!selectedHoliday}
        onRequestClose={() => setSelectedHoliday(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedHoliday(null)}>
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetSubtitle}>Organization Holiday Info</Text>
            <Text style={styles.sheetTitle}>
              Day {selectedHoliday?.day}: <Text style={styles.holidayNameThin}>{selectedHoliday?.name}</Text>
            </Text>
            <TouchableOpacity style={styles.closeSheetBtn} onPress={() => setSelectedHoliday(null)}>
              <Text style={styles.closeSheetText}>Close</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filterCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    padding: 15,
    margin: 15,
    borderRadius: 15,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    gap: 15,
  },
  pickerContainer: { flex: 1 },
  label: { fontSize: 10, fontWeight: 'bold', color: '#888', textTransform: 'uppercase', marginBottom: 5 },
  pickerLabel: { 
    fontSize: 12, 
    fontWeight: '900', 
    color: '#303f9f', 
    textTransform: 'uppercase', 
    marginBottom: 6, 
    paddingLeft: 4,
    letterSpacing: 0.5
  },
  pickerWrapper: { 
    backgroundColor: '#ffffff', 
    borderRadius: 14, 
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#e0e0e0',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
  },
  picker: { height: 50, color: '#000' },
  content: { flex: 1, paddingHorizontal: 15 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingBottom: 20,
  },
  dayCell: {
    width: '18%', 
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
    alignItems: 'center',
    paddingBottom: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  holidayCell: {
    backgroundColor: '#f5f3ff',
    borderColor: '#d1c4e9',
  },
  dayHeader: {
    width: '100%',
    paddingVertical: 6,
    alignItems: 'center',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: '#f1f3f4',
    marginBottom: 5,
  },
  dayHeaderActive: { backgroundColor: '#4a69bd' },
  dayHeaderHoliday: { backgroundColor: '#ede7f6' },
  dayHeaderAbsent: { backgroundColor: '#ffebee' },
  dayText: { fontSize: 13, fontWeight: 'bold', color: '#212121' },
  whiteText: { color: '#ffffff' },
  durationText: { fontSize: 11, fontWeight: '800', color: '#424242' },
  holidayText: { color: '#673ab7', fontStyle: 'italic', fontWeight: 'bold' },
  absentText: { color: '#c62828', fontWeight: 'bold' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#666', fontStyle: 'italic' },
  footer: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    gap: 20, 
    marginBottom: 30,
    marginTop: 10 
  },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
  legendText: { fontSize: 12, color: '#616161', fontWeight: '600' },
  summaryContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
    marginTop: 10,
    gap: 10
  },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    borderLeftWidth: 5,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '900',
    color: '#000',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 10,
    color: '#757575',
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 30,
    alignItems: 'center',
    elevation: 20,
  },
  sheetHandle: {
    width: 40,
    height: 5,
    backgroundColor: '#eee',
    borderRadius: 3,
    marginBottom: 20,
  },
  sheetSubtitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#6c5ce7',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  sheetTitle: {
    fontSize: 20,
    color: '#333',
    textAlign: 'center',
    marginBottom: 25,
  },
  holidayNameThin: {
    fontWeight: '300',
    color: '#6c5ce7',
  },
  closeSheetBtn: {
    backgroundColor: '#f8f9fa',
    paddingVertical: 12,
    paddingHorizontal: 40,
    borderRadius: 15,
  },
  closeSheetText: {
    color: '#666',
    fontWeight: 'bold',
    fontSize: 14,
  }
});
