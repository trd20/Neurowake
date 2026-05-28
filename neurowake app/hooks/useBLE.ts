import { useState, useCallback, useEffect, useRef } from 'react';
import { Platform, PermissionsAndroid } from 'react-native';
import {
  bleService,
  BLEStatus,
  WiFiNetwork,
  DeviceSetupStatus,
  Device,
  State,
  NEUROWAKE_DEVICE_NAME,
  NEUROWAKE_SERVICE_UUID,
  WIFI_LIST_CHAR_UUID,
} from '@/lib/bleService';
import { supabase } from '@/lib/supabase';
import { Buffer } from 'buffer';

export type SetupStep = 
  | 'idle'
  | 'permissions'
  | 'scanning'
  | 'connecting'
  | 'wifi_scan'
  | 'wifi_select'
  | 'wifi_password'
  | 'sending_wifi'
  | 'sending_auth'
  | 'verifying'
  | 'complete'
  | 'error';

export interface UseBLEState {
  // BLE State
  bleState: State | null;
  status: BLEStatus;
  setupStep: SetupStep;
  error: string | null;
  
  // Device
  foundDevice: Device | null;
  connectedDevice: Device | null;
  
  // WiFi
  wifiNetworks: WiFiNetwork[];
  selectedNetwork: WiFiNetwork | null;
  isLoadingNetworks: boolean;
  
  // Setup Status
  deviceStatus: DeviceSetupStatus | null;
}

export interface UseBLEActions {
  requestPermissions: () => Promise<boolean>;
  startScan: () => Promise<void>;
  stopScan: () => void;
  connectToDevice: (device: Device) => Promise<void>;
  disconnect: () => Promise<void>;
  scanWiFiNetworks: () => Promise<void>;
  selectNetwork: (network: WiFiNetwork) => void;
  sendWiFiCredentials: (password: string, network?: WiFiNetwork | null) => Promise<void>;
  sendAuthCredentials: () => Promise<void>;
  reset: () => void;
  retryStep: () => void;
}

export type UseBLEReturn = UseBLEState & UseBLEActions;

export function useBLE(): UseBLEReturn {
  // State
  const [bleState, setBleState] = useState<State | null>(null);
  const [status, setStatus] = useState<BLEStatus>('idle');
  const [setupStep, setSetupStep] = useState<SetupStep>('idle');
  const [error, setError] = useState<string | null>(null);
  const [foundDevice, setFoundDevice] = useState<Device | null>(null);
  const [connectedDevice, setConnectedDevice] = useState<Device | null>(null);
  const [wifiNetworks, setWifiNetworks] = useState<WiFiNetwork[]>([]);
  const [selectedNetwork, setSelectedNetwork] = useState<WiFiNetwork | null>(null);
  const [isLoadingNetworks, setIsLoadingNetworks] = useState(false);
  const [deviceStatus, setDeviceStatus] = useState<DeviceSetupStatus | null>(null);

  // Refs
  const statusMonitorRef = useRef<(() => void) | null>(null);

  // Monitor BLE state
  useEffect(() => {
    const unsubscribe = bleService.onStateChange((state) => {
      setBleState(state);
    });

    return () => {
      unsubscribe();
      statusMonitorRef.current?.();
      bleService.stopScan();
    };
  }, []);

  // Monitor device status for ERROR states from ESP32
  useEffect(() => {
    if (deviceStatus?.status === 'ERROR' && deviceStatus?.message) {
      console.error('❌ Device reported error:', deviceStatus.message);
      setError(`Device error: ${deviceStatus.message}`);
      setSetupStep('error');
      setIsLoadingNetworks(false);
    }
  }, [deviceStatus]);

  // Request BLE permissions (Android only)
  const requestPermissions = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'ios') {
      return true;
    }

    setSetupStep('permissions');

    try {
      if (Platform.OS === 'android' && Platform.Version >= 31) {
        const results = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);

        const allGranted = Object.values(results).every(
          (result) => result === PermissionsAndroid.RESULTS.GRANTED
        );

        if (!allGranted) {
          setError('Bluetooth permissions are required');
          setSetupStep('error');
          return false;
        }
      } else if (Platform.OS === 'android') {
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );

        if (result !== PermissionsAndroid.RESULTS.GRANTED) {
          setError('Location permission is required for Bluetooth scanning');
          setSetupStep('error');
          return false;
        }
      }

      return true;
    } catch (err) {
      setError('Failed to request permissions');
      setSetupStep('error');
      return false;
    }
  }, []);

  // Start scanning for device
  const startScan = useCallback(async (): Promise<void> => {
    setError(null);
    setStatus('scanning');
    setSetupStep('scanning');
    setFoundDevice(null);

    try {
      await bleService.scanForDevice(
        (device) => {
          setFoundDevice(device);
          setStatus('found');
        },
        (err) => {
          setError(err.message);
          setStatus('error');
          setSetupStep('error');
        },
        20000 // 20 second timeout
      );
    } catch (err) {
      if (err instanceof Error && err.message.includes('timeout')) {
        setError(`${NEUROWAKE_DEVICE_NAME} not found. Make sure it's powered on and nearby.`);
      } else {
        setError(err instanceof Error ? err.message : 'Scan failed');
      }
      setStatus('error');
      setSetupStep('error');
    }
  }, []);

  // Stop scanning
  const stopScan = useCallback((): void => {
    bleService.stopScan();
    if (status === 'scanning') {
      setStatus('idle');
      setSetupStep('idle');
    }
  }, [status]);

  // Connect to device
  const connectToDevice = useCallback(async (device: Device): Promise<void> => {
    setError(null);
    setStatus('connecting');
    setSetupStep('connecting');

    try {
      const connected = await bleService.connectToDevice(device);
      setConnectedDevice(connected);
      setStatus('connected');
      
      // Start monitoring status
      statusMonitorRef.current = bleService.monitorStatus(
        (newStatus) => setDeviceStatus(newStatus),
        (err) => console.warn('Status monitor error:', err)
      );

      // Automatically trigger WiFi scan
      setSetupStep('wifi_scan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
      setStatus('error');
      setSetupStep('error');
    }
  }, []);

  // Disconnect
  const disconnect = useCallback(async (): Promise<void> => {
    statusMonitorRef.current?.();
    statusMonitorRef.current = null;
    await bleService.disconnect();
    setConnectedDevice(null);
    setStatus('idle');
    setSetupStep('idle');
    setWifiNetworks([]);
    setSelectedNetwork(null);
    setDeviceStatus(null);
  }, []);

  // Scan for WiFi networks
  const scanWiFiNetworks = useCallback(async (): Promise<void> => {
    console.log('🔍 Starting WiFi network scan...');
    setIsLoadingNetworks(true);
    setError(null);
    setSetupStep('wifi_scan');

    try {
      const device = bleService.getConnectedDevice();
      if (!device) {
        throw new Error('Device not connected');
      }

      // Set up a promise to wait for the WiFi list notification
      // Timeout is generous because ESP32 scan can take up to ~15s with retries
      // (1s radio prep + up to 3 attempts with 2s delays between them + scan time)
      const networksPromise = new Promise<WiFiNetwork[]>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          console.warn('⏱️ WiFi scan timeout after 30s');
          subscription?.remove();
          reject(new Error('WiFi scan timeout - device did not respond. Try again.'));
        }, 30000);

        const subscription = device.monitorCharacteristicForService(
          NEUROWAKE_SERVICE_UUID,
          WIFI_LIST_CHAR_UUID,
          (error, characteristic) => {
            if (error) {
              // 'Operation was cancelled' is expected when we remove the subscription
              // after successfully receiving data - ignore it
              if (error.message?.includes('cancelled')) {
                return;
              }
              console.error('❌ WiFi list characteristic error:', error);
              clearTimeout(timeoutId);
              subscription?.remove();
              reject(error);
              return;
            }

            if (characteristic?.value) {
              console.log('📡 Received WiFi list from device');
              clearTimeout(timeoutId);
              subscription?.remove();
              
              try {
                // Decode base64
                const decoded = Buffer.from(characteristic.value, 'base64').toString('utf-8');
                console.log('📦 Decoded data length:', decoded.length, 'bytes');
                console.log('📄 Sample:', decoded.substring(0, 100) + '...');
                
                // Validate it's not empty
                if (!decoded || decoded.length === 0) {
                  throw new Error('Empty WiFi list received');
                }
                
                // Parse JSON
                const networks: WiFiNetwork[] = JSON.parse(decoded);
                
                // Validate structure
                if (!Array.isArray(networks)) {
                  throw new Error('WiFi data is not an array');
                }
                
                // Validate each network has required fields
                const validNetworks = networks.filter(net => {
                  const isValid = net && 
                    typeof net.ssid === 'string' && 
                    typeof net.rssi === 'number' &&
                    net.ssid.length > 0;
                  
                  if (!isValid) {
                    console.warn('⚠️ Invalid network entry:', net);
                  }
                  return isValid;
                });
                
                console.log(`✅ Parsed ${validNetworks.length} valid networks`);
                
                if (validNetworks.length === 0) {
                  // Device scanned but found no usable networks
                  // This means the device sent an empty array []
                  // Don't reject - resolve with empty and let the UI handle retry
                  console.warn('⚠️ Device found no WiFi networks');
                  resolve([]);
                  return;
                }
                
                resolve(validNetworks.sort((a, b) => b.rssi - a.rssi));
              } catch (e) {
                console.error('❌ WiFi parse error:', e);
                if (e instanceof SyntaxError) {
                  reject(new Error(`Invalid JSON from device: ${e.message}`));
                } else {
                  reject(new Error(e instanceof Error ? e.message : 'Failed to parse WiFi networks'));
                }
              }
            }
          }
        );
      });

      // Send command to trigger WiFi scan on the device
      console.log('📤 Sending WiFi scan request...');
      await bleService.requestWiFiScan();
      
      // Wait for the notification with results
      const networks = await networksPromise;
      
      if (networks.length === 0) {
        console.warn('⚠️ No WiFi networks found by device');
        setError('No WiFi networks found. Make sure you are near a WiFi router and try again.');
        setSetupStep('error');
        return;
      }
      
      console.log(`✅ Successfully received ${networks.length} networks`);
      setWifiNetworks(networks);
      setSetupStep('wifi_select');
    } catch (err) {
      console.error('❌ WiFi scan failed:', err);
      const errorMsg = err instanceof Error ? err.message : 'Failed to scan WiFi networks';
      setError(errorMsg);
      setSetupStep('error');
      // Don't throw - keep the app stable
    } finally {
      setIsLoadingNetworks(false);
    }
  }, []);

  // Select network
  const selectNetwork = useCallback((network: WiFiNetwork): void => {
    setSelectedNetwork(network);
    setSetupStep('wifi_password');
  }, []);

  // Send WiFi credentials
  // Optional network parameter allows passing the network directly to avoid race conditions
  const sendWiFiCredentials = useCallback(async (password: string, network?: WiFiNetwork | null): Promise<void> => {
    // Use provided network or fall back to selectedNetwork state
    const targetNetwork = network ?? selectedNetwork;
    
    if (!targetNetwork) {
      setError('No network selected');
      return;
    }

    setError(null);
    setStatus('sending');
    setSetupStep('sending_wifi');

    try {
      // Step 1: Send credentials to device
      await bleService.sendWiFiCredentials(targetNetwork.ssid, password);
      
      // Step 2: Send CONNECT command to initiate WiFi connection
      await bleService.sendConnectCommand();
      
      // Wait for device to connect to WiFi (ESP32 takes up to 30s)
      await new Promise((resolve) => setTimeout(resolve, 8000));
      
      // Check status
      const newStatus = await bleService.readDeviceStatus();
      setDeviceStatus(newStatus);

      if (newStatus.wifi_connected) {
        setSetupStep('sending_auth');
      } else {
        throw new Error(newStatus.message || 'Device failed to connect to WiFi');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send WiFi credentials');
      setSetupStep('error');
      setStatus('error');
    }
  }, [selectedNetwork]);

  // Send auth credentials
  const sendAuthCredentials = useCallback(async (): Promise<void> => {
    setError(null);
    setStatus('sending');

    try {
      // Get current session from Supabase
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        throw new Error('No active session. Please log in first.');
      }

      await bleService.sendAuthCredentials(
        session.access_token,
        session.refresh_token,
        session.user.id
      );

      // Wait for device to verify authentication
      setSetupStep('verifying');
      await new Promise((resolve) => setTimeout(resolve, 5000));

      // Check final status
      const finalStatus = await bleService.readDeviceStatus();
      setDeviceStatus(finalStatus);

      // ESP32 sends status "AUTH_SUCCESS" or "COMPLETE" on success
      if (finalStatus.authenticated || finalStatus.status === 'AUTH_SUCCESS' || finalStatus.status === 'COMPLETE') {
        setStatus('success');
        setSetupStep('complete');
      } else {
        throw new Error(finalStatus.message || 'Device setup failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send auth credentials');
      setSetupStep('error');
      setStatus('error');
    }
  }, []);

  // Reset state
  const reset = useCallback((): void => {
    statusMonitorRef.current?.();
    statusMonitorRef.current = null;
    bleService.stopScan();
    bleService.disconnect();
    
    setStatus('idle');
    setSetupStep('idle');
    setError(null);
    setFoundDevice(null);
    setConnectedDevice(null);
    setWifiNetworks([]);
    setSelectedNetwork(null);
    setDeviceStatus(null);
  }, []);

  // Retry current step
  const retryStep = useCallback((): void => {
    setError(null);
    
    switch (setupStep) {
      case 'scanning':
      case 'error':
        if (!connectedDevice) {
          startScan();
        } else {
          scanWiFiNetworks();
        }
        break;
      case 'wifi_scan':
        scanWiFiNetworks();
        break;
      case 'wifi_password':
      case 'sending_wifi':
        setSetupStep('wifi_password');
        break;
      case 'sending_auth':
      case 'verifying':
        sendAuthCredentials();
        break;
      default:
        reset();
    }
  }, [setupStep, connectedDevice, startScan, scanWiFiNetworks, sendAuthCredentials, reset]);

  return {
    // State
    bleState,
    status,
    setupStep,
    error,
    foundDevice,
    connectedDevice,
    wifiNetworks,
    selectedNetwork,
    isLoadingNetworks,
    deviceStatus,
    
    // Actions
    requestPermissions,
    startScan,
    stopScan,
    connectToDevice,
    disconnect,
    scanWiFiNetworks,
    selectNetwork,
    sendWiFiCredentials,
    sendAuthCredentials,
    reset,
    retryStep,
  };
}
