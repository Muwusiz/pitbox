import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { Stack } from 'expo-router';
import { useContext, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddCarButton } from '@/components/add-car-button';
import { GarageList } from '@/components/garage-list';
import { GarageToolbar } from '@/components/garage-toolbar';
import { sortCars } from '@/data/garage-sort';
import { listTodos } from '@/data/repo';
import { searchGarage } from '@/data/search';
import { DISPLAY_UNITS, activeSettings } from '@/data/settings';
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
  const sort = activeSettings.garageSort;
  const sorted = sortCars(
    cars,
    sort,
    (carId) => listTodos(db, carId).filter((todo) => !todo.done).length
  );
  const found = searchGarage(db, sorted, query);

  // Dragging only makes sense in the order cars are dragged into.
  const canReorder = !searching && sort === 'own';
  const canEdit = canReorder && cars.length > 1;

  return (
    <View style={styles.screen}>
      <GarageToolbar
        canEdit={canEdit}
        canSort={cars.length > 1}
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
          <AddCarButton />
        </ScrollView>
      ) : searching && found.cars.length + found.parts.length === 0 ? (
        <ScrollView
          style={styles.emptyScroll}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            styles.emptyState,
            { paddingBottom: headerHeight ?? insets.top + 44 },
          ]}>
          <Text style={styles.emptyTitle}>Nothing found</Text>
          <Text style={styles.emptyBody}>
            {`Look for a name, part, note or to-do, or a value such as “6S”, “over 60 ${DISPLAY_UNITS.speed}” or “no photo”.`}
          </Text>
        </ScrollView>
      ) : (
        <GarageList found={found} canReorder={canReorder} editing={editing} />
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
