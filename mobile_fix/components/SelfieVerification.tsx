import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

interface SelfieVerificationProps {
  onCaptureSuccess: (photoUri: string) => void;
  title?: string;
}

export default function SelfieVerification({ 
    onCaptureSuccess, 
    title = "SMILE FOR A SELFIE"
}: SelfieVerificationProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const cameraRef = useRef<any>(null);
  
  const isVerifyingRef = useRef(false);
  const isCameraReadyRef = useRef(false);

  useEffect(() => {
    if (!permission) requestPermission();
  }, [permission]);

  const capturePhoto = async () => {
    if (cameraRef.current && isCameraReadyRef.current && !isVerifyingRef.current) {
      isVerifyingRef.current = true;
      setIsVerifying(true);
      
      try {
        // Immediate visual feedback is key
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.4,
          base64: false,
        });
        
        onCaptureSuccess(photo.uri);
      } catch (e) {
        isVerifyingRef.current = false;
        setIsVerifying(false);
        console.error("Capture Error", e);
        Alert.alert("Capture Error", "Could not take photo. Please try again.");
      }
    }
  };

  if (!permission || !permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>Camera access is required for verification.</Text>
        <TouchableOpacity style={styles.btn} onPress={requestPermission}>
          <Text style={styles.btnText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing="front"
        onCameraReady={() => {
            isCameraReadyRef.current = true;
            setIsCameraReady(true);
        }}
      />
      
      <View style={styles.overlay}>
        <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>Tap the button below to take your photo</Text>
        </View>

        <View style={styles.captureCircleContainer}>
            <View style={styles.innerCircle}>
                {isVerifying ? (
                    <ActivityIndicator size="large" color="#ffffff" />
                ) : (
                    <MaterialIcons name="face" size={80} color="white" />
                )}
            </View>
        </View>

        <View style={styles.footer}>
            {!isVerifying ? (
                <TouchableOpacity style={styles.manualBtn} onPress={capturePhoto} disabled={!isCameraReady}>
                    <LinearGradient
                        colors={['#4a69bd', '#6a89cc']}
                        style={styles.manualBtnGradient}
                    >
                        <MaterialIcons name="camera" size={24} color="white" />
                        <Text style={styles.manualText}>TAKE SELFIE</Text>
                    </LinearGradient>
                </TouchableOpacity>
            ) : (
                <View style={styles.processingContainer}>
                    <ActivityIndicator color="white" style={{ marginRight: 10 }} />
                    <Text style={styles.verifyingText}>Compressing & Moving to next page...</Text>
                </View>
            )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'black', justifyContent: 'center', alignItems: 'center' },
  camera: { width: '100%', height: '100%' },
  overlay: { 
    ...StyleSheet.absoluteFillObject, 
    backgroundColor: 'rgba(0,0,0,0.3)', 
    justifyContent: 'space-between',
    paddingVertical: 60,
    alignItems: 'center'
  },
  header: { alignItems: 'center' },
  title: { color: 'white', fontSize: 24, fontWeight: 'bold', letterSpacing: 1 },
  subtitle: { color: 'rgba(255,255,255,0.8)', fontSize: 14, marginTop: 5 },
  captureCircleContainer: {
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerCircle: {
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(74, 105, 189, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)'
  },
  footer: { width: '100%', alignItems: 'center', paddingBottom: 20 },
  manualBtn: {
    width: '80%',
    borderRadius: 30,
    overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 10
  },
  manualBtnGradient: {
    flexDirection: 'row',
    paddingVertical: 18,
    paddingHorizontal: 30,
    alignItems: 'center',
    justifyContent: 'center'
  },
  manualText: { color: 'white', fontSize: 20, fontWeight: 'bold', marginLeft: 10, letterSpacing: 1 },
  verifyingText: { color: 'white', fontSize: 16, fontWeight: '600' },
  processingContainer: { flexDirection: 'row', alignItems: 'center' },
  text: { color: 'white', fontSize: 16, marginBottom: 20 },
  btn: { backgroundColor: '#4a69bd', paddingHorizontal: 30, paddingVertical: 15, borderRadius: 10 },
  btnText: { color: 'white', fontWeight: 'bold' }
});
