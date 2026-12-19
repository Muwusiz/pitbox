import { StyleSheet, Text, View } from 'react-native';

import { systemColors } from '@/lib/system-colors';

/** In place of a part that was deleted, such as on another phone. */
export function PartDeleted({ kind }: { kind: 'esc' | 'servo' }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.message}>
        {kind === 'esc' ? 'This ESC was deleted' : 'This servo was deleted'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  message: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
});
