import React from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Badge } from '@/components/ui/badge';
import { useColor } from '@/hooks/useColor';
import { Bluetooth, Check, AlertCircle } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';

export type ConnectionState = 'connected' | 'disconnected' | 'connecting';

export interface DeviceConnectionCardProps {
  deviceName?: string;
  deviceId?: string;
  connectionState: ConnectionState;
  batteryLevel?: number;
  signalStrength?: number;
  lastSync?: Date;
}

export function DeviceConnectionCard({
  deviceName = 'Neurowake Station',
  deviceId,
  connectionState,
  batteryLevel,
  signalStrength,
  lastSync,
}: DeviceConnectionCardProps) {
  const primaryColor = useColor('primary');
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const cardBackground = useColor('card');

  const getStatusColor = () => {
    switch (connectionState) {
      case 'connected':
        return '#10b981'; // green
      case 'connecting':
        return '#f59e0b'; // amber
      case 'disconnected':
        return '#ef4444'; // red
    }
  };

  const getStatusText = () => {
    switch (connectionState) {
      case 'connected':
        return 'Connected';
      case 'connecting':
        return 'Connecting...';
      case 'disconnected':
        return 'Disconnected';
    }
  };

  return (
    <Card
      style={{
        padding: 20,
        backgroundColor: cardBackground,
        borderRadius: 20,
      }}
    >
      {/* Header with Icon and Status */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            backgroundColor: primaryColor + '15',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 14,
          }}
        >
          <Icon name={Bluetooth} size={26} color={primaryColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: textColor }}>
            {deviceName}
          </Text>
          {deviceId && (
            <Text style={{ fontSize: 13, color: mutedColor, marginTop: 2 }}>
              ID: {deviceId}
            </Text>
          )}
        </View>
        <Badge
          variant={connectionState === 'connected' ? 'default' : 'destructive'}
          style={{
            backgroundColor: getStatusColor() + '20',
            borderColor: getStatusColor(),
            borderWidth: 1,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '600', color: getStatusColor() }}>
            {getStatusText()}
          </Text>
        </Badge>
      </View>

      {/* Device Info Grid */}
      {connectionState === 'connected' && (
        <View
          style={{
            flexDirection: 'row',
            gap: 12,
            paddingTop: 16,
            borderTopWidth: 1,
            borderTopColor: mutedColor + '20',
          }}
        >
          {batteryLevel !== undefined && (
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>
                Battery
              </Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>
                {batteryLevel}%
              </Text>
            </View>
          )}
          {signalStrength !== undefined && (
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>
                Signal
              </Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>
                {signalStrength}%
              </Text>
            </View>
          )}
          {lastSync && (
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>
                Last Sync
              </Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>
                {lastSync.toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
