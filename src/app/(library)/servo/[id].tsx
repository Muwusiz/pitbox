import { useLocalSearchParams, useRouter } from 'expo-router';

import { PartDeleted } from '@/components/part-deleted';
import { ServoForm } from '@/components/servo-form';
import { useServo } from '@/data/store';

export default function EditServoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const servo = useServo(id);

  return servo ? (
    <ServoForm servoId={id} onDone={() => router.back()} />
  ) : (
    <PartDeleted kind="servo" />
  );
}
