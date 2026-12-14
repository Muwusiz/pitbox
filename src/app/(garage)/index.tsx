import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddCarButton } from '@/components/add-car-button';
import { systemColors } from '@/lib/system-colors';

export default function GarageScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <View style={styles.emptyState}>
        <Text style={styles.emptyTitle}>No cars yet</Text>
        <Text style={styles.emptyBody}>Cars you add will show up here.</Text>
      </View>
      <View style={[styles.floatingAction, { bottom: insets.bottom + 64 }]}>
        <AddCarButton />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: systemColors.systemBackground,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: systemColors.label,
    textAlign: 'center',
  },
  emptyBody: {
    marginTop: 4,
    fontSize: 17,
    color: systemColors.secondaryLabel,
    textAlign: 'center',
  },
  floatingAction: {
    position: 'absolute',
    right: 16,
  },
});
