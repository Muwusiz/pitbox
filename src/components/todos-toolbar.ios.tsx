import { Stack, useRouter } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';

/** The To-dos tab's plus button, the same one as the garage's. */
export function TodosToolbar({ canAdd }: { canAdd: boolean }) {
  const router = useRouter();
  useDataVersion();

  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button
        icon="plus"
        accessibilityLabel="Add to-do"
        variant="prominent"
        tintColor={accentHex()}
        separateBackground
        hidden={!canAdd}
        onPress={() => router.push('/todo/pick-car')}
      />
    </Stack.Toolbar>
  );
}
