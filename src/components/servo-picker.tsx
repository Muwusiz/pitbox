import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { setValue, type CarWithValues } from '@/data/repo';
import { carsUsingServo, servoLabel, type Servo } from '@/data/servos';
import { useMutate, useServos } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

function matchesQuery(servo: Servo, query: string): boolean {
  const needle = query.trim().toLowerCase();

  if (needle === '') {
    return true;
  }

  return (
    (servo.brand ?? '').toLowerCase().includes(needle) ||
    (servo.model ?? '').toLowerCase().includes(needle)
  );
}

/** Picking the car's steering servo from the library in the web preview. */
export function ServoPicker({ car }: { car: CarWithValues }) {
  const router = useRouter();
  const mutate = useMutate();
  const servos = useServos();
  const [query, setQuery] = useState('');
  const [usedBy, setUsedBy] = useState<Map<string, string[]>>(() => new Map());
  const requested = useRef(new Set<string>());
  const currentId = (car.values.servo_id ?? '').trim();
  const filtered = servos.filter((servo) => matchesQuery(servo, query));

  useEffect(() => {
    const missing = servos.map((servo) => servo.id).filter((id) => !requested.current.has(id));

    if (missing.length === 0) {
      return;
    }

    for (const id of missing) {
      requested.current.add(id);
    }

    let next = new Map<string, string[]>();

    mutate((db) => {
      next = new Map(usedBy);

      for (const id of missing) {
        next.set(
          id,
          carsUsingServo(db, id).map((used) => used.name),
        );
      }
    });

    setUsedBy(next);
  }, [mutate, servos, usedBy]);

  const addNew = () => {
    router.push(`/car/${car.id}/pick/new-servo`);
  };

  const choose = (servo: Servo) => {
    mutate((db) => setValue(db, car.id, 'servo_id', servo.id));
    router.back();
  };

  const remove = () => {
    mutate((db) => setValue(db, car.id, 'servo_id', null));
    router.back();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Pick servo' }} />
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.action}>Cancel</Text>
        </Pressable>
      </View>
      <TextInput
        accessibilityLabel="Search servos"
        placeholder="Search"
        placeholderTextColor={systemColors.secondaryLabel}
        value={query}
        onChangeText={setQuery}
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        onPress={addNew}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Text style={styles.addLabel}>+ Add new…</Text>
      </Pressable>
      {/* At the top: below a long list it would be out of reach. */}
      {currentId !== '' ? (
        <Pressable
          accessibilityRole="button"
          onPress={remove}
          style={({ pressed }) => [styles.removeRow, pressed && styles.pressed]}>
          <Text style={styles.destructive}>Remove from car</Text>
        </Pressable>
      ) : null}
      {servos.length === 0 ? (
        <Text style={styles.emptyNote}>Servos you add are kept for all your cars.</Text>
      ) : null}
      {filtered.length > 0 ? (
        <View style={styles.group}>
          {filtered.map((servo) => {
            const current = servo.id === currentId;
            const names = usedBy.get(servo.id) ?? [];

            return (
              <Pressable
                key={servo.id}
                accessibilityRole="button"
                accessibilityState={{ selected: current }}
                onPress={() => choose(servo)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.rowText}>
                  <Text style={styles.label}>{servoLabel(servo)}</Text>
                  {names.length > 0 ? (
                    <Text style={styles.secondary}>{`Used by ${names.join(', ')}`}</Text>
                  ) : null}
                </View>
                {current ? <Text style={styles.action}>✓</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  action: {
    fontSize: 17,
    color: systemColors.label,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  secondary: {
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  emptyNote: {
    paddingHorizontal: 16,
    fontSize: 15,
    color: systemColors.secondaryLabel,
  },
  addLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  removeRow: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  destructive: {
    fontSize: 17,
    color: '#FF453A',
  },
  pressed: {
    opacity: 0.6,
  },
});
