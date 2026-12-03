//ELABORADO POR: ROBERTO URIAS GAXIOLA
//PARA LA MATERIA DE: DESARROLLO DE APLICACIONES MOVILES
//DIC - 02 - 2026
import { useEffect, useRef, useState } from 'react';
import {
  Alert, Animated, Platform, Pressable, StyleSheet, Text, ToastAndroid, Vibration, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

export default function DetailScreen({ route }) {
  const { name, phone, email } = route.params;
  const [iosToast, setIosToast] = useState(null);
  const opacity = useRef(new Animated.Value(0)).current;

  // haptica suave al abrir el detalle
  useEffect(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  // toast android solo para android, para iOS se hace un toast custom 
  const showToast = (message) => {
    if (Platform.OS === 'android') {
      ToastAndroid.show(message, ToastAndroid.SHORT);
      return;
    }
    setIosToast(message);
    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.delay(1500),
      Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start(() => setIosToast(null));
  };

  const copyEmail = async () => {
    try {
      await Clipboard.setStringAsync(email);
      showToast('Correo copiado');
    } catch (e) {
      Alert.alert('Error', 'No se pudo copiar el correo.');
    }
  };

  const onDelete = () => {
    Vibration.vibrate(); 
    Alert.alert('Atención', 'No puedes borrar contactos'); //no borra nada
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <Text style={styles.label}>Nombre</Text>
      <Text style={styles.value}>{name}</Text>

      <Text style={styles.label}>Teléfono</Text>
      <Text style={styles.value}>{phone || 'Sin teléfono'}</Text>

      <Text style={styles.label}>Correo</Text>
      <Text style={styles.value}>{email || 'Sin correo'}</Text>

      <Pressable
        style={[styles.button, !email && styles.disabled]}
        onPress={copyEmail}
        disabled={!email}
      >
        <Text style={styles.buttonText}>Copiar correo</Text>
      </Pressable>

      <Pressable style={[styles.button, styles.danger]} onPress={onDelete}>
        <Text style={styles.buttonText}>Borrar</Text>
      </Pressable>

      {iosToast && (
        <Animated.View style={[styles.toast, { opacity }]} pointerEvents="none">
          <Text style={styles.toastText}>{iosToast}</Text>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: '#fff' },
  label: { fontSize: 13, color: '#888', marginTop: 16 },
  value: { fontSize: 20, marginTop: 2 },
  button: { backgroundColor: '#007AFF', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 28 },
  danger: { backgroundColor: '#FF3B30', marginTop: 12 },
  disabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  toast: {
    position: 'absolute', bottom: 40, alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.8)', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 20,
  },
  toastText: { color: '#fff' },
});