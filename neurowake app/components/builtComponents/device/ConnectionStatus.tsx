import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Button } from '@/components/ui/button';
import { useColor } from '@/hooks/useColor';
import { 
  Check, 
  AlertCircle, 
  Wifi, 
  WifiOff, 
  User, 
  UserX,
  RefreshCw,
  Power,
} from 'lucide-react-native';
import { DeviceSetupStatus } from '@/lib/bleService';

export interface ConnectionStatusProps {
  status: DeviceSetupStatus | null;
  isConnected: boolean;
  deviceName?: string;
  onDisconnect: () => void;
  onRetry?: () => void;
  style?: ViewStyle;
}

export function ConnectionStatus({
  status,
  isConnected,
  deviceName = 'Neurowake-Station',
  onDisconnect,
  onRetry,
  style,
}: ConnectionStatusProps) {
  const primaryColor = useColor('primary');
  const successColor = useColor('green');
  const errorColor = useColor('red');
  const mutedColor = useColor('textMuted');
  const borderColor = useColor('border');

  if (!isConnected) {
    return (
      <Card style={{ ...styles.card, ...style }}>
        <CardContent style={styles.content}>
          <View style={[styles.statusIcon, { backgroundColor: mutedColor + '20' }]}>
            <Icon name={Power} size={24} color={mutedColor} />
          </View>
          <Text style={[styles.statusText, { color: mutedColor }]}>
            Not connected
          </Text>
        </CardContent>
      </Card>
    );
  }

  // Use ESP32 status format: wifi_connected, authenticated, status, message
  const isReady = status?.status === 'COMPLETE' || status?.status === 'AUTH_SUCCESS';
  const hasError = status?.status === 'ERROR' || status?.status === 'WIFI_FAILED' || status?.status === 'AUTH_FAILED';
  const errorMessage = status?.message;

  return (
    <Card style={{ ...styles.card, ...style }}>
      <CardContent style={styles.content}>
        {/* Device Name & Status */}
        <View style={styles.header}>
          <View style={styles.deviceInfo}>
            <View
              style={[
                styles.statusDot,
                { 
                  backgroundColor: isReady ? successColor : hasError ? errorColor : primaryColor,
                  shadowColor: isReady ? successColor : hasError ? errorColor : primaryColor,
                },
              ]}
            />
            <Text style={styles.deviceName}>{deviceName}</Text>
          </View>
          <Button variant="ghost" size="sm" onPress={onDisconnect}>
            Disconnect
          </Button>
        </View>

        {/* Status Items */}
        <View style={[styles.statusGrid, { borderTopColor: borderColor }]}>
          {/* WiFi Status */}
          <View style={styles.statusItem}>
            <Icon
              name={status?.wifi_connected ? Wifi : WifiOff}
              size={18}
              color={status?.wifi_connected ? successColor : mutedColor}
            />
            <Text
              variant="caption"
              style={{
                color: status?.wifi_connected ? successColor : mutedColor,
                marginLeft: 6,
              }}
            >
              {status?.wifi_connected ? 'WiFi Connected' : 'WiFi Disconnected'}
            </Text>
          </View>

          {/* Auth Status */}
          <View style={styles.statusItem}>
            <Icon
              name={status?.authenticated ? User : UserX}
              size={18}
              color={status?.authenticated ? successColor : mutedColor}
            />
            <Text
              variant="caption"
              style={{
                color: status?.authenticated ? successColor : mutedColor,
                marginLeft: 6,
              }}
            >
              {status?.authenticated ? 'Account Synced' : 'Account Not Synced'}
            </Text>
          </View>
        </View>

        {/* IP Address (when connected) */}
        {status?.ip && (
          <Text variant="caption" style={{ color: mutedColor, marginTop: 8 }}>
            IP: {status.ip}
          </Text>
        )}

        {/* Error Message */}
        {hasError && errorMessage && (
          <View style={styles.errorContainer}>
            <Icon name={AlertCircle} size={16} color={errorColor} />
            <Text variant="caption" style={[styles.errorText, { color: errorColor }]}>
              {errorMessage}
            </Text>
            {onRetry && (
              <Button variant="ghost" size="sm" onPress={onRetry} icon={RefreshCw}>
                Retry
              </Button>
            )}
          </View>
        )}

        {/* Ready State */}
        {isReady && (
          <View style={[styles.readyBanner, { backgroundColor: successColor + '15' }]}>
            <Icon name={Check} size={18} color={successColor} />
            <Text style={[styles.readyText, { color: successColor }]}>
              Device is ready
            </Text>
          </View>
        )}
      </CardContent>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
  content: {
    paddingVertical: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  deviceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
    // Glow effect
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
    elevation: 4,
  },
  deviceName: {
    fontSize: 17,
    fontWeight: '700',
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 20,
  },
  statusItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  statusText: {
    fontSize: 15,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    padding: 16,
    borderRadius: 16,
    gap: 10,
    backgroundColor: 'rgba(255, 69, 58, 0.1)',
  },
  errorText: {
    flex: 1,
    fontSize: 14,
  },
  readyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    padding: 16,
    borderRadius: 16,
    gap: 10,
  },
  readyText: {
    fontWeight: '600',
    fontSize: 15,
  },
});
