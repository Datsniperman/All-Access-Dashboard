// All Access Dashboard — ESP32 Lightweight Telemetry Endpoint (Phase 5)
// Connects over Wi-Fi WebSocket to ws://<CORE_SERVER_IP>:4740/ws/esp32
// Receives slim Esp32TelemetryFrame JSON (< 220 bytes/sec) for OLED/LED tally & drift bars.

#include <WiFi.h>
#include <WebSocketsClient.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "PRODUCTION_LAN";
const char* WIFI_PASS = "REPLACE_ME";
const char* CORE_HOST = "192.168.1.50";
const uint16_t CORE_PORT = 4740;

WebSocketsClient ws;

void onWsEvent(WStype_t type, uint8_t* payload, size_t length) {
  if (type == WStype_TEXT) {
    StaticJsonDocument<384> doc;
    if (deserializeJson(doc, payload, length) == DeserializationError::Ok) {
      int remainingSec = doc["remainingSec"] | 0;
      int driftSec = doc["driftSec"] | 0;
      const char* alert = doc["alert"] | "normal";
      const char* title = doc["activeTitle"] | "Idle";
      const char* tally = doc["tally"] | "idle";
      Serial.printf("[ESP32] %s | rem=%ds | drift=%ds | alert=%s | tally=%s\n",
                    title, remainingSec, driftSec, alert, tally);
      // Drive NeoPixel tally LED or SSD1306 OLED here
    }
  }
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(250);
  ws.begin(CORE_HOST, CORE_PORT, "/ws/esp32");
  ws.onEvent(onWsEvent);
  ws.setReconnectInterval(2000);
}

void loop() {
  ws.loop();
}
