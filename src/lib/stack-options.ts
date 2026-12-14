import { Platform } from 'react-native';

import { systemColors } from '@/lib/system-colors';

/**
 * Shared native stack options for every tab.
 *
 * React Navigation colors header text from its (light) default theme, which
 * renders near-black titles on Pitbox's dark background. Header text uses
 * iOS's own label color instead. On iOS the header background is left alone
 * so the native iOS 26 header material is untouched; the web preview gets a
 * plain dark header to match.
 */
export const stackScreenOptions = {
  headerLargeTitle: true,
  headerShadowVisible: false,
  headerTintColor: systemColors.label,
  headerTitleStyle: { color: systemColors.label },
  headerLargeTitleStyle: { color: systemColors.label },
  ...(Platform.OS === 'web' ? { headerStyle: { backgroundColor: systemColors.systemBackground } } : {}),
};
