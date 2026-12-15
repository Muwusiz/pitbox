import { Stack } from 'expo-router';
import { useState } from 'react';

import { EscLibrary } from '@/components/esc-library';
import type { LibraryKind } from '@/components/library-switch';
import { ServoLibrary } from '@/components/servo-library';

export default function LibraryScreen() {
  const [kind, setKind] = useState<LibraryKind>('escs');
  const [query, setQuery] = useState('');
  const Library = kind === 'escs' ? EscLibrary : ServoLibrary;

  return (
    <>
      {/* The native header search field. SwiftUI's searchable needs a SwiftUI
          NavigationStack, which this screen doesn't have. */}
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Search',
            hideWhenScrolling: false,
            onChangeText: (event) => setQuery(event.nativeEvent.text),
          },
        }}
      />
      <Library query={query} onSwitch={setKind} />
    </>
  );
}
