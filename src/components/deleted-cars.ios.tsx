import {
  Button,
  Host,
  List,
  SwipeActions,
  Text,
  VStack,
} from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { Alert, ScrollView, StyleSheet, Text as RNText } from 'react-native';

import { formatHistoryDate } from '@/data/history';
import { listDeletedCars, restoreCar, type CarWithValues } from '@/data/repo';
import { useDataVersion, useDb, useMutate } from '@/data/store';
import { useEmptyStatePadding } from '@/lib/empty-state-padding';
import { systemColors } from '@/lib/system-colors';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

/** Deleted cars on the phone, with swipe and tap restore. */
export function DeletedCars() {
  const emptyPadding = useEmptyStatePadding();
  useDataVersion();
  const db = useDb();
  const mutate = useMutate();
  const deleted = listDeletedCars(db);

  const restore = (car: CarWithValues) => {
    mutate((current) => restoreCar(current, car.id));
  };

  const askRestore = (car: CarWithValues) => {
    Alert.alert(`Restore ${car.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', onPress: () => restore(car) },
    ]);
  };

  if (deleted.length === 0) {
    return (
      <ScrollView
        style={styles.emptyScreen}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.emptyContent, emptyPadding]}>
        <RNText style={styles.emptyText}>No deleted cars</RNText>
      </ScrollView>
    );
  }

  return (
    <Host style={styles.host} useViewportSizeMeasurement>
      <List>
        {deleted.map((car) => (
          <SwipeActions key={car.id}>
            <Button onPress={() => askRestore(car)} modifiers={[buttonStyle('plain')]}>
              <VStack
                alignment="leading"
                spacing={2}
                modifiers={[
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                  contentShape(shapes.rectangle()),
                ]}>
                <Text modifiers={[font({ textStyle: 'headline' })]}>{car.name}</Text>
                <Text
                  modifiers={[
                    font({ textStyle: 'subheadline' }),
                    foregroundStyle(secondary),
                  ]}>
                  {`Deleted ${car.deleted_at ? formatHistoryDate(car.deleted_at) : ''}`}
                </Text>
              </VStack>
            </Button>
            <SwipeActions.Actions edge="trailing">
              <Button label="Restore" onPress={() => restore(car)} />
            </SwipeActions.Actions>
          </SwipeActions>
        ))}
      </List>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  emptyScreen: {
    flex: 1,
  },
  emptyContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});
