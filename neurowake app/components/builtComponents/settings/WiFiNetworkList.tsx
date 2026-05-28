import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Spinner } from '@/components/ui/spinner';
import { useColor } from '@/hooks/useColor';
import { Wifi, Lock, Signal } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import * as Haptics from 'expo-haptics';

export interface WiFiNetwork {
  ssid: string;
  signalStrength: number;
  isSecured: boolean;
  isConnected?: boolean;
}

export interface WiFiNetworkListProps {
  networks: WiFiNetwork[];
  onNetworkPress: (network: WiFiNetwork) => void;
  isScanning?: boolean;
}

export function WiFiNetworkList({
  networks,
  onNetworkPress,
  isScanning = false,
}: WiFiNetworkListProps) {
  const textColor = useColor('text');
  const mutedColor = useColor('textMuted');
  const cardBackground = useColor('card');
  const primaryColor = useColor('primary');

  const getSignalIcon = (strength: number) => {
    // Returns appropriate signal icon based on strength
    return Signal;
  };

  const handleNetworkPress = (network: WiFiNetwork) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onNetworkPress(network);
  };

  if (isScanning) {
    return (
      <Card
        style={{
          padding: 32,
          backgroundColor: cardBackground,
          borderRadius: 20,
          alignItems: 'center',
        }}
      >
        <Spinner color={primaryColor} />
        <Text style={{ marginTop: 16, color: mutedColor }}>Scanning for networks...</Text>
      </Card>
    );
  }

  return (
    <Card
      style={{
        padding: 0,
        backgroundColor: cardBackground,
        borderRadius: 20,
        overflow: 'hidden',
      }}
    >
      {networks.map((network, index) => (
        <TouchableOpacity
          key={`${network.ssid}-${index}`}
          onPress={() => handleNetworkPress(network)}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            padding: 16,
            borderBottomWidth: index < networks.length - 1 ? 1 : 0,
            borderBottomColor: mutedColor + '20',
          }}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              backgroundColor: network.isConnected
                ? primaryColor + '20'
                : mutedColor + '15',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 14,
            }}
          >
            <Icon
              name={Wifi}
              size={20}
              color={network.isConnected ? primaryColor : mutedColor}
            />
          </View>

          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: network.isConnected ? '700' : '500',
                  color: textColor,
                }}
              >
                {network.ssid}
              </Text>
              {network.isSecured && (
                <Icon name={Lock} size={14} color={mutedColor} />
              )}
            </View>
            {network.isConnected && (
              <Text style={{ fontSize: 12, color: primaryColor, marginTop: 2 }}>
                Connected
              </Text>
            )}
          </View>

          <View style={{ alignItems: 'flex-end' }}>
            <Icon
              name={getSignalIcon(network.signalStrength)}
              size={20}
              color={mutedColor}
            />
            <Text style={{ fontSize: 11, color: mutedColor, marginTop: 2 }}>
              {network.signalStrength}%
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </Card>
  );
}
