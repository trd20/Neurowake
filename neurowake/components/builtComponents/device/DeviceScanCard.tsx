import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Spinner } from '@/components/ui/spinner';
import { useColor } from '@/hooks/useColor';
import { Bluetooth, BluetoothSearching, Check, AlertCircle } from 'lucide-react-native';
import { Device } from '@/lib/bleService';

export interface DeviceScanCardProps {
  isScanning: boolean;
  foundDevice: Device | null;
  error: string | null;
  onStartScan: () => void;
  onConnect: (device: Device) => void;
  onRetry: () => void;
  style?: ViewStyle;
}

export function DeviceScanCard({
  isScanning,
  foundDevice,
  error,
  onStartScan,
  onConnect,
  onRetry,
  style,
}: DeviceScanCardProps) {
  const primaryColor = useColor('primary');
  const successColor = useColor('green');
  const errorColor = useColor('red');
  const mutedColor = useColor('textMuted');

  const renderContent = () => {
    if (error) {
      return (
        <>
          <View style={styles.iconContainer}>
            <Icon name={AlertCircle} size={48} color={errorColor} />
          </View>
          <Text style={[styles.statusText, { color: errorColor }]}>
            {error}
          </Text>
          <Button variant="outline" onPress={onRetry} style={styles.button}>
            Try Again
          </Button>
        </>
      );
    }

    if (foundDevice) {
      return (
        <>
          <View style={styles.iconContainer}>
            <View style={[styles.successIcon, { backgroundColor: successColor + '20' }]}>
              <Icon name={Check} size={40} color={successColor} />
            </View>
          </View>
          <Text style={styles.deviceName}>{foundDevice.name || 'Neurowake-Station'}</Text>
          <Text variant="caption" style={styles.deviceId}>
            {foundDevice.id.slice(0, 17)}...
          </Text>
          <Button onPress={() => onConnect(foundDevice)} style={styles.button}>
            Connect Device
          </Button>
        </>
      );
    }

    if (isScanning) {
      return (
        <>
          <View style={[styles.iconContainer, { 
            shadowColor: primaryColor,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.6,
            shadowRadius: 24,
            elevation: 12,
          }]}>
            <Icon name={BluetoothSearching} size={56} color={primaryColor} />
          </View>
          <Spinner variant="dots" size="default" style={styles.spinner} />
          <Text variant="caption" style={{ color: mutedColor, marginTop: 16, fontSize: 14 }}>
            Searching for Neurowake-Station...
          </Text>
        </>
      );
    }

    return (
      <>
        <View style={styles.iconContainer}>
          <View style={[styles.bluetoothIcon, { backgroundColor: primaryColor + '15' }]}>
            <Icon name={Bluetooth} size={40} color={primaryColor} />
          </View>
        </View>
        <Text variant="caption" style={{ color: mutedColor, textAlign: 'center', marginBottom: 24, paddingHorizontal: 16, lineHeight: 20 }}>
          Make sure your Neurowake Station is powered on and nearby
        </Text>
        <Button onPress={onStartScan} style={styles.button}>
          Scan for Device
        </Button>
      </>
    );
  };

  return (
    <Card style={{ ...styles.card, ...style }}>
      <CardHeader>
        <CardTitle>Connect Device</CardTitle>
        <CardDescription>Find and connect to your Neurowake Station</CardDescription>
      </CardHeader>
      <CardContent style={styles.content}>
        {renderContent()}
      </CardContent>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
  content: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  iconContainer: {
    marginBottom: 24,
  },
  bluetoothIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    // Ambient purple glow
    shadowColor: '#AF52DE',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  successIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    // Success glow
    shadowColor: '#30D158',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  statusText: {
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 20,
    fontSize: 15,
    lineHeight: 22,
  },
  deviceName: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  deviceId: {
    marginBottom: 20,
    opacity: 0.7,
  },
  spinner: {
    marginTop: 12,
  },
  button: {
    minWidth: 200,
    marginTop: 12,
  },
});
