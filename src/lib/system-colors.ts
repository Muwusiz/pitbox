import { Platform, PlatformColor, type ColorValue } from 'react-native';

const isIOS = Platform.OS === 'ios';

/**
 * System colors on iOS. Web gets CSS system colors so the web preview still
 * renders in light and dark mode without hard-coded hex values.
 */
export const systemColors = {
  label: (isIOS ? PlatformColor('label') : 'CanvasText') as ColorValue,
  secondaryLabel: (isIOS ? PlatformColor('secondaryLabel') : 'GrayText') as ColorValue,
  systemBackground: (isIOS ? PlatformColor('systemBackground') : 'Canvas') as ColorValue,
  systemGroupedBackground: (isIOS
    ? PlatformColor('systemGroupedBackground')
    : 'Canvas') as ColorValue,
  separator: (isIOS ? PlatformColor('separator') : 'ButtonBorder') as ColorValue,
};
