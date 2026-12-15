import { Platform, PlatformColor, type ColorValue } from 'react-native';

const isIOS = Platform.OS === 'ios';

/**
 * System colors. Pitbox is dark only (app.json forces the dark appearance),
 * so on iOS these resolve to Apple's dark system colors. The web preview has
 * no forced appearance, so it uses Apple's published dark values directly.
 */
export const systemColors = {
  label: (isIOS ? PlatformColor('label') : '#FFFFFF') as ColorValue,
  secondaryLabel: (isIOS ? PlatformColor('secondaryLabel') : 'rgba(235, 235, 245, 0.6)') as ColorValue,
  systemBackground: (isIOS ? PlatformColor('systemBackground') : '#000000') as ColorValue,
  systemGroupedBackground: (isIOS
    ? PlatformColor('systemGroupedBackground')
    : '#000000') as ColorValue,
  separator: (isIOS ? PlatformColor('separator') : 'rgba(84, 84, 88, 0.65)') as ColorValue,
  /** Behind a photo until it shows. */
  photoPlaceholder: (isIOS ? PlatformColor('tertiarySystemFill') : 'rgba(118, 118, 128, 0.24)') as ColorValue,
};
