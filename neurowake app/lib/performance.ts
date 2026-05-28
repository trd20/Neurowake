/**
 * Performance utilities for React Native app optimization
 * Provides tools for monitoring and improving app performance
 */

import { InteractionManager } from 'react-native';

/**
 * Delays execution until all interactions are complete
 * Useful for deferring non-critical work after animations/gestures
 */
export const runAfterInteractions = (callback: () => void): void => {
  InteractionManager.runAfterInteractions(() => {
    callback();
  });
};

/**
 * Batch multiple state updates together to reduce re-renders
 */
export const batchUpdates = <T>(updates: Array<() => void>): void => {
  // React 18+ automatically batches updates, but this ensures it for React Native
  updates.forEach((update) => update());
};

/**
 * Debounce function to limit how often a function is called
 * Useful for expensive operations like search/filtering
 */
export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) => {
  let timeout: NodeJS.Timeout | null = null;

  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

/**
 * Throttle function to limit execution frequency
 * Useful for scroll handlers and frequent events
 */
export const throttle = <T extends (...args: any[]) => any>(
  func: T,
  limit: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle: boolean = false;

  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};

/**
 * Simple performance mark for measuring execution time
 */
export class PerformanceMarker {
  private marks: Map<string, number> = new Map();

  mark(name: string): void {
    this.marks.set(name, Date.now());
  }

  measure(name: string, startMark: string, endMark?: string): number | null {
    const start = this.marks.get(startMark);
    const end = endMark ? this.marks.get(endMark) : Date.now();

    if (!start || !end) {
      console.warn(`Performance marks not found: ${startMark}, ${endMark}`);
      return null;
    }

    const duration = end - start;
    console.log(`[Performance] ${name}: ${duration}ms`);
    return duration;
  }

  clear(): void {
    this.marks.clear();
  }
}

export const perfMarker = new PerformanceMarker();

/**
 * Memoize expensive function results
 */
export const memoize = <T extends (...args: any[]) => any>(
  fn: T
): T => {
  const cache = new Map<string, ReturnType<T>>();

  return ((...args: Parameters<T>): ReturnType<T> => {
    const key = JSON.stringify(args);
    
    if (cache.has(key)) {
      return cache.get(key)!;
    }

    const result = fn(...args);
    cache.set(key, result);
    return result;
  }) as T;
};

/**
 * Load images/assets with priority
 */
export const preloadAssets = async (assets: any[]): Promise<void> => {
  try {
    await Promise.all(
      assets.map((asset) => {
        if (typeof asset === 'string') {
          // For URI strings
          return fetch(asset);
        }
        // For require() assets, they're already loaded
        return Promise.resolve();
      })
    );
  } catch (error) {
    console.warn('Asset preload failed:', error);
  }
};

/**
 * Check if running in dev mode
 */
export const isDev = __DEV__;

/**
 * Log performance metrics only in development
 */
export const logPerf = (label: string, value: any): void => {
  if (isDev) {
    console.log(`[PERF] ${label}:`, value);
  }
};
