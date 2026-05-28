import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider } from './theme/theme-provider';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './components/ui/toast';
import RootNavigator from './navigation/RootNavigator';


export default function App() {

  return (
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <RootNavigator />
            <StatusBar style="light" />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
  );
}
