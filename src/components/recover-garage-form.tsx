import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { systemColors } from '@/lib/system-colors';
import { changedText, useRecover } from '@/sync/use-recover';

/** Recovering a shared garage in the web preview. iOS has a native sheet instead. */
export function RecoverGarageForm() {
  const form = useRecover();

  return (
    <View style={styles.screen}>
      <TextInput
        accessibilityLabel="Setup code"
        placeholder="Setup code"
        placeholderTextColor={systemColors.secondaryLabel}
        secureTextEntry
        value={form.setupCode}
        onChangeText={form.setSetupCode}
        style={styles.input}
      />
      {form.garages.map((garage) => (
        <Pressable
          key={garage.id}
          accessibilityRole="button"
          accessibilityState={{ selected: garage.id === form.chosenId }}
          onPress={() => form.setChosenId(garage.id)}>
          <Text style={styles.text}>
            {`${garage.id === form.chosenId ? '✓ ' : ''}${garage.people.join(', ')}, ${changedText(garage)}`}
          </Text>
        </Pressable>
      ))}
      {form.garages.length > 0 && form.cars > 0 ? (
        <View style={styles.row}>
          <Text style={styles.text}>{`Add my cars to it (${form.cars})`}</Text>
          <Switch
            accessibilityLabel="Add my cars to it"
            value={form.addMine}
            onValueChange={form.setAddMine}
          />
        </View>
      ) : null}
      {form.error ? <Text style={styles.text}>{form.error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !form.ready }}
        disabled={!form.ready}
        onPress={form.submit}>
        <Text style={[styles.text, !form.ready && styles.disabled]}>{form.action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    gap: 16,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  text: {
    fontSize: 17,
    color: systemColors.label,
  },
  disabled: {
    opacity: 0.4,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
});
