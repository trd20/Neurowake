import AsyncStorage from '@react-native-async-storage/async-storage';
import { DevConfig, SafeStorage } from './devConfig';

/**
 * Custom storage adapter for Supabase that handles iOS simulator issues
 * and provides better error handling for React Native environments
 */
export class SupabaseStorage {
  async getItem(key: string): Promise<string | null> {
    // In iOS simulator during development, don't persist sessions to avoid storage errors
    if (!DevConfig.shouldPersistSession) {
      return null;
    }
    
    return SafeStorage.getItem(AsyncStorage, key);
  }

  async setItem(key: string, value: string): Promise<void> {
    // In iOS simulator during development, don't persist sessions
    if (!DevConfig.shouldPersistSession) {
      return;
    }
    
    await SafeStorage.setItem(AsyncStorage, key, value);
  }

  async removeItem(key: string): Promise<void> {
    // In iOS simulator during development, no-op
    if (!DevConfig.shouldPersistSession) {
      return;
    }
    
    await SafeStorage.removeItem(AsyncStorage, key);
  }
}

export const supabaseStorage = new SupabaseStorage();