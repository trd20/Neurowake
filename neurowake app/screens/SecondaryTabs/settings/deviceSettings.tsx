import React, { useState, useCallback } from 'react';
import { View, RefreshControl } from 'react-native';
import { ScrollView } from '@/components/ui/scroll-view';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { useColor } from '@/hooks/useColor';
import { useToast } from '@/components/ui/toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, Wifi, RefreshCw } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import {
  DeviceConnectionCard,
  SettingsWiFiNetworkList as WiFiNetworkList,
  DeviceSetupProgress,
  SettingsGroup,
  SettingsListItem,
  type ConnectionState,
  type SettingsWiFiNetwork as WiFiNetwork,
  type SetupStep,
} from '@/components/builtComponents/settings';

export default function DeviceSettings({ navigation }: any) {
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const insets = useSafeAreaInsets();

  const backgroundColor = useColor('background');
  const primaryColor = useColor('primary');
  const textColor = useColor('text');

  // State
  const [refreshing, setRefreshing] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connected');
  const [isScanning, setIsScanning] = useState(false);
  const [showWiFiDialog, setShowWiFiDialog] = useState(false);

  // Mock data - replace with actual data
  const [wifiNetworks] = useState<WiFiNetwork[]>([
    { ssid: 'Home Network', signalStrength: 85, isSecured: true, isConnected: true },
    { ssid: 'Office WiFi', signalStrength: 72, isSecured: true, isConnected: false },
    { ssid: 'Guest Network', signalStrength: 45, isSecured: false, isConnected: false },
  ]);

  const [setupSteps] = useState<SetupStep[]>([
    { id: '1', label: 'Connect to device', completed: true },
    { id: '2', label: 'Configure WiFi', completed: true },
    { id: '3', label: 'Sync time', completed: false },
    { id: '4', label: 'Test sensors', completed: false },
  ]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await new Promise((resolve) => setTimeout(resolve, 300));
    setRefreshing(false);
  }, []);

  const handleScanNetworks = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsScanning(true);
    setTimeout(() => {
      setIsScanning(false);
      showSuccessToast('Scan complete', 'Found 3 networks');
    }, 2000);
  };

  const handleNetworkPress = (network: WiFiNetwork) => {
    if (!network.isConnected) {
      setShowWiFiDialog(true);
    }
  };

  const handleDisconnect = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setConnectionState('disconnected');
    showSuccessToast('Disconnected', 'Device has been disconnected');
  };

  const handleReconnect = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setConnectionState('connecting');
    setTimeout(() => {
      setConnectionState('connected');
      showSuccessToast('Connected', 'Device connected successfully');
    }, 1500);
  };

  return (
    <View style={{ flex: 1, backgroundColor }}>
      {/* Header */}
      <View
        style={{
          paddingTop: insets.top + 16,
          paddingHorizontal: 24,
          paddingBottom: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <Button
          variant="ghost"
          onPress={() => navigation && navigation.goBack()}
          style={{ width: 40, height: 40, padding: 0 }}
        >
          <Icon name={ArrowLeft} size={24} color={textColor} />
        </Button>
        <Text variant="heading" style={{ fontWeight: '800', flex: 1 }}>
          Device Settings
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 100,
          gap: 24,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={primaryColor}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Device Connection Status */}
        <DeviceConnectionCard
          deviceName="Neurowake Station"
          deviceId="NWS-001234"
          connectionState={connectionState}
          batteryLevel={87}
          signalStrength={92}
          lastSync={new Date()}
        />

        {/* Setup Progress */}
        {connectionState === 'connected' && (
          <DeviceSetupProgress steps={setupSteps} currentStep={2} />
        )}

        {/* Connection Actions */}
        <SettingsGroup title="Connection">
          {connectionState === 'connected' ? (
            <>
              <SettingsListItem
                label="Reconnect Device"
                icon={RefreshCw}
                onPress={handleReconnect}
              />
              <SettingsListItem
                label="Disconnect Device"
                icon={Wifi}
                onPress={handleDisconnect}
                destructive
                showChevron={false}
              />
            </>
          ) : (
            <SettingsListItem
              label="Connect to Device"
              icon={Wifi}
              onPress={handleReconnect}
            />
          )}
        </SettingsGroup>

        {/* WiFi Networks */}
        {connectionState === 'connected' && (
          <View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <Text
                variant="caption"
                style={{
                  fontSize: 13,
                  fontWeight: '600',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                }}
              >
                WiFi Networks
              </Text>
              <Button variant="ghost" onPress={handleScanNetworks} disabled={isScanning}>
                <Icon name={RefreshCw} size={16} color={primaryColor} />
                <Text style={{ marginLeft: 6, fontSize: 13, color: primaryColor }}>
                  {isScanning ? 'Scanning...' : 'Scan'}
                </Text>
              </Button>
            </View>
            <WiFiNetworkList
              networks={wifiNetworks}
              onNetworkPress={handleNetworkPress}
              isScanning={isScanning}
            />
          </View>
        )}
      </ScrollView>

      {/* WiFi Password Dialog */}
      <AlertDialog
        isVisible={showWiFiDialog}
        onClose={() => setShowWiFiDialog(false)}
        title="Connect to WiFi"
        description="Enter the password to connect to this network."
        confirmText="Connect"
        cancelText="Cancel"
        onConfirm={() => {
          setShowWiFiDialog(false);
          showSuccessToast('Connected', 'Successfully connected to WiFi');
        }}
        onCancel={() => setShowWiFiDialog(false)}
      />
    </View>
  );
}
