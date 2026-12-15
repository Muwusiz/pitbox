import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { useContext } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Bottom padding that centres an empty-state message in the visible area
 * below a large-title header, the same way the garage does.
 */
export function useEmptyStatePadding(): { paddingBottom: number } {
  const insets = useSafeAreaInsets();
  const headerHeight = useContext(HeaderHeightContext);

  return { paddingBottom: headerHeight ?? insets.top + 44 };
}
