import { Pressable, StyleSheet, Text, View } from 'react-native';

import { systemColors } from '@/lib/system-colors';

export type LibraryKind = 'escs' | 'servos';

export interface LibraryProps {
  /** What's typed in the search field. */
  query: string;
  onSwitch: (kind: LibraryKind) => void;
}

const KINDS = [
  { kind: 'escs', label: 'ESCs' },
  { kind: 'servos', label: 'Servos' },
] as const;

/** Web stand-in for the native segmented switch on the Library tab. */
export function LibrarySwitch({
  kind,
  onSwitch,
}: {
  kind: LibraryKind;
  onSwitch: (kind: LibraryKind) => void;
}) {
  return (
    <View style={styles.row}>
      {KINDS.map((option) => (
        <Pressable
          key={option.kind}
          accessibilityRole="button"
          accessibilityState={{ selected: option.kind === kind }}
          onPress={() => onSwitch(option.kind)}
          style={[styles.option, option.kind === kind && styles.selected]}>
          <Text style={styles.label}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  option: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  selected: {
    backgroundColor: 'rgba(118, 118, 128, 0.48)',
  },
  label: {
    fontSize: 15,
    color: systemColors.label,
  },
});
