import { ColorSchemeName } from 'react-native';

/**
 * Always return dark theme for web
 */
export function useColorScheme(): ColorSchemeName {
  return 'dark';
}
