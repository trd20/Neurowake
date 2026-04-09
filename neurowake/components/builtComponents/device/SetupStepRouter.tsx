import React from 'react';
import { StyleSheet, ScrollView } from 'react-native';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { SetupStep } from '@/hooks/useBLE';
import { DeviceSetupStatus } from '@/lib/bleService';
import {
  DeviceScanCard,
  WiFiNetworkList,
  WiFiPasswordDialog,
  SetupProgress,
  ConnectionStatus,
} from './index';

// ============================================================================
// Types
// ============================================================================

export interface SetupStepRouterProps {
  // Current state
  setupStep: SetupStep;
  deviceStatus: DeviceSetupStatus | null;
  error: string | null;

  // Device data
  foundDevice: any;
  connectedDevice: any;
  wifiNetworks: any[];
  selectedNetwork: any;
  isLoadingNetworks: boolean;

  // Actions
  startScan: () => void;
  connectToDevice: (device: any) => void;
  disconnect: () => void;
  scanWiFiNetworks: () => void;
  selectNetwork: (network: any) => void;
  sendWiFiCredentials: (password: string, network?: any) => Promise<void>;
  retryStep: () => void;
  reset: () => void;

  // Dialog state
  showPasswordDialog: boolean;
  onPasswordDialogClose: () => void;
  onPasswordSubmit: (password: string) => Promise<void>;
}

// ============================================================================
// Helper Functions
// ============================================================================

function getStepDescription(step: SetupStep): string {
  const descriptions: Record<SetupStep, string> = {
    idle: 'Preparing to scan...',
    permissions: 'Preparing to scan...',
    scanning: 'Looking for your Neurowake Station',
    connecting: 'Connecting to device...',
    wifi_scan: 'Scanning for WiFi networks...',
    wifi_select: 'Select your WiFi network',
    wifi_password: 'Enter WiFi password',
    sending_wifi: 'Connecting to WiFi...',
    sending_auth: 'Syncing your account...',
    verifying: 'Verifying connection...',
    complete: 'Setup complete!',
    error: 'Something went wrong',
  };
  return descriptions[step] || '';
}

// ============================================================================
// Component
// ============================================================================

export function SetupStepRouter(props: SetupStepRouterProps) {
  const {
    setupStep,
    deviceStatus,
    error,
    foundDevice,
    connectedDevice,
    wifiNetworks,
    selectedNetwork,
    isLoadingNetworks,
    startScan,
    connectToDevice,
    disconnect,
    scanWiFiNetworks,
    retryStep,
    reset,
    showPasswordDialog,
    onPasswordDialogClose,
    onPasswordSubmit,
  } = props;

  // ============================================================================
  // Step Routing Logic
  // ============================================================================

  const isScanning = ['idle', 'permissions', 'scanning', 'connecting'].includes(setupStep) ||
    (setupStep === 'error' && !connectedDevice);

  const isWiFiSelection = ['wifi_scan', 'wifi_select'].includes(setupStep);

  const isSendingCredentials = ['wifi_password', 'sending_wifi', 'sending_auth', 'verifying'].includes(setupStep);

  // ============================================================================
  // Render
  // ============================================================================

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <Text variant="heading" style={styles.title}>
          Device Setup
        </Text>
        <Text variant="caption" style={styles.subtitle}>
          {getStepDescription(setupStep)}
        </Text>
      </View>

      {/* Progress Indicator */}
      <SetupProgress currentStep={setupStep} style={styles.progress} />

      {/* Step Content */}
      {isScanning && (
        <DeviceScanCard
          isScanning={setupStep === 'scanning'}
          foundDevice={foundDevice}
          error={setupStep === 'error' ? error : null}
          onStartScan={startScan}
          onConnect={connectToDevice}
          onRetry={retryStep}
          style={styles.card}
        />
      )}

      {isWiFiSelection && (
        <WiFiNetworkList
          networks={wifiNetworks}
          isLoading={isLoadingNetworks || setupStep === 'wifi_scan'}
          onSelectNetwork={props.selectNetwork}
          onRefresh={scanWiFiNetworks}
          style={styles.card}
        />
      )}

      {isSendingCredentials && (
        <View style={styles.statusContainer}>
          <ConnectionStatus
            status={deviceStatus}
            isConnected={!!connectedDevice}
            deviceName={connectedDevice?.name || 'Neurowake-Station'}
            onDisconnect={disconnect}
            onRetry={setupStep === 'error' ? retryStep : undefined}
            style={styles.card}
          />

          {setupStep === 'error' && error && (
            <View style={styles.errorActions}>
              <Button variant="outline" onPress={retryStep}>
                Try Again
              </Button>
              <Button variant="ghost" onPress={reset}>
                Start Over
              </Button>
            </View>
          )}
        </View>
      )}

      {/* WiFi Password Dialog */}
      <WiFiPasswordDialog
        isVisible={showPasswordDialog}
        network={selectedNetwork}
        isSubmitting={setupStep === 'sending_wifi'}
        error={setupStep === 'error' ? error : null}
        onSubmit={onPasswordSubmit}
        onCancel={onPasswordDialogClose}
      />
    </ScrollView>
  );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingBottom: 60,
  },
  header: {
    marginBottom: 12,
  },
  title: {
    marginBottom: 4,
  },
  subtitle: {
    marginTop: 6,
    opacity: 0.8,
  },
  progress: {
    marginVertical: 20,
  },
  card: {
    marginTop: 12,
  },
  statusContainer: {
    marginTop: 12,
  },
  errorActions: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 20,
  },
});
