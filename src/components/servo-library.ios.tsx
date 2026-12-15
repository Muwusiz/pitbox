import { Button, Host, List, SwipeActions, Text, VStack } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text as RNText } from 'react-native';

import { DISPLAY_UNITS } from '@/data/display';
import {
  carsUsingServo,
  deleteServo,
  servoLabel,
  type Servo,
  type ServoRating,
} from '@/data/servos';
import { useMutate, useServos } from '@/data/store';
import { torqueFromKgCm } from '@/data/units';
import { useEmptyStatePadding } from '@/lib/empty-state-padding';
import { systemColors } from '@/lib/system-colors';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function highestRating(servo: Servo): ServoRating | null {
  let highest: ServoRating | null = null;

  for (const rating of servo.ratings) {
    if (!highest || rating.voltage > highest.voltage) {
      highest = rating;
    }
  }

  return highest;
}

function ratingSummary(rating: ServoRating): string {
  const parts: string[] = [];

  if (rating.speed_s60 !== null) {
    parts.push(`${rating.speed_s60.toFixed(2)} s`);
  }

  const torque = torqueFromKgCm(rating.torque_kgcm, DISPLAY_UNITS.torque);

  if (torque !== null) {
    parts.push(`${Math.round(torque)} ${DISPLAY_UNITS.torque}`);
  }

  const voltage = `${rating.voltage.toFixed(1)} V`;

  return parts.length === 0 ? voltage : `${parts.join(' · ')} at ${voltage}`;
}

function usedByMessage(count: number): string {
  return count === 1
    ? 'Used by 1 car. It keeps showing it.'
    : `Used by ${count} cars. They keep showing it.`;
}

/** The servo library on the phone: a native SwiftUI list with swipe delete. */
export function ServoLibrary() {
  const emptyPadding = useEmptyStatePadding();
  const servos = useServos();
  const mutate = useMutate();
  const router = useRouter();

  const add = () => {
    router.push('/servo/new');
  };

  const remove = (servo: Servo) => {
    const count = mutate((db) => carsUsingServo(db, servo.id).length);

    if (count > 0) {
      Alert.alert(`Delete ${servoLabel(servo)}?`, usedByMessage(count), [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            mutate((db) => deleteServo(db, servo.id));
          },
        },
      ]);
      return;
    }

    mutate((db) => deleteServo(db, servo.id));
  };

  const toolbar = (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button icon="plus" accessibilityLabel="Add servo" onPress={add}>
        Add servo
      </Stack.Toolbar.Button>
    </Stack.Toolbar>
  );

  if (servos.length === 0) {
    return (
      <>
        {toolbar}
        <ScrollView
          style={styles.emptyScreen}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.emptyContent, emptyPadding]}>
          <RNText style={styles.emptyText}>No servos yet. Add the ones your cars use.</RNText>
        </ScrollView>
      </>
    );
  }

  return (
    <>
      {toolbar}
      <Host style={styles.host} useViewportSizeMeasurement>
        <List>
          <List.ForEach data={servos} keyExtractor={(servo) => servo.id} recycling={false}>
            {({ item: servo }) => {
              const highest = highestRating(servo);
              const summary = highest ? ratingSummary(highest) : '';

              return (
                <SwipeActions>
                  <Button
                    onPress={() => router.push(`/servo/${servo.id}`)}
                    modifiers={[buttonStyle('plain')]}>
                    <VStack
                      alignment="leading"
                      spacing={2}
                      modifiers={[
                        frame({ maxWidth: Infinity, alignment: 'leading' }),
                        contentShape(shapes.rectangle()),
                      ]}>
                      <Text modifiers={[font({ textStyle: 'headline' })]}>
                        {servoLabel(servo)}
                      </Text>
                      {summary === '' ? null : (
                        <Text
                          modifiers={[
                            font({ textStyle: 'subheadline' }),
                            foregroundStyle(secondary),
                            monospacedDigit(),
                          ]}>
                          {summary}
                        </Text>
                      )}
                    </VStack>
                  </Button>
                  <SwipeActions.Actions edge="trailing">
                    <Button
                      label="Delete"
                      modifiers={[tint('red')]}
                      onPress={() => remove(servo)}
                    />
                  </SwipeActions.Actions>
                </SwipeActions>
              );
            }}
          </List.ForEach>
        </List>
      </Host>
    </>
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
