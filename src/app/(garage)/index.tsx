import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { useContext } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddCarButton } from '@/components/add-car-button';
import { GarageList } from '@/components/garage-list';
import { useCars } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function GarageScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useContext(HeaderHeightContext);
  const cars = useCars();

  return (
    <View style={styles.screen}>
      {cars.length === 0 ? (
        // The native large title only shows when the screen's content is a
        // scroll view, so the empty state sits inside one. Automatic content
        // inset starts the content below the large title; the matching bottom
        // padding centres the message in the visible area below the header.
        <ScrollView
          style={styles.emptyScroll}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            styles.emptyState,
            { paddingBottom: headerHeight ?? insets.top + 44 },
          ]}>
          <Text style={styles.emptyTitle}>No cars yet</Text>
          <Text style={styles.emptyBody}>Cars you add will show up here.</Text>
        </ScrollView>
      ) : (
        <GarageList />
      )}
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
  emptyScroll: {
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
