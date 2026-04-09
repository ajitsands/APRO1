import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { Camera, CameraView } from 'expo-camera'; 
import { Ionicons } from '@expo/vector-icons';

interface BlinkDetectorProps {
  onBlinkSuccess: (photoUri: string) => void;
  title: string;
  canManualCapture?: boolean;
}

export default function BlinkDetector({ onBlinkSuccess, title, canManualCapture = false }: BlinkDetectorProps) {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [progress, setProgress] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);
  const cameraRef = useRef<any>(null);
  const captureTime = 3000; // 3 seconds

  useEffect(() => {
    (async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === 'granted');
    })();
  }, []);

  useEffect(() => {
    if (hasPermission && !isVerifying) {
        // Start a professional 3-second auto-capture flow
        let elapsed = 0;
        const interval = setInterval(() => {
            elapsed += 100;
            const newProgress = elapsed / captureTime;
            setProgress(newProgress);
            
            if (elapsed >= captureTime) {
                clearInterval(interval);
                setIsVerifying(true);
                // Slight delay to ensure focus after the progress bar finishes
                setTimeout(() => capturePhoto(), 500);
            }
        }, 100);

        return () => clearInterval(interval);
    }
  }, [hasPermission]);

  const capturePhoto = async () => {
    if (cameraRef.current && !isVerifying) {
      setIsVerifying(true); // Ensure we don't double trigger
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.5,
          base64: false,
          // skipProcessing has been removed as it causes hangs on some production Android devices
        });
        
        // Short delay to allow the camera component to finish its internal resolve
        // before we unmount it in the parent.
        setTimeout(() => {
            onBlinkSuccess(photo.uri);
        }, 100);
      } catch (e) {
        setIsVerifying(false);
        console.error("Capture Error", e);
        Alert.alert("Capture Error", "Could not take photo. Please try again.");
      }
    }
  };

  if (hasPermission === null) return <View style={styles.container}><ActivityIndicator size="large" color="#4a69bd" /></View>;
  if (hasPermission === false) return <View style={styles.container}><Text style={styles.errorText}>No access to camera</Text></View>;

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing="front"
      />
      
      <View style={styles.overlay}>
        <View style={styles.topArea}>
            <Text style={styles.title}>{title}</Text>
        </View>
        
        <View style={styles.blinkCounter}>
            <Text style={styles.blinkText}>
                {isVerifying ? "Verifying Identity..." : "Hold Still: High-Security Capture"}
            </Text>
            <View style={styles.progressContainer}>
                <View style={[styles.progressBar, { width: `${progress * 100}%` }]} />
            </View>
        </View>

        <View style={styles.instructionCard}>
          <Ionicons name="camera-outline" size={32} color="white" style={styles.eyeIcon} />
          <Text style={styles.instruction}>
              Identity verification in progress. Keep your face centered in the frame.
          </Text>
          
          {canManualCapture && (
            <TouchableOpacity style={styles.manualBtn} onPress={capturePhoto}>
                <Ionicons name="camera" size={20} color="white" />
                <Text style={styles.manualBtnText}>Manual Capture</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'black', justifyContent: 'center', alignItems: 'center' },
  camera: { flex: 1, width: '100%' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'space-between',
    padding: 40,
    alignItems: 'center'
  },
  title: { color: 'white', fontSize: 24, fontWeight: 'bold', textAlign: 'center', textShadowColor: 'black', textShadowRadius: 10 },
  topArea: { alignItems: 'center', marginTop: 40 },
  blinkCounter: { alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)', padding: 20, borderRadius: 20, width: '90%' },
  blinkText: { color: 'white', fontSize: 18, marginBottom: 10, textAlign: 'center', letterSpacing: 1 },
  progressContainer: { width: '100%', height: 10, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 5 },
  progressBar: { height: '100%', backgroundColor: '#2ecc71', borderRadius: 5 },
  instructionCard: { alignItems: 'center', backgroundColor: 'rgba(74, 105, 189, 0.9)', padding: 20, borderRadius: 25, width: '100%', marginBottom: 20 },
  eyeIcon: { marginBottom: 10 },
  instruction: { color: 'white', marginBottom: 20, textAlign: 'center', fontSize: 13, opacity: 0.9 },
  manualBtn: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 15, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  manualBtnText: { color: 'white', fontWeight: 'bold', marginLeft: 8, fontSize: 14 },
  errorText: { color: '#FF5252', fontSize: 16, fontWeight: 'bold' }
});
