import { useRouter } from 'expo-router';

import { ServoForm } from '@/components/servo-form';

export default function NewServoScreen() {
  const router = useRouter();

  return <ServoForm onDone={() => router.back()} />;
}
