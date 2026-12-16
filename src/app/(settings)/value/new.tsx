import { useLocalSearchParams } from 'expo-router';

import { CustomValueForm } from '@/components/custom-value-form';
import type { LayoutSectionKey } from '@/data/layout';

export default function NewValueScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();

  return <CustomValueForm section={section as LayoutSectionKey | undefined} />;
}
