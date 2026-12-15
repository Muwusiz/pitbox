import { useRouter } from 'expo-router';

import { EscForm } from '@/components/esc-form';

export default function NewEscScreen() {
  const router = useRouter();

  return <EscForm onDone={() => router.back()} />;
}
