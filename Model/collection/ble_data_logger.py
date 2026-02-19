"""
Neurowake Beacon BLE Data Logger
High-performance data logger for recording EOG data from Neurowake Beacon device.
"""

import asyncio
import signal
import struct
from datetime import datetime
from typing import List, Optional
import csv
import sys

try:
    from bleak import BleakClient, BleakScanner
    from bleak.exc import BleakError
except ImportError:
    print("Error: bleak library not found. Install with: pip install bleak")
    sys.exit(1)


# ===========================
# Configuration Constants
# ===========================
DEVICE_NAME = "Neurowake Beacon"
SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
DATA_CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"
EXPECTED_SAMPLES_PER_SESSION = 1500  # 30 seconds at ~20ms intervals
MTU_PAYLOAD_SIZE = 244  # bytes per notification
SAMPLES_PER_PACKET = MTU_PAYLOAD_SIZE // 2  # 122 uint16_t samples per packet


# ===========================
# Data Logger Class
# ===========================
class NeurowakeDataLogger:
    """Manages BLE connection and data logging for Neurowake Beacon."""
    
    def __init__(self):
        self.device_address: Optional[str] = None
        self.client: Optional[BleakClient] = None
        self.is_running = True
        self.current_session_data: List[int] = []
        self.recorded_sessions: List[dict] = []
        self.start_date = datetime.now()
        self.session_start_time: Optional[datetime] = None
        self.packets_received = 0
        
        # Setup signal handlers for graceful shutdown
        signal.signal(signal.SIGINT, self._signal_handler)
        signal.signal(signal.SIGTERM, self._signal_handler)
    
    def _signal_handler(self, signum, frame):
        """Handle Ctrl+C and termination signals."""
        print("\n\n🛑 Termination signal received. Saving data...")
        self.is_running = False
    
    async def scan_for_device(self) -> Optional[str]:
        """Scan for Neurowake Beacon and return its address."""
        print(f"🔍 Scanning for '{DEVICE_NAME}'...")
        
        try:
            devices = await BleakScanner.discover(timeout=10.0)
            
            for device in devices:
                if device.name and DEVICE_NAME in device.name:
                    print(f"✅ Found {device.name} at {device.address}")
                    return device.address
            
            print(f"❌ Device '{DEVICE_NAME}' not found.")
            return None
            
        except Exception as e:
            print(f"⚠️  Scan error: {e}")
            return None
    
    def _notification_handler(self, sender: int, data: bytearray):
        """
        Handle incoming BLE notifications containing uint16_t samples.
        
        Args:
            sender: Characteristic handle that sent the notification
            data: Raw bytearray containing packed uint16_t values
        """
        # Mark session start on first packet
        if not self.current_session_data:
            self.session_start_time = datetime.now()
            self.packets_received = 0
            print(f"\n📊 Recording session started at {self.session_start_time.strftime('%H:%M:%S')}")
        
        # Decode uint16_t samples (little-endian)
        num_samples = len(data) // 2
        samples = struct.unpack(f'<{num_samples}H', data)
        self.current_session_data.extend(samples)
        self.packets_received += 1
        
        # Progress indicator
        progress = len(self.current_session_data)
        print(f"   Packet {self.packets_received}: {num_samples} samples | Total: {progress}/{EXPECTED_SAMPLES_PER_SESSION}", end='\r')
        
        # Check if session is complete (~1500 samples = 13 packets of 122 samples)
        # Allow small tolerance for last packet
        if progress >= EXPECTED_SAMPLES_PER_SESSION - SAMPLES_PER_PACKET:
            self._finalize_session()
    
    def _finalize_session(self):
        """Store completed recording session."""
        if not self.current_session_data:
            return
        
        session = {
            'timestamp': self.session_start_time,
            'data': self.current_session_data.copy(),
            'sample_count': len(self.current_session_data)
        }
        
        self.recorded_sessions.append(session)
        
        print(f"\n✅ Session complete: {session['sample_count']} samples recorded")
        print(f"   Total sessions: {len(self.recorded_sessions)}")
        
        # Reset for next session
        self.current_session_data.clear()
        self.session_start_time = None
        self.packets_received = 0
    
    async def connect_and_subscribe(self, address: str) -> bool:
        """
        Connect to device and subscribe to data notifications.
        
        Args:
            address: BLE device address
            
        Returns:
            True if connection and subscription successful
        """
        try:
            print(f"\n🔗 Connecting to {address}...")
            
            # Create client with extended timeout
            self.client = BleakClient(address, timeout=20.0)
            await self.client.connect()
            
            if not self.client.is_connected:
                print("❌ Connection failed")
                return False
            
            print("✅ Connected successfully")
            
            # Log MTU (Maximum Transmission Unit)
            try:
                mtu = self.client.mtu_size
                print(f"   MTU: {mtu} bytes")
            except:
                pass  # MTU not always available on all platforms
            
            # Subscribe to data characteristic
            print(f"📡 Subscribing to notifications...")
            await self.client.start_notify(DATA_CHAR_UUID, self._notification_handler)
            print("✅ Subscription active - waiting for data...\n")
            
            return True
            
        except BleakError as e:
            print(f"❌ BLE Error: {e}")
            return False
        except Exception as e:
            print(f"❌ Unexpected error: {e}")
            return False
    
    async def disconnect(self):
        """Gracefully disconnect from device."""
        if self.client and self.client.is_connected:
            try:
                await self.client.stop_notify(DATA_CHAR_UUID)
                await self.client.disconnect()
                print("🔌 Disconnected")
            except:
                pass  # Ignore errors during cleanup
    
    async def run(self):
        """Main event loop with auto-reconnection logic."""
        print("=" * 60)
        print("  Neurowake Beacon Data Logger")
        print("=" * 60)
        print(f"Started: {self.start_date.strftime('%d/%m/%Y %H:%M:%S')}\n")
        
        while self.is_running:
            # Scan for device if not connected
            if not self.device_address:
                self.device_address = await self.scan_for_device()
                
                if not self.device_address:
                    print("⏳ Retrying in 5 seconds...")
                    await asyncio.sleep(5)
                    continue
            
            # Attempt connection
            connected = await self.connect_and_subscribe(self.device_address)
            
            if not connected:
                print("⏳ Reconnecting in 5 seconds...")
                self.device_address = None  # Force rescan
                await asyncio.sleep(5)
                continue
            
            # Monitor connection and collect data
            try:
                while self.is_running and self.client.is_connected:
                    await asyncio.sleep(1)
                
                # If loop exits due to disconnection (not user termination)
                if self.is_running:
                    print("\n⚠️  Connection lost. Reconnecting...")
                    
                    # Save partial session if any data collected
                    if self.current_session_data:
                        print(f"   Saving partial session ({len(self.current_session_data)} samples)...")
                        self._finalize_session()
                    
                    self.device_address = None  # Force rescan
                    await asyncio.sleep(2)
                
            except Exception as e:
                print(f"\n⚠️  Error during data collection: {e}")
                await self.disconnect()
                self.device_address = None
                await asyncio.sleep(2)
            
            finally:
                await self.disconnect()
        
        # Save any remaining partial session
        if self.current_session_data:
            print("💾 Saving final partial session...")
            self._finalize_session()
        
        # Export to CSV
        self.save_to_csv()
    
    def save_to_csv(self):
        """Export all recorded sessions to CSV file."""
        if not self.recorded_sessions:
            print("\n⚠️  No data to save.")
            return
        
        # Generate filename: Night-MM-dd.csv
        filename = f"Night-{self.start_date.strftime('%m-%d')}.csv"
        
        try:
            with open(filename, 'w', newline='', encoding='utf-8') as csvfile:
                writer = csv.writer(csvfile)
                
                # Write header
                writer.writerow(['TimeStamp', 'Data'])
                
                # Write each session
                for session in self.recorded_sessions:
                    timestamp = session['timestamp'].strftime('%d/%m - %H:%M')
                    # Format data as comma-separated string
                    data_str = ','.join(map(str, session['data']))
                    writer.writerow([timestamp, data_str])
            
            print(f"\n💾 Data saved successfully!")
            print(f"   File: {filename}")
            print(f"   Sessions: {len(self.recorded_sessions)}")
            print(f"   Total samples: {sum(s['sample_count'] for s in self.recorded_sessions)}")
            
        except Exception as e:
            print(f"\n❌ Error saving CSV: {e}")


# ===========================
# Main Entry Point
# ===========================
async def main():
    """Initialize and run the data logger."""
    logger = NeurowakeDataLogger()
    
    try:
        await logger.run()
    except Exception as e:
        print(f"\n❌ Fatal error: {e}")
    finally:
        # Ensure CSV is saved even on unexpected exit
        if logger.recorded_sessions and not logger.is_running:
            logger.save_to_csv()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n\n👋 Exiting...")
    except Exception as e:
        print(f"\n❌ Error: {e}")
        sys.exit(1)
