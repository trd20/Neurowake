import { ColorSchemeName } from 'react-native';

interface UseModeToggleReturn {
  isDark: boolean;
  currentMode: ColorSchemeName;
}

// Always return dark theme
export function useModeToggle(): UseModeToggleReturn {
  return {
    isDark: true,
    currentMode: 'dark',
  };
}
