import React from 'react';
import {
  DarkTheme,
  ThemeProvider as RNThemeProvider,
} from '@react-navigation/native';
import { Colors } from '@/theme/colors';
import { ThemeProvider as ThemeContextProvider } from '@/contexts/ThemeContext';

type Props = {
  children: React.ReactNode;
};

// Single dark theme for the entire app
const customDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.primary,
    background: Colors.background,
    card: Colors.card,
    text: Colors.text,
    border: Colors.border,
    notification: Colors.red,
    tint: Colors.background,
    tabIconSelected: Colors.background,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
  },
};

// Main ThemeProvider always uses dark theme
export const ThemeProvider = ({ children }: Props) => {
  return (
    <ThemeContextProvider>
      <RNThemeProvider value={customDarkTheme}>
        {children}
      </RNThemeProvider>
    </ThemeContextProvider>
  );
};
