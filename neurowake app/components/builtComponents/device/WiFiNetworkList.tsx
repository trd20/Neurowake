import React from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, ViewStyle } from 'react-native';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Spinner } from '@/components/ui/spinner';
import { useColor } from '@/hooks/useColor';
import { Wifi, WifiOff, Lock, RefreshCw, Signal, SignalLow, SignalMedium, SignalHigh } from 'lucide-react-native';
import { WiFiNetwork } from '@/lib/bleService';

export interface WiFiNetworkListProps {
  networks: WiFiNetwork[];
  isLoading: boolean;
  onSelectNetwork: (network: WiFiNetwork) => void;
  onRefresh: () => void;
  style?: ViewStyle;
}

function getSignalIcon(rssi: number) {
  if (rssi >= -50) return SignalHigh;
  if (rssi >= -70) return SignalMedium;
  if (rssi >= -80) return SignalLow;
  return Signal;
}

function getSignalStrength(rssi: number): string {
  if (rssi >= -50) return 'Excellent';
  if (rssi >= -70) return 'Good';
  if (rssi >= -80) return 'Fair';
  return 'Weak';
}

export function WiFiNetworkList({
  networks,
  isLoading,
  onSelectNetwork,
  onRefresh,
  style,
}: WiFiNetworkListProps) {
  const primaryColor = useColor('primary');
  const borderColor = useColor('border');
  const mutedColor = useColor('textMuted');
  const cardColor = useColor('card');

  const renderNetwork = ({ item }: { item: WiFiNetwork }) => {
    const SignalIcon = getSignalIcon(item.rssi);
    
    return (
      <TouchableOpacity
        style={[styles.networkItem, { borderBottomColor: borderColor }]}
        onPress={() => onSelectNetwork(item)}
        activeOpacity={0.7}
      >
        <View style={styles.networkInfo}>
          <Icon name={Wifi} size={20} color={primaryColor} />
          <View style={styles.networkText}>
            <Text style={styles.ssid}>{item.ssid}</Text>
            <Text variant="caption" style={{ color: mutedColor }}>
              {item.quality || getSignalStrength(item.rssi)} • {item.security}
            </Text>
          </View>
        </View>
        <View style={styles.networkMeta}>
          {!item.open && (
            <Icon name={Lock} size={14} color={mutedColor} style={styles.lockIcon} />
          )}
          <Icon name={SignalIcon} size={18} color={mutedColor} />
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmpty = () => {
    if (isLoading) {
      return (
        <View style={styles.emptyContainer}>
          <Spinner variant="dots" size="default" />
          <Text variant="caption" style={{ color: mutedColor, marginTop: 12 }}>
            Scanning for networks...
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <Icon name={WifiOff} size={40} color={mutedColor} />
        <Text variant="caption" style={{ color: mutedColor, marginTop: 12, textAlign: 'center' }}>
          No networks found.{'\n'}Make sure the device is connected.
        </Text>
      </View>
    );
  };

  return (
    <Card style={{ ...styles.card, ...style }}>
      <CardHeader style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <CardTitle>WiFi Networks</CardTitle>
            <CardDescription>Select a network for your device</CardDescription>
          </View>
          <Button
            variant="ghost"
            size="icon"
            onPress={onRefresh}
            disabled={isLoading}
          >
            <Icon name={RefreshCw} size={20} color={primaryColor} />
          </Button>
        </View>
      </CardHeader>
      <CardContent style={styles.content}>
        {networks.length > 0 ? (
          <FlatList
            data={networks}
            keyExtractor={(item) => item.ssid}
            renderItem={renderNetwork}
            scrollEnabled={false}
            style={[styles.list, { backgroundColor: cardColor }]}
          />
        ) : (
          renderEmpty()
        )}
      </CardContent>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
  header: {
    marginBottom: 0,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  content: {
    paddingTop: 8,
  },
  list: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  networkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  networkInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  networkText: {
    marginLeft: 12,
  },
  ssid: {
    fontSize: 16,
    fontWeight: '500',
  },
  networkMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lockIcon: {
    marginRight: 8,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
});
