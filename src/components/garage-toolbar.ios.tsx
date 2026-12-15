import { Stack, useRouter } from 'expo-router';

import { accentHex } from '@/data/settings';
import { useDataVersion } from '@/data/store';

interface GarageToolbarProps {
  canEdit: boolean;
  editing: boolean;
  onToggleEditing: () => void;
}

/** The garage's navigation bar buttons: a plus in the accent color, then Edit. */
export function GarageToolbar({ canEdit, editing, onToggleEditing }: GarageToolbarProps) {
  const router = useRouter();
  useDataVersion();

  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button
        icon="plus"
        accessibilityLabel="Add car"
        variant="prominent"
        tintColor={accentHex()}
        separateBackground
        hidden={editing}
        onPress={() => router.push('/new-car')}
      />
      <Stack.Toolbar.Button separateBackground hidden={!canEdit} onPress={onToggleEditing}>
        {editing ? 'Done' : 'Edit'}
      </Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
}
