import React from 'react';
import { TouchableOpacity } from 'react-native';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Info } from 'lucide-react-native';
import {
  OnboardingContainer,
  SetupComplete,
  SetupStepRouter,
  useDeviceSetup,
} from '@/components/builtComponents/device';

// ============================================================================
// Device Screen - Orchestrates the device setup flow
// ============================================================================

export default function Device() {
  const backgroundColor = useColor('background');
  const iconColor = useColor('foreground');

  // Device setup hook - manages all state and logic
  const setup = useDeviceSetup();

  // ============================================================================
  // Render Logic - Route to appropriate screen based on setup state
  // ============================================================================

  // Loading state - checking onboarding status
  if (setup.isCheckingOnboarding) {
    return (
      <SafeAreaView style={[{ flex: 1 }, { backgroundColor }]}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="body">Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Onboarding flow - first time setup instructions
  if (setup.showOnboarding) {
    return (
      <OnboardingContainer
        onComplete={setup.handleOnboardingComplete}
        backgroundColor={backgroundColor}
      />
    );
  }

  // Setup complete - show success screen with connection status
  if (setup.setupStep === 'complete') {
    return (
      <SafeAreaView style={[{ flex: 1 }, { backgroundColor }]}>
        <InfoButton onPress={setup.showOnboardingScreen} iconColor={iconColor} />
        <SetupComplete
          deviceName={setup.connectedDevice?.name || undefined}
          deviceStatus={setup.deviceStatus}
          onDisconnect={setup.disconnect}
          onReset={setup.reset}
        />
      </SafeAreaView>
    );
  }

  // Setup flow - main device setup process
  return (
    <SafeAreaView style={[{ flex: 1 }, { backgroundColor }]}>
      <InfoButton onPress={setup.showOnboardingScreen} iconColor={iconColor} />
      <SetupStepRouter
        setupStep={setup.setupStep}
        deviceStatus={setup.deviceStatus}
        error={setup.error}
        foundDevice={setup.foundDevice}
        connectedDevice={setup.connectedDevice}
        wifiNetworks={setup.wifiNetworks}
        selectedNetwork={setup.selectedNetwork}
        isLoadingNetworks={setup.isLoadingNetworks}
        startScan={setup.startScan}
        connectToDevice={setup.connectToDevice}
        disconnect={setup.disconnect}
        scanWiFiNetworks={setup.scanWiFiNetworks}
        selectNetwork={setup.handleSelectNetwork}
        sendWiFiCredentials={setup.sendWiFiCredentials}
        retryStep={setup.retryStep}
        reset={setup.reset}
        showPasswordDialog={setup.showPasswordDialog}
        onPasswordDialogClose={setup.handlePasswordCancel}
        onPasswordSubmit={setup.handlePasswordSubmit}
      />
    </SafeAreaView>
  );
}

// ============================================================================
// Helper Components
// ============================================================================

interface InfoButtonProps {
  onPress: () => void;
  iconColor: string;
}

function InfoButton({ onPress, iconColor }: InfoButtonProps) {
  return (
    <View style={{ position: 'absolute', top: 60, right: 20, zIndex: 10}}>
      <TouchableOpacity
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(128, 128, 128, 0.1)' }}
        onPress={onPress}
        activeOpacity={0.7}
      >
        <Icon name={Info} size={24} color={iconColor} />
      </TouchableOpacity>
    </View>
  );
}

