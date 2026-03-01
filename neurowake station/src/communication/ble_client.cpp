/*
 * Neurowake Station - BLE Client
 *
 * Manages the BLE central link to the Neurowake Beacon.
 *
 * Architecture:
 *   connectToBeacon()       — one sequential blocking function: scan, connect,
 *                             wait for nRF52840 param negotiation, GATT discovery,
 *                             notification subscription.  Call from loop() only.
 *   beaconNotifyCallback()  — accumulates uint16_t samples into ecgDataBuffer;
 *                             sets epochReady when 1500 samples have arrived.
 *   BeaconCallbacks         — onDisconnect only; clears isBeaconConnected so the
 *                             main loop retries connectToBeacon() automatically.
 *
 * Required ESP32 / nRF52840 workarounds (do not remove):
 *   1. esp_ble_gap_clear_whitelist()      — prevents the nRF52840 SoftDevice from
 *      sending a Service Changed INDICATION to a "known" peer.  Bluedroid contains
 *      a long-standing bug where it tries to acknowledge that indication with a
 *      WRITE_NO_RSP (type 02) instead of ATT_HANDLE_VALUE_CONFIRMATION (opcode
 *      0x1E).  The write is rejected ("GATT_Write Illegal param: type 02"), the
 *      Beacon never receives a confirmation, and the link is dropped.  Clearing
 *      the whitelist makes the Station appear as an unknown peer, so SoftDevice
 *      never sends the indication.
 *
 *   2. esp_ble_gattc_cache_refresh()     — flushes Bluedroid's cached attribute
 *      handle table before getService().  Prevents stale handles from a prior
 *      connection from producing wrong-handle ATT requests on reconnection.
 *
 *   3. Manual CCCD write via esp-idf API — arduino-esp32's automatic CCCD write
 *      (registerForNotify with true) uses descriptor handles from
 *      retrieveDescriptors(), which often fails on Bluefruit peripherals.  We
 *      pass false to skip the auto-write and write the CCCD manually, using the
 *      documented Bluefruit convention that the CCCD handle is always
 *      (characteristic value handle + 1).
 */

#include "communication/ble_client.h"
#include "core/config.h"
#include <BLEDevice.h>
#include <BLEClient.h>
#include <BLEScan.h>
#include <BLERemoteCharacteristic.h>
#include <esp_gap_ble_api.h>
#include <esp_gattc_api.h>

// ── UUIDs — must match Beacon firmware ────────────────────────────────────────
#define BEACON_NAME         "Neurowake Beacon"
#define BEACON_SERVICE_UUID "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define BEACON_DATA_UUID    "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define BEACON_CMD_UUID     "d8f3c8a1-1fb5-459e-8fcc-c5c9c331914b"

// ── Public globals ─────────────────────────────────────────────────────────────
uint16_t          ecgDataBuffer[ECG_BUFFER_SIZE] = {};
volatile uint16_t ecgBufferIndex = 0;
volatile bool     epochReady     = false;

// ── Private handles ────────────────────────────────────────────────────────────
static BLEClient*               s_client   = nullptr;
static BLERemoteCharacteristic* s_dataChar = nullptr;
static BLERemoteCharacteristic* s_cmdChar  = nullptr;
static BLEAddress*              s_address  = nullptr;
static esp_ble_addr_type_t      s_addrType = BLE_ADDR_TYPE_PUBLIC;

// ── Notification callback ──────────────────────────────────────────────────────
// Runs on BTC_TASK — keep it minimal: no Serial output for the hot path,
// no allocations, no blocking calls.
static void beaconNotifyCallback(BLERemoteCharacteristic* /*pChar*/,
                                  uint8_t* pData, size_t length, bool /*isNotify*/) {
  if (!pData || length == 0 || epochReady) return;

  uint16_t count = length / sizeof(uint16_t);

  if (ecgBufferIndex == 0) {
    Serial.printf("[DATA] Epoch started (%d bytes/packet)\n", (int)length);
  }

  for (uint16_t i = 0; i < count && ecgBufferIndex < ECG_BUFFER_SIZE; i++) {
    ecgDataBuffer[ecgBufferIndex++] = reinterpret_cast<uint16_t*>(pData)[i];
  }

  if (ecgBufferIndex >= ECG_BUFFER_SIZE) {
    Serial.printf("[DATA] Epoch complete — %d samples received\n", (int)ecgBufferIndex);
    epochReady = true;
  }
}

// ── Disconnect callback ────────────────────────────────────────────────────────
class BeaconCallbacks : public BLEClientCallbacks {
  void onConnect(BLEClient*) override {}

  void onDisconnect(BLEClient*) override {
    Serial.println("[BLE] Beacon disconnected");
    isBeaconConnected = false;
    epochReady        = false;
    ecgBufferIndex    = 0;
  }
};

// ── Scan for the beacon ────────────────────────────────────────────────────────
static bool scanForBeacon() {
  Serial.println("[SCAN] Scanning for Neurowake Beacon (10 s)...");

  BLEScan* scan = BLEDevice::getScan();
  scan->setActiveScan(true);
  scan->setInterval(100);
  scan->setWindow(99);

  BLEScanResults results = scan->start(10, false);
  Serial.printf("[SCAN] %d device(s) found\n", results.getCount());

  for (int i = 0; i < results.getCount(); i++) {
    BLEAdvertisedDevice d = results.getDevice(i);
    if (String(d.getName().c_str()) == BEACON_NAME) {
      Serial.printf("[SCAN] Beacon found: %s (RSSI %d)\n",
                    d.getAddress().toString().c_str(), d.getRSSI());
      if (s_address) delete s_address;
      s_address  = new BLEAddress(d.getAddress());
      s_addrType = d.getAddressType();
      scan->clearResults();
      return true;
    }
  }

  scan->clearResults();
  Serial.println("[SCAN] Beacon not found");
  return false;
}

// ── Main connection function ───────────────────────────────────────────────────
bool connectToBeacon() {
  Serial.println("\n[BLE] --- Starting beacon connection sequence ---");

  // Workaround 1: clear peer whitelist to prevent Service Changed indication.
  esp_ble_gap_clear_whitelist();

  // Step 1: Locate the beacon by name.
  if (!scanForBeacon()) return false;

  // Step 2: Create a fresh BLE client.
  // Always destroy and recreate — reusing a disconnected client leaves stale
  // Bluedroid GATTC state (handle table, conn_id, gattc_if) that corrupts the
  // new GATT session.
  if (s_client) {
    delete s_client;
    s_client = nullptr;
    delay(200);
  }
  s_client = BLEDevice::createClient();
  s_client->setClientCallbacks(new BeaconCallbacks());

  // Step 3: Establish the BLE link.  connect() blocks until the ACL link is
  // up (or fails); onConnect() fires synchronously inside this call.
  Serial.println("[BLE] Connecting...");
  if (!s_client->connect(*s_address, s_addrType)) {
    Serial.println("[BLE] Connection failed");
    return false;
  }
  Serial.println("[BLE] Link established");

  // Step 4: Wait for the Beacon's connect_callback to complete.
  // The nRF52840 connect_callback blocks for ~2 s:
  //   requestPHY()                   + 1000 ms delay
  //   requestDataLengthUpdate()      (no delay)
  //   requestMtuExchange(247)        (no delay)
  //   requestConnectionParameter(6) + 1000 ms delay
  // We poll every 50 ms so onDisconnect() can fire immediately if the link
  // drops, instead of blocking for the full 5 s budget after failure.
  Serial.println("[BLE] Waiting 5 s for connection parameters to settle...");
  for (int i = 0; i < 100; i++) {
    if (!s_client->isConnected()) {
      Serial.println("[BLE] Link dropped during settle — aborting");
      return false;
    }
    delay(50);
    yield();
  }

  Serial.printf("[BLE] MTU: %d bytes (payload: %d)\n",
                BLEDevice::getMTU(), BLEDevice::getMTU() - 3);

  // Step 5: Flush the Bluedroid GATT attribute cache.
  // Workaround 2: forces a live ATT_READ_BY_GRP_TYPE discovery instead of
  // using (potentially wrong) handles cached from a previous connection.
  Serial.println("[BLE] Flushing GATT attribute cache...");
  esp_ble_gattc_cache_refresh(reinterpret_cast<uint8_t*>(s_address->getNative()));
  delay(500);

  if (!s_client->isConnected()) {
    Serial.println("[BLE] Link dropped after cache flush — aborting");
    return false;
  }

  // Step 6: Discover service and characteristics.
  Serial.println("[BLE] Discovering service...");
  BLERemoteService* svc = s_client->getService(BLEUUID(BEACON_SERVICE_UUID));
  if (!svc) {
    Serial.println("[BLE] Service not found");
    s_client->disconnect();
    return false;
  }

  Serial.println("[BLE] Getting characteristics...");
  s_dataChar = svc->getCharacteristic(BLEUUID(BEACON_DATA_UUID));
  delay(200);
  s_cmdChar  = svc->getCharacteristic(BLEUUID(BEACON_CMD_UUID));
  delay(200);

  if (!s_dataChar || !s_cmdChar) {
    Serial.println("[BLE] Characteristics not found");
    s_client->disconnect();
    return false;
  }

  // Step 7: Subscribe to data notifications.
  // Workaround 3: pass false to skip arduino-esp32's broken auto CCCD write,
  // then enable notifications manually via the esp-idf GATT API.
  // On Bluefruit peripherals the CCCD handle is always (value handle + 1).
  s_dataChar->registerForNotify(beaconNotifyCallback, false);
  delay(200);

  uint8_t cccdEnable[2] = {0x01, 0x00};
  esp_err_t err = esp_ble_gattc_write_char_descr(
      s_client->getGattcIf(),
      s_client->getConnId(),
      s_dataChar->getHandle() + 1,
      sizeof(cccdEnable),
      cccdEnable,
      ESP_GATT_WRITE_TYPE_RSP,
      ESP_GATT_AUTH_REQ_NONE);

  if (err != ESP_OK) {
    // Not fatal: notifications may still route through Bluedroid's internal
    // map even without a live CCCD write.
    Serial.printf("[WARN] CCCD write returned 0x%02x — notifications may still work\n", err);
  } else {
    Serial.println("[BLE] Notifications enabled via CCCD write");
  }
  delay(200);

  // Ready to receive epoch data.
  ecgBufferIndex    = 0;
  epochReady        = false;
  isBeaconConnected = true;

  Serial.println("[OK] Beacon connected — waiting for first epoch");
  return true;
}

// ── Beacon power management ────────────────────────────────────────────────────
void sendBeaconSleepCommand(uint32_t sleepSeconds) {
  if (!isBeaconConnected || !s_cmdChar) return;
  s_cmdChar->writeValue(reinterpret_cast<uint8_t*>(&sleepSeconds), sizeof(uint32_t));
}
