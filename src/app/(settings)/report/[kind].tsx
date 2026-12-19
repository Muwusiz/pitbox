import { useLocalSearchParams } from 'expo-router';

import { ReportForm } from '@/components/report-form';

export default function ReportScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();

  return <ReportForm kind={kind === 'idea' ? 'idea' : 'problem'} />;
}
