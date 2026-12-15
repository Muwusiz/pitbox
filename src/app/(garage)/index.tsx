import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { Stack } from 'expo-router';
import { useContext, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GarageList } from '@/components/garage-list';
import { GarageToolbar } from '@/components/garage-toolbar';
import { escLabel, getEsc } from '@/data/escs';
import { filterCars } from '@/data/garage-search';
import { useCars, useDb } from '@/data/store';
import { systemColors } from '@/lib/system-colors';

export default function GarageScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useContext(HeaderHeightContext);
  const db = useDb();
  const cars = useCars();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);

  const searching = query.trim() !== '';
  const visibleCars = filterCars(cars, query, (escId) => {
    const esc = getEsc(db, escId);

    return esc ? escLabel(esc) : null;
  });

  const canEdit = !searching && cars.length > 1;

  return (
    <View style={styles.screen}>
      <GarageToolbar
        canEdit={canEdit}
        editing={editing && canEdit}
        onToggleEditing={() => setEditing(!editing)}
      />
      {cars.length > 0 ? (
        <Stack.Screen
          options={{
            headerSearchBarOptions: {
              placeholder: 'Search',
              hideWhenScrolling: false,
              onChangeText: (event) => setQuery(event.nativeEvent.text),
            },
          }}
        />
      ) : null}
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
      ) : searching && visibleCars.length === 0 ? (
        <ScrollView
          style={styles.emptyScroll}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            styles.emptyState,
            { paddingBottom: headerHeight ?? insets.top + 44 },
          ]}>
          <Text style={styles.emptyBody}>No cars match</Text>
        </ScrollView>
      ) : (
        <GarageList cars={visibleCars} canReorder={!searching} editing={editing} />
      )}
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
});
