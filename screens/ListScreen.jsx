//ELABORADO POR: ROBERTO URIAS GAXIOLA
//PARA LA MATERIA DE: DESARROLLO DE APLICACIONES MOVILES
//DIC - 02 - 2026
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, AppState, FlatList, Linking, PanResponder, Pressable,
  RefreshControl, StyleSheet, Text, Vibration, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ExpoContacts from 'expo-contacts';
import * as Haptics from 'expo-haptics';

const { Contact } = ExpoContacts; 
const PAGE_SIZE = 50;
const FIELDS = ['fullName', 'phones', 'emails']; 


const normalize = (c) => ({
  id: String(c.id),
  fullName: c.fullName || [c.givenName, c.familyName].filter(Boolean).join(' ') || null,
  phones: c.phones ?? [],
  emails: c.emails ?? [],
});

async function fetchPage(offset) {
  const options = {
    limit: PAGE_SIZE,
    offset,
    sortOrder: ExpoContacts.ContactsSortOrder?.GivenName ?? 'givenName',
  };

  if (!Contact) {
    
    const { data } = await ExpoContacts.getContactsAsync({
      fields: [ExpoContacts.Fields.Name, ExpoContacts.Fields.PhoneNumbers, ExpoContacts.Fields.Emails],
      pageSize: PAGE_SIZE,
      pageOffset: offset,
      sort: ExpoContacts.SortTypes.FirstName,
    });
    return data.map((c) => normalize({
      id: c.id,
      fullName: c.name,
      phones: c.phoneNumbers,
      emails: (c.emails ?? []).map((e) => ({ address: e.email })),
    }));
  }

  const errors = [];

  try {
    const details = await Contact.getAllDetails(FIELDS, options);
    return details.map(normalize);
  } catch (e) {
    errors.push(`getAllDetails: ${e?.message ?? e}`);
  }

  try {
    const list = await Contact.getAll(options);
    return await Promise.all(
      list.map(async (c) => {
        const [fullName, phones, emails] = await Promise.all([
          c.getFullName(), c.getPhones(), c.getEmails(),
        ]);
        return normalize({ id: c.id, fullName, phones, emails });
      })
    );
  } catch (e) {
    errors.push(`getAll: ${e?.message ?? e}`);
  }

  throw new Error(errors.join('\n'));
}

const ACTION_WIDTH = 110;


function SwipeRow({ title, actionLabel, onAction, leftLabel, onLeftAction, onPress }) {
  const translateX = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);

  const animateTo = (to) => {
    offset.current = to;
    Animated.spring(translateX, { toValue: to, useNativeDriver: true, bounciness: 0 }).start();
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        translateX.setValue(Math.min(ACTION_WIDTH, Math.max(-ACTION_WIDTH, offset.current + g.dx)));
      },
      onPanResponderRelease: (_, g) => {
        const x = offset.current + g.dx;
        if (x < -ACTION_WIDTH / 2) animateTo(-ACTION_WIDTH);
        else if (x > ACTION_WIDTH / 2) animateTo(ACTION_WIDTH);
        else animateTo(0);
      },
      onPanResponderTerminate: () => animateTo(offset.current),
    })
  ).current;

  return (
    <View>
      <View style={styles.leftActionWrap}>
        <Pressable
          style={styles.deleteAction}
          onPress={() => {
            animateTo(0);
            onLeftAction();
          }}
        >
          <Text style={styles.actionText}>{leftLabel}</Text>
        </Pressable>
      </View>
      <View style={styles.actionWrap}>
        <Pressable
          style={styles.action}
          onPress={() => {
            animateTo(0);
            onAction();
          }}
        >
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      </View>
      <Animated.View style={{ transform: [{ translateX }], backgroundColor: '#fff' }} {...pan.panHandlers}>
        <Pressable
          style={styles.row}
          onPress={() => {
            if (offset.current !== 0) animateTo(0);
            else onPress();
          }}
        >
          <Text style={styles.name}>{title}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export default function ListScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); 
  const [limited, setLimited] = useState(false); 
  const [refreshing, setRefreshing] = useState(false);
  const hasMore = useRef(true);
  const busy = useRef(false);
  const offset = useRef(0);

  const loadMore = useCallback(async () => {
    if (busy.current || !hasMore.current) return;
    busy.current = true;
    try {
      const batch = await fetchPage(offset.current);
      offset.current += batch.length;
      if (batch.length < PAGE_SIZE) hasMore.current = false;
      setContacts((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...batch.filter((c) => !seen.has(c.id))];
      });
    } catch (e) {
      hasMore.current = false;
      setError({ message: `No se pudieron cargar los contactos:\n${e?.message ?? e}`, canOpenSettings: false });
    } finally {
      busy.current = false;
    }
  }, []);

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    setContacts([]);
    offset.current = 0;
    hasMore.current = true;
    try {
      const perm = await ExpoContacts.requestPermissionsAsync();
      if (perm.status !== 'granted') {
        setError({
          message:
            'Necesitamos acceso a tus contactos para poder mostrarlos en la lista. ' +
            'Sin este permiso la app no puede funcionar. Puedes activarlo en Ajustes.',
          canOpenSettings: true,
        });
        return;
      }
      setLimited(perm.accessPrivileges === 'limited');
      await loadMore();
    } catch (e) {
      setError({ message: `Error al pedir el permiso:\n${e?.message ?? e}`, canOpenSettings: false });
    } finally {
      setLoading(false);
    }
  }, [loadMore]);

  useEffect(() => {
    start();
  }, [start]);

  
  const onRefresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    try {
      const perm = await ExpoContacts.requestPermissionsAsync();
      if (perm.status !== 'granted') {
        setError({
          message:
            'Necesitamos acceso a tus contactos para poder mostrarlos en la lista. ' +
            'Sin este permiso la app no puede funcionar. Puedes activarlo en Ajustes.',
          canOpenSettings: true,
        });
        return;
      }
      setLimited(perm.accessPrivileges === 'limited');
      
      const [batch] = await Promise.all([fetchPage(0), new Promise((r) => setTimeout(r, 600))]);
      offset.current = batch.length;
      hasMore.current = batch.length >= PAGE_SIZE;
      setContacts(batch);
    } catch (e) {
      setError({ message: `No se pudieron recargar los contactos:\n${e?.message ?? e}`, canOpenSettings: false });
    } finally {
      busy.current = false;
      setRefreshing(false);
    }
  }, []);

  
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && error?.canOpenSettings) start();
    });
    return () => sub.remove();
  }, [error, start]);

  const pickMoreContacts = async () => {
    try {
      await Contact.presentAccessPicker(); // iOS 18+ el usuario elige que contactos compartir
    } catch (e) {
      setError({ message: `No se pudo abrir el selector:\n${e?.message ?? e}`, canOpenSettings: false });
      return;
    }
    start();
  };

  const onRowPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const openDetail = (contact) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate('Detalle', {
      name: contact.fullName || 'Sin nombre',
      phone: contact.phones?.[0]?.number ?? null,
      email: contact.emails?.[0]?.address ?? null,
    });
  };

  const onDelete = () => {
    Vibration.vibrate();
    Alert.alert('Atención', 'No puedes borrar contactos'); // no se borra nada
  };

  const renderItem = ({ item }) => (
    <SwipeRow
      title={item.fullName || 'Sin nombre'}
      actionLabel="Ver detalle"
      onAction={() => openDetail(item)}
      leftLabel="Eliminar"
      onLeftAction={onDelete}
      onPress={onRowPress}
    />
  );

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  }

  if (error) {
    return (
      <View style={[styles.center, { padding: 24 }]}>
        <Text style={styles.errorText}>{error.message}</Text>
        <Pressable style={styles.button} onPress={start}>
          <Text style={styles.buttonText}>Reintentar</Text>
        </Pressable>
        {error.canOpenSettings && (
          <Pressable style={[styles.button, styles.buttonSecondary]} onPress={() => Linking.openSettings()}>
            <Text style={[styles.buttonText, { color: '#007AFF' }]}>Abrir Ajustes</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {limited && (
        <Pressable style={styles.banner} onPress={pickMoreContacts}>
          <Text style={styles.bannerText}>
            Acceso limitado: solo ves los contactos que elegiste. Toca aquí para elegir más.
          </Text>
        </Pressable>
      )}
      <FlatList
        data={contacts}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        contentContainerStyle={{ paddingBottom: insets.bottom }}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={<Text style={styles.empty}>No hay contactos para mostrar.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { backgroundColor: '#fff', paddingVertical: 16, paddingHorizontal: 20 },
  name: { fontSize: 17 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: '#ccc' },
  leftActionWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, width: ACTION_WIDTH },
  deleteAction: { flex: 1, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center' },
  actionWrap: { position: 'absolute', top: 0, bottom: 0, right: 0, width: ACTION_WIDTH },
  action: { flex: 1, backgroundColor: '#007AFF', alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#fff', fontWeight: '600' },
  errorText: { fontSize: 15, textAlign: 'center', marginBottom: 20 },
  button: { backgroundColor: '#007AFF', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 10, marginTop: 8 },
  buttonSecondary: { backgroundColor: 'transparent' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  empty: { textAlign: 'center', marginTop: 40, color: '#888' },
  banner: { backgroundColor: '#FFF4CC', padding: 12 },
  bannerText: { color: '#6B5800', textAlign: 'center' },
});