import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddCarButton } from '@/components/add-car-button';
import { systemColors } from '@/lib/system-colors';

export default function GarageScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      {/* The native large title only shows when the screen's content is a
          scroll view, so the empty state sits inside one. */}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.emptyState}>
        <Text style={styles.emptyTitle}>No cars yet</Text>
        <Text style={styles.emptyBody}>Cars you add will show up here.</Text>
      </ScrollView>
      <View style={[styles.floatingAction, { bottom: insets.bottom + 64 }]}>
        <AddCarButton />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // No background here: the stack's contentStyle already paints it, and an
  // opaque view at this level sits over the iOS 26 header and hides the title.
  screen: {
    flex: 1,
  },
  emptyState: {
    flexGrow: 1,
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
