import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { useRequest } from '@/lib/use-request';
import { systemColors } from '@/lib/system-colors';

/** The web preview's form for sharing and joining. iOS has native sheets instead. */
export function GarageForm({
  action,
  codeLabel,
  initialCode = '',
  choice,
  submit,
  next,
}: {
  action: string;
  codeLabel: string;
  initialCode?: string;
  /** An on/off row, on at first. */
  choice?: string;
  submit: (name: string, code: string, chosen: boolean) => Promise<void>;
  /** Where to go when it worked, instead of back. */
  next?: '/recovery-code';
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [code, setCode] = useState(initialCode);
  const [chosen, setChosen] = useState(true);
  const { busy, error, run } = useRequest();
  const ready = !busy && name.trim() !== '' && code.trim() !== '';

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: `${action} a garage` }} />
      <TextInput
        accessibilityLabel="Your name"
        placeholder="Your name"
        placeholderTextColor={systemColors.secondaryLabel}
        value={name}
        onChangeText={setName}
        style={styles.input}
      />
      <TextInput
        accessibilityLabel={codeLabel}
        placeholder={codeLabel}
        placeholderTextColor={systemColors.secondaryLabel}
        value={code}
        onChangeText={setCode}
        style={styles.input}
      />
      {choice ? (
        <View style={styles.row}>
          <Text style={styles.text}>{choice}</Text>
          <Switch accessibilityLabel={choice} value={chosen} onValueChange={setChosen} />
        </View>
      ) : null}
      {error ? <Text style={styles.text}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !ready }}
        disabled={!ready}
        onPress={() =>
          run(async () => {
            await submit(name, code, chosen);

            if (next) {
              router.replace(next);
            } else {
              router.back();
            }
          })
        }>
        <Text style={[styles.text, !ready && styles.disabled]}>{action}</Text>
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
