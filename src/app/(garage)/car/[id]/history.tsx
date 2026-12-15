import { useLocalSearchParams } from 'expo-router';

import { HistoryList } from '@/components/history-list';

export default function HistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <HistoryList carId={id} />;
}
