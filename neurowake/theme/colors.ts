import { Platform } from 'react-native';

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded:
      "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

export const darkColors = {
  // Base colors
  background: '#0A0915', // Deep Black/Indigo Canvas
  foreground: '#FFFFFF',

  // Card colors
  card: '#161521', // Slightly lighter dark gray/slate
  cardForeground: '#FFFFFF',

  // Popover colors
  popover: '#161521',
  popoverForeground: '#FFFFFF',

  // Primary colors
  primary: '#AF52DE', // Vibrant Purple
  primaryForeground: '#FFFFFF',

  // Secondary colors
  secondary: '#1F1E2B',
  secondaryForeground: '#FFFFFF',

  // Muted colors
  muted: '#78788033',
  mutedForeground: '#A1A1AA', // Light Gray

  // Accent colors
  accent: '#AF52DE',
  accentForeground: '#FFFFFF',

  // Destructive colors
  destructive: '#FF3B30',
  destructiveForeground: '#FFFFFF',

  // Border and input
  border: '#2C2B35',
  input: '#2C2B35',
  ring: '#AF52DE',

  // Text colors
  text: '#FFFFFF',
  textMuted: '#A1A1AA',

  // Legacy support for existing components
  tint: '#AF52DE',
  icon: '#A1A1AA',
  tabIconDefault: '#A1A1AA',
  tabIconSelected: '#AF52DE',

  // Default buttons, links, Send button, selected tabs
  blue: '#0A84FF',

  // Success states, FaceTime buttons, completed tasks
  green: '#30D158',

  // Delete buttons, error states, critical alerts
  red: '#FF453A',

  // VoiceOver highlights, warning states
  orange: '#FF9F0A',

  // Notes app accent, Reminders highlights
  yellow: '#FFD60A',

  // Pink accent color for various UI elements
  pink: '#FF2D92', // Hot Pink

  // Purple accent for creative apps and features
  purple: '#AF52DE', // Vibrant Purple

  // Teal accent for communication features
  teal: '#64D2FF',

  // Indigo accent for system features
  indigo: '#5E5CE6',

  // Sleep Stage Colors
  sleepDeep: '#AF52DE',    // Rich Purple - Deep Sleep
  sleepREM: '#FF2D92',     // Pink/Red tones - REM Sleep
  sleepLight: '#FF9F0A',   // Yellow/Orange tones - Light Sleep
  sleepAwake: '#64D2FF',   // Teal/Blue - Awake Period
};

// Export only dark colors as the single theme
export const Colors = darkColors;
