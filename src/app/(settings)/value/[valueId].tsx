import { useLocalSearchParams } from 'expo-router';

import { CustomValueForm } from '@/components/custom-value-form';
import { getCustomField } from '@/data/custom-fields';
import { useDb } from '@/data/store';

export default function EditValueScreen() {
  const { valueId } = useLocalSearchParams<{ valueId: string }>();
  const field = getCustomField(useDb(), valueId);

  return field ? <CustomValueForm field={field} /> : null;
}
