import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

const DOODLE_ICONS = [
  'calendar-outline', 'location-outline', 'mic-outline', 'time-outline',
  'chatbubble-outline', 'camera-outline', 'briefcase-outline', 'shield-checkmark-outline',
  'checkmark-done-outline', 'people-outline', 'notifications-outline', 'document-text-outline'
];

export default function DoodleBackground() {
  const doodles = [
    { name: 'calendar-outline', size: 160, top: -30, right: -40, opacity: 0.1, rotate: '-15deg' },
    { name: 'location-outline', size: 140, top: '25%', left: -40, opacity: 0.1, rotate: '20deg' },
    { name: 'mic-outline', size: 100, bottom: '30%', right: -20, opacity: 0.08, rotate: '0deg' },
    { name: 'shield-checkmark-outline', size: 200, bottom: -60, left: -50, opacity: 0.08, rotate: '-10deg' },
    { name: 'time-outline', size: 130, bottom: '10%', right: -30, opacity: 0.05, rotate: '15deg' },
    { name: 'briefcase-outline', size: 110, top: '15%', right: '15%', opacity: 0.05, rotate: '5deg' }
  ];

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: -1, backgroundColor: '#fcfdfe' }]} pointerEvents="none">
      {doodles.map((d, i) => (
        <Ionicons
          key={i}
          name={d.name as any}
          size={d.size}
          color="#cbd5e1"
          style={{
            position: 'absolute',
            top: d.top as any,
            bottom: d.bottom as any,
            left: d.left as any,
            right: d.right as any,
            opacity: d.opacity,
            transform: [{ rotate: d.rotate }]
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({}); // No longer needed
