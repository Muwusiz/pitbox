import { Stack, useLocalSearchParams } from 'expo-router';

import { CopyValueList } from '@/components/copy-value-list';
import { fieldLabel } from '@/data/display';
import { isFieldKey } from '@/data/fields';

export default function CopyValueScreen() {
  const { id, field } = useLocalSearchParams<{ id: string; field: string }>();

  return (
    <>
      <Stack.Screen options={{ title: `Copy ${fieldLabel(field)}` }} />
      {isFieldKey(field) ? <CopyValueList carId={id} fieldKey={field} /> : null}
    </>
  );
}
