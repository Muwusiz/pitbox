import { Stack, useRouter } from 'expo-router';

import { SORT_LABELS } from '@/data/garage-sort';
import { GARAGE_SORTS, accentHex, activeSettings, writeSetting } from '@/data/settings';
import { useDataVersion, useMutate } from '@/data/store';

interface GarageToolbarProps {
  canEdit: boolean;
  canSort: boolean;
  editing: boolean;
  onToggleEditing: () => void;
}

/** The garage's navigation bar buttons: a plus in the accent color, the order, then Edit. */
export function GarageToolbar({ canEdit, canSort, editing, onToggleEditing }: GarageToolbarProps) {
  const router = useRouter();
  const mutate = useMutate();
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
      <Stack.Toolbar.Menu
        icon="arrow.up.arrow.down"
        accessibilityLabel="Sort cars"
        title="Sort by"
        separateBackground
        hidden={editing || !canSort}>
        {GARAGE_SORTS.map((sort) => (
          <Stack.Toolbar.MenuAction
            key={sort}
            isOn={activeSettings.garageSort === sort}
            onPress={() => mutate((db) => writeSetting(db, 'garage_sort', sort))}>
            {SORT_LABELS[sort]}
          </Stack.Toolbar.MenuAction>
        ))}
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.Button separateBackground hidden={!canEdit} onPress={onToggleEditing}>
        {editing ? 'Done' : 'Edit'}
      </Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
}
