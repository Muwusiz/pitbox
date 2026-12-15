import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ServoForm } from '@/components/servo-form';
import { useServo } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function EditServoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const servo = useServo(id);

  if (!servo) {
    return (
      <View style={styles.screen}>
        <Text style={styles.message}>This servo was deleted</Text>
      </View>
    );
  }

  return <ServoForm servoId={id} onDone={() => router.back()} />;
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
