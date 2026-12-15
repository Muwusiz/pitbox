import { useLocalSearchParams } from 'expo-router';

import { JoinGarageForm } from '@/components/join-garage-form';

/** Also opened by an invite link: pitbox://join?code=... */
export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();

  return <JoinGarageForm key={code} code={code} />;
}
