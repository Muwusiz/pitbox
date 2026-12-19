import { Fragment } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { calculatedRows, fieldLabel } from '@/data/display';
import { initialFieldInput, unitForField } from '@/data/edit';
import { GEARING_FIELDS } from '@/data/gearing';
import type { CarWithValues } from '@/data/repo';
import { useGearing } from '@/lib/use-gearing';
import { systemColors } from '@/lib/system-colors';

/** The gearing calculator in the web preview. iOS gets a native form instead. */
export function GearingForm({ car }: { car: CarWithValues }) {
  const gearing = useGearing(car);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {GEARING_FIELDS.map((key) => (
        <View key={key} style={styles.row}>
          <Text style={styles.label}>{fieldLabel(key)}</Text>
          <TextInput
            key={gearing.version}
            accessibilityLabel={fieldLabel(key)}
            defaultValue={initialFieldInput(key, gearing.values[key])}
            onChangeText={(input) => gearing.type(key, input)}
            style={styles.input}
          />
          <Text style={styles.small}>{unitForField(key) ?? ''}</Text>
        </View>
      ))}
      <Text style={styles.small}>{gearing.needs ?? `Nothing here changes ${car.name}.`}</Text>
      <Pressable accessibilityRole="button" disabled={!gearing.changed} onPress={gearing.reset}>
        <Text style={[styles.label, !gearing.changed && styles.disabled]}>Reset</Text>
      </Pressable>
      {calculatedRows(gearing.values).map((row) => (
        <View key={row.key} style={styles.row}>
          <Text style={styles.label}>{row.label}</Text>
          <Text style={styles.label}>{`${row.value} ${row.unit ?? ''}`}</Text>
        </View>
      ))}
      {gearing.lists.map((list) => (
        <Fragment key={list.gear}>
          <Text style={styles.small}>{list.title}</Text>
          {list.rows.map((row) => (
            <Pressable
              key={row.teeth}
              accessibilityRole="button"
              onPress={() => gearing.pick(list.gear, row.teeth)}
              style={styles.row}>
              <Text style={[styles.label, row.tried && styles.tried]}>
                {`${row.teeth}T${row.onCar ? ' (on the car)' : ''}`}
              </Text>
              <Text style={[styles.label, row.tried && styles.tried]}>{row.speed}</Text>
            </Pressable>
          ))}
        </Fragment>
      ))}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 36,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  tried: {
    fontWeight: '700',
  },
  input: {
    flex: 1,
    fontSize: 17,
    textAlign: 'right',
    color: systemColors.label,
  },
  small: {
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  disabled: {
    opacity: 0.4,
  },
});
