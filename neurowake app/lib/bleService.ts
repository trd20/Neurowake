import { BleManager, Device, Characteristic, State } from 'react-native-ble-plx';
import { Buffer } from 'buffer';

// NeuroWake Station BLE Configuration
export const NEUROWAKE_DEVICE_NAME = 'Neurowake-Station';

// BLE UUIDs - MUST match the ESP32 firmware (main.cpp)
export const NEUROWAKE_SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';

// Characteristic UUIDs from ESP32 firmware
export const COMMAND_CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';      // Commands to device (Write)
export const WIFI_LIST_CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a9';    // WiFi list from device (Read/Notify)
export const CREDENTIALS_CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26aa';  // WiFi credentials to device (Write)
export const SESSION_CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26ab';      // Supabase session to device (Write)
export const STATUS_CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26ac';       // Status from device (Read/Notify)

// BLE Commands (must match ESP32 firmware)
export const BLE_COMMANDS = {
  SCAN_WIFI: 'SCAN_WIFI',
  CONNECT: 'CONNECT',
  GET_STATUS: 'GET_STATUS',
  DISCONNECT: 'DISCONNECT',
} as const;

// BLE Status types
export type BLEStatus =
  | 'idle'
  | 'scanning'
  | 'found'
  | 'connecting'
  | 'connected'
  | 'discovering'
  | 'ready'
  | 'sending'
  | 'success'
  | 'error';

// WiFi Network type - matches ESP32 firmware JSON format
export type WiFiNetwork = {
  ssid: string;
  rssi: number;
  security: string;  // "Open", "WEP", "WPA", "WPA2", "WPA/WPA2", "WPA2-Enterprise", "WPA3"
  quality: string;   // "Excellent", "Good", "Fair", "Weak", "VeryWeak"
  open: boolean;     // True if network is open (no password required)
};

// Device Status type - matches ESP32 firmware JSON format
export type DeviceSetupStatus = {
  status: string;           // "READY", "SCANNING", "WIFI_CONNECTED", "AUTH_SUCCESS", "COMPLETE", etc.
  message?: string;         // Optional status message
  wifi_connected: boolean;  // WiFi connection state
  authenticated: boolean;   // Supabase authentication state
  user_id?: string;         // User ID after authentication
  ip?: string;              // Device IP address after WiFi connection
};

// Singleton BLE Manager
class BLEService {
  private static instance: BLEService;
  private manager: BleManager;
  private connectedDevice: Device | null = null;

  private constructor() {
    this.manager = new BleManager();
  }

  public static getInstance(): BLEService {
    if (!BLEService.instance) {
      BLEService.instance = new BLEService();
    }
    return BLEService.instance;
  }

  // Get BLE state
  async getState(): Promise<State> {
    return await this.manager.state();
  }

  // Subscribe to BLE state changes
  onStateChange(callback: (state: State) => void): () => void {
    const subscription = this.manager.onStateChange((state) => {
      callback(state);
    }, true);
    return () => subscription.remove();
  }

  // Scan for NeuroWake Station
  async scanForDevice(
    onDeviceFound: (device: Device) => void,
    onError: (error: Error) => void,
    timeout: number = 15000
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.stopScan();
        reject(new Error('Scan timeout - device not found'));
      }, timeout);

      this.manager.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
        if (error) {
          clearTimeout(timeoutId);
          this.stopScan();
          onError(error);
          reject(error);
          return;
        }

        if (device?.name === NEUROWAKE_DEVICE_NAME || device?.localName === NEUROWAKE_DEVICE_NAME) {
          clearTimeout(timeoutId);
          this.stopScan();
          onDeviceFound(device);
          resolve();
        }
      });
    });
  }

  // Stop scanning
  stopScan(): void {
    this.manager.stopDeviceScan();
  }

  // Connect to device
  async connectToDevice(device: Device): Promise<Device> {
    try {
      const connectedDevice = await device.connect({ timeout: 10000 });
      const deviceWithServices = await connectedDevice.discoverAllServicesAndCharacteristics();
      this.connectedDevice = deviceWithServices;
      return deviceWithServices;
    } catch (error) {
      throw new Error(`Failed to connect: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // Disconnect from device
  async disconnect(): Promise<void> {
    if (this.connectedDevice) {
      try {
        await this.connectedDevice.cancelConnection();
      } catch (error) {
        console.warn('Disconnect error:', error);
      }
      this.connectedDevice = null;
    }
  }

  // Check if connected
  isConnected(): boolean {
    return this.connectedDevice !== null;
  }

  // Get connected device
  getConnectedDevice(): Device | null {
    return this.connectedDevice;
  }

  // Request WiFi scan from device
  async requestWiFiScan(): Promise<void> {
    if (!this.connectedDevice) {
      throw new Error('Device not connected');
    }

    // Send command to trigger WiFi scan on the device
    const command = Buffer.from(BLE_COMMANDS.SCAN_WIFI).toString('base64');
    await this.connectedDevice.writeCharacteristicWithResponseForService(
      NEUROWAKE_SERVICE_UUID,
      COMMAND_CHAR_UUID,
      command
    );
  }

  // Read WiFi networks list from device
  async readWiFiNetworks(): Promise<WiFiNetwork[]> {
    if (!this.connectedDevice) {
      throw new Error('Device not connected');
    }

    try {
      const characteristic = await this.connectedDevice.readCharacteristicForService(
        NEUROWAKE_SERVICE_UUID,
        WIFI_LIST_CHAR_UUID
      );

      if (!characteristic.value) {
        return [];
      }

      const decoded = Buffer.from(characteristic.value, 'base64').toString('utf-8');
      const networks: WiFiNetwork[] = JSON.parse(decoded);
      return networks.sort((a, b) => b.rssi - a.rssi);
    } catch (error) {
      console.error('Error reading WiFi networks:', error);
      return [];
    }
  }

  // Send WiFi credentials to device
  async sendWiFiCredentials(ssid: string, password: string): Promise<boolean> {
    if (!this.connectedDevice) {
      throw new Error('Device not connected');
    }

    try {
      const payload = JSON.stringify({ ssid, password });
      const encoded = Buffer.from(payload).toString('base64');
      
      await this.connectedDevice.writeCharacteristicWithResponseForService(
        NEUROWAKE_SERVICE_UUID,
        CREDENTIALS_CHAR_UUID,
        encoded
      );
      return true;
    } catch (error) {
      console.error('Error sending WiFi credentials:', error);
      throw new Error('Failed to send WiFi credentials');
    }
  }

  // Send CONNECT command to device to initiate WiFi connection
  // Must be called AFTER sendWiFiCredentials()
  async sendConnectCommand(): Promise<void> {
    if (!this.connectedDevice) {
      throw new Error('Device not connected');
    }

    const command = Buffer.from(BLE_COMMANDS.CONNECT).toString('base64');
    await this.connectedDevice.writeCharacteristicWithResponseForService(
      NEUROWAKE_SERVICE_UUID,
      COMMAND_CHAR_UUID,
      command
    );
  }

  // Send user auth credentials to device
  // NOTE: Uses snake_case keys to match ESP32 firmware expectations
  async sendAuthCredentials(accessToken: string, refreshToken: string, userId: string): Promise<boolean> {
    if (!this.connectedDevice) {
      throw new Error('Device not connected');
    }

    try {
      // Use snake_case keys as expected by ESP32 firmware
      const payload = JSON.stringify({ 
        access_token: accessToken, 
        refresh_token: refreshToken, 
        user_id: userId 
      });
      const encoded = Buffer.from(payload).toString('base64');
      
      await this.connectedDevice.writeCharacteristicWithResponseForService(
        NEUROWAKE_SERVICE_UUID,
        SESSION_CHAR_UUID,
        encoded
      );
      return true;
    } catch (error) {
      console.error('Error sending auth credentials:', error);
      throw new Error('Failed to send authentication credentials');
    }
  }

  // Read device setup status
  async readDeviceStatus(): Promise<DeviceSetupStatus> {
    if (!this.connectedDevice) {
      throw new Error('Device not connected');
    }

    try {
      const characteristic = await this.connectedDevice.readCharacteristicForService(
        NEUROWAKE_SERVICE_UUID,
        STATUS_CHAR_UUID
      );

      if (!characteristic.value) {
        return { status: 'UNKNOWN', wifi_connected: false, authenticated: false };
      }

      const decoded = Buffer.from(characteristic.value, 'base64').toString('utf-8');
      return JSON.parse(decoded);
    } catch (error) {
      console.error('Error reading device status:', error);
      return { status: 'ERROR', message: 'Failed to read status', wifi_connected: false, authenticated: false };
    }
  }

  // Monitor status characteristic for real-time updates
  monitorStatus(
    onStatusUpdate: (status: DeviceSetupStatus) => void,
    onError: (error: Error) => void
  ): (() => void) | null {
    if (!this.connectedDevice) {
      return null;
    }

    const subscription = this.connectedDevice.monitorCharacteristicForService(
      NEUROWAKE_SERVICE_UUID,
      STATUS_CHAR_UUID,
      (error, characteristic) => {
        if (error) {
          onError(error);
          return;
        }

        if (characteristic?.value) {
          try {
            const decoded = Buffer.from(characteristic.value, 'base64').toString('utf-8');
            const status: DeviceSetupStatus = JSON.parse(decoded);
            onStatusUpdate(status);
          } catch (e) {
            onError(new Error('Failed to parse status'));
          }
        }
      }
    );

    return () => subscription.remove();
  }

  // Cleanup
  destroy(): void {
    this.stopScan();
    this.disconnect();
    this.manager.destroy();
  }
}

// Export singleton instance
export const bleService = BLEService.getInstance();

// Export types from the library
export type { Device, Characteristic, State };
