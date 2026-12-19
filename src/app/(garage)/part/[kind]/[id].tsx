import { useLocalSearchParams, useRouter } from 'expo-router';

import { EscForm } from '@/components/esc-form';
import { PartDeleted } from '@/components/part-deleted';
import { ServoForm } from '@/components/servo-form';
import { useEsc, useServo } from '@/data/store';

/** A library part found by the garage's search, in the same sheet as in the library. */
export default function PartScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const router = useRouter();
  const esc = useEsc(kind === 'esc' ? id : undefined);
  const servo = useServo(kind === 'servo' ? id : undefined);

  if (esc) {
    return <EscForm escId={id} onDone={() => router.back()} />;
  }

  return servo ? (
    <ServoForm servoId={id} onDone={() => router.back()} />
  ) : (
    <PartDeleted kind={kind === 'esc' ? 'esc' : 'servo'} />
  );
}
