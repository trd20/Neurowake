import { AppState } from 'react-native'
import { createClient } from '@supabase/supabase-js'
import { supabaseStorage } from './storage'
import { DevConfig } from './devConfig'

const supabaseUrl = 'https://omgxefjayyfcdujehfbh.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9tZ3hlZmpheXlmY2R1amVoZmJoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDcwNTM1MjQsImV4cCI6MjA2MjYyOTUyNH0.gbIg9JrxRzJ0mevmnZTNIhGRZQur3HuA2RIyv5A-QXU';

// Enhanced configuration for React Native with development-aware settings
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: supabaseStorage,
    autoRefreshToken: DevConfig.shouldAutoRefresh,
    persistSession: DevConfig.shouldPersistSession,
    detectSessionInUrl: false,
    storageKey: 'neurowake_auth_token',
  },
  global: {
    headers: {
      'X-Client-Info': 'neurowake-app',
    },
  },
})

// Enhanced AppState handling with error recovery
// Only enable auto-refresh when configured to do so (avoids iOS simulator storage issues)
if (DevConfig.shouldAutoRefresh) {
  AppState.addEventListener('change', (state) => {
    try {
      if (state === 'active') {
        supabase.auth.startAutoRefresh()
      } else {
        supabase.auth.stopAutoRefresh()
      }
    } catch (error) {
      console.warn('Auth refresh error:', error);
      // Don't crash the app due to storage issues
    }
  });
}

// Add global error handler for Supabase operations
const originalConsoleError = console.error;
console.error = (...args) => {
  const message = args.join(' ');
  // Filter out known iOS simulator storage errors
  if (
    message.includes('Failed to create storage directory') ||
    message.includes('@anonymous') ||
    message.includes('ExponentExperienceData')
  ) {
    console.warn('Storage warning (filtered):', ...args);
    return;
  }
  originalConsoleError(...args);
};