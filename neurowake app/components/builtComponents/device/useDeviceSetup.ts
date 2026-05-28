import { useState, useEffect, useCallback } from 'react';
import { useBLE } from '@/hooks/useBLE';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ============================================================================
// Constants
// ============================================================================

const ONBOARDING_KEY = '@neurowake_device_onboarding_completed';

// ============================================================================
// Hook
// ============================================================================

/**
 * Custom hook that manages device setup state and orchestrates the setup flow
 * Handles onboarding, BLE connection, WiFi setup, and network selection
 */
export function useDeviceSetup() {
  // BLE hook for device communication
  const ble = useBLE();

  // UI state
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isCheckingOnboarding, setIsCheckingOnboarding] = useState(true);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);

  // ============================================================================
  // Onboarding Management
  // ============================================================================

  // Check if user has completed onboarding before
  useEffect(() => {
    const checkOnboardingStatus = async () => {
      try {
        const hasCompletedOnboarding = await AsyncStorage.getItem(ONBOARDING_KEY);
        
        if (hasCompletedOnboarding === 'true') {
          setShowOnboarding(false);
          // Auto-start setup flow for returning users
          const hasPermissions = await ble.requestPermissions();
          if (hasPermissions) {
            ble.startScan();
          }
        } else {
          setShowOnboarding(true);
        }
      } catch (error) {
        console.error('Error checking onboarding status:', error);
        setShowOnboarding(true);
      } finally {
        setIsCheckingOnboarding(false);
      }
    };

    checkOnboardingStatus();
  }, []);

  // Handle onboarding completion
  const handleOnboardingComplete = useCallback(async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    } catch (error) {
      console.error('Error saving onboarding status:', error);
    }

    setShowOnboarding(false);

    // Start setup flow
    const hasPermissions = await ble.requestPermissions();
    if (hasPermissions) {
      ble.startScan();
    }
  }, [ble]);

  // ============================================================================
  // WiFi Network Selection
  // ============================================================================

  // Handle network selection with password dialog logic
  const handleSelectNetwork = useCallback(
    async (network: any) => {
      if (!network) return;

      ble.selectNetwork(network);

      // Open networks don't need password
      if (network.open) {
        await ble.sendWiFiCredentials('', network);
      } else {
        setShowPasswordDialog(true);
      }
    },
    [ble]
  );

  // Handle password submission
  const handlePasswordSubmit = useCallback(
    async (password: string) => {
      setShowPasswordDialog(false);
      await ble.sendWiFiCredentials(password, ble.selectedNetwork);
    },
    [ble]
  );

  // Handle password dialog cancellation
  const handlePasswordCancel = useCallback(() => {
    setShowPasswordDialog(false);
  }, []);

  // ============================================================================
  // Auto-Progression Logic
  // ============================================================================

  // Auto-trigger WiFi scan when device connects
  useEffect(() => {
    if (ble.setupStep === 'wifi_scan' && ble.connectedDevice) {
      ble.scanWiFiNetworks();
    }
  }, [ble.setupStep, ble.connectedDevice]);

  // Auto-send auth credentials after WiFi connects
  useEffect(() => {
    if (ble.setupStep === 'sending_auth') {
      ble.sendAuthCredentials();
    }
  }, [ble.setupStep]);

  // ============================================================================
  // Onboarding Controls
  // ============================================================================

  const showOnboardingScreen = useCallback(() => {
    setShowOnboarding(true);
  }, []);

  // ============================================================================
  // Return Values
  // ============================================================================

  return {
    // BLE state and actions
    ...ble,

    // UI state
    showOnboarding,
    isCheckingOnboarding,
    showPasswordDialog,

    // Handlers
    handleOnboardingComplete,
    handleSelectNetwork,
    handlePasswordSubmit,
    handlePasswordCancel,
    showOnboardingScreen,
  };
}
