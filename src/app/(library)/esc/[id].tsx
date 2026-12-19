import { useLocalSearchParams, useRouter } from 'expo-router';

import { EscForm } from '@/components/esc-form';
import { PartDeleted } from '@/components/part-deleted';
import { useEsc } from '@/data/store';

export default function EditEscScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const esc = useEsc(id);

  return esc ? <EscForm escId={id} onDone={() => router.back()} /> : <PartDeleted kind="esc" />;
}
