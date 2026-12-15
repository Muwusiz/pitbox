import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { EscForm } from '@/components/esc-form';
import { useEsc } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function EditEscScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const esc = useEsc(id);

  if (!esc) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This ESC was deleted</Text>
      </View>
    );
  }

  return <EscForm escId={id} onDone={() => router.back()} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  message: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});
