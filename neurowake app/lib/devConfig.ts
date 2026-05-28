import { Platform } from 'react-native';

/**
 * Development utilities for handling iOS simulator issues
 */
export const DevConfig = {
  // Disable session persistence in iOS simulator to avoid storage errors
  shouldPersistSession: !(Platform.OS === 'ios' && __DEV__),
  
  // Disable auto refresh in iOS simulator
  shouldAutoRefresh: !(Platform.OS === 'ios' && __DEV__),
  
  // Log level for development
  logLevel: __DEV__ ? 'warn' : 'error',
  
  // Filter out iOS simulator storage errors
  filterStorageErrors: true,
};

/**
 * Safe storage operations that won't crash the app
 */
export const SafeStorage = {
  async getItem(storage: any, key: string): Promise<string | null> {
    try {
      return await storage.getItem(key);
    } catch (error) {
      if (DevConfig.logLevel === 'warn') {
        console.warn(`Storage getItem failed for key: ${key}`, error);
      }
      return null;
    }
  },

  async setItem(storage: any, key: string, value: string): Promise<boolean> {
    try {
      await storage.setItem(key, value);
      return true;
    } catch (error) {
      if (DevConfig.logLevel === 'warn') {
        console.warn(`Storage setItem failed for key: ${key}`, error);
      }
      return false;
    }
  },

  async removeItem(storage: any, key: string): Promise<boolean> {
    try {
      await storage.removeItem(key);
      return true;
    } catch (error) {
      if (DevConfig.logLevel === 'warn') {
        console.warn(`Storage removeItem failed for key: ${key}`, error);
      }
      return false;
    }
  },
};