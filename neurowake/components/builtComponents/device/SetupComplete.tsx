import React from 'react';
import { StyleSheet, ScrollView } from 'react-native';
import { View } from '@/components/ui/view';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useColor } from '@/hooks/useColor';
import { CheckCircle } from 'lucide-react-native';
import { ConnectionStatus } from './ConnectionStatus';
import { DeviceSetupStatus } from '@/lib/bleService';

// ============================================================================
// Component
// ============================================================================

export interface SetupCompleteProps {
  deviceName?: string;
  deviceStatus: DeviceSetupStatus | null;
  onDisconnect: () => void;
  onReset: () => void;
}

export function SetupComplete({
  deviceName = 'Neurowake-Station',
  deviceStatus,
  onDisconnect,
  onReset,
}: SetupCompleteProps) {
  const successColor = useColor('green');

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      {/* Success Icon & Message */}
      <View style={styles.successSection}>
        <View style={[styles.iconContainer, { backgroundColor: successColor + '15' }]}>
          <Icon name={CheckCircle} size={72} color={successColor} />
        </View>
        <Text variant="heading" style={styles.title}>
          Setup Complete!
        </Text>
        <Text variant="body" style={styles.description}>
          Your Neurowake Station is connected and ready to track your sleep.
        </Text>
      </View>

      {/* Connection Status */}
      <ConnectionStatus
        status={deviceStatus}
        isConnected={true}
        deviceName={deviceName}
        onDisconnect={onDisconnect}
        style={styles.statusCard}
      />

      {/* Reset Button */}
      <Button variant="outline" onPress={onReset} style={styles.resetButton}>
        Disconnect & Reset
      </Button>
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
  successSection: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  iconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    shadowColor: '#30D158',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 30,
    elevation: 15,
  },
  title: {
    marginBottom: 16,
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    paddingHorizontal: 32,
    opacity: 0.75,
    lineHeight: 22,
  },
  statusCard: {
    marginTop: 28,
  },
  resetButton: {
    marginTop: 28,
  },
});
