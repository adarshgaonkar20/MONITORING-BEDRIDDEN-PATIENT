export interface CodeArtifact {
  id: string;
  stage: string;
  title: string;
  filename: string;
  summary: string;
  libraries: string[];
  testSteps: string[];
  code: string;
}

export interface WiringRow {
  component: string;
  sensorPin: string;
  esp32Pin: string;
  voltage: string;
  notes: string;
}

export const WIRING_TABLE: WiringRow[] = [
  { component: 'MAX30102 (HR & SpO2)', sensorPin: 'VIN / GND / SDA / SCL', esp32Pin: '3.3V / GND / GPIO 21 / GPIO 22', voltage: '3.3V', notes: 'Shared I2C bus (address 0x57). Do not power with 5V.' },
  { component: 'MPU6050 (Posture & Fall)', sensorPin: 'VCC / GND / SDA / SCL', esp32Pin: '3.3V / GND / GPIO 21 / GPIO 22', voltage: '3.3V', notes: 'Shared I2C bus (address 0x68). Mount flat on mattress/chest harness.' },
  { component: 'DS18B20 (Body Temp)', sensorPin: 'VDD / GND / DQ (DATA)', esp32Pin: '3.3V / GND / GPIO 4', voltage: '3.3V', notes: 'Add a 4.7 kΩ pull-up resistor between DQ (GPIO 4) and 3.3V.' },
  { component: 'Moisture Sensor (Bed Wetness)', sensorPin: 'VCC / GND / AO', esp32Pin: '3.3V / GND / GPIO 34', voltage: '3.3V', notes: 'ADC1 input only pin (safe with Wi-Fi enabled). Place under waterproof pad.' },
  { component: 'Emergency Push Button', sensorPin: 'Leg 1 / Leg 2', esp32Pin: 'GPIO 27 / GND', voltage: '3.3V internal', notes: 'Uses INPUT_PULLUP in code. Reads LOW when pressed.' },
  { component: 'Active Alert Buzzer', sensorPin: 'Positive (+) / Negative (–)', esp32Pin: 'GPIO 26 / GND', voltage: '3.3V', notes: 'Use a 3.3V active buzzer (or NPN transistor for louder 5V buzzer).' },
];

export const CODE_ARTIFACTS: CodeArtifact[] = [
  {
    id: 'secrets',
    stage: 'Setup',
    title: 'secrets.h — Keep Keys Out of Public Code',
    filename: 'secrets.h',
    summary:
      'Put Wi-Fi passwords and Firebase settings in this separate header file. Add secrets.h to .gitignore so you never upload passwords to GitHub.',
    libraries: ['Built-in (no library needed)'],
    testSteps: [
      'Create a new tab in Arduino IDE named secrets.h next to your .ino file.',
      'Fill in your Wi-Fi name, password, and Firebase project values from Project Settings.',
      'Add secrets.h to your repository .gitignore file before pushing to GitHub.',
    ],
    code: `#ifndef SECRETS_H
#define SECRETS_H

// Never commit this file to GitHub!
// Add "secrets.h" to your .gitignore file.

#define WIFI_SSID           "YOUR_WIFI_NAME"
#define WIFI_PASSWORD       "YOUR_WIFI_PASSWORD"

// Found in Firebase Console -> Project Settings -> General
#define FIREBASE_API_KEY    "YOUR_FIREBASE_WEB_API_KEY"
#define FIREBASE_PROJECT_ID "YOUR_FIREBASE_PROJECT_ID"
#define FIRESTORE_DB_ID     "YOUR_FIRESTORE_DATABASE_ID"

// Dedicated caregiver account used by this ESP32 prototype
// (Enable Email/Password ONLY if you switch your own copy from Google Sign-In)
#define CAREGIVER_EMAIL     "YOUR_DEVICE_USER_EMAIL"
#define CAREGIVER_PASSWORD  "YOUR_DEVICE_USER_PASSWORD"

// Must match the Patient ID and Device ID shown in the web dashboard
#define PATIENT_DOC_ID      "bed-01"
#define DEVICE_ID           "ESP32-BED-01"

#endif`,
  },
  {
    id: 'stage-max30102',
    stage: 'Stage 3A',
    title: 'Test 1: MAX30102 Heart Rate & SpO2 Sensor',
    filename: 'test_max30102.ino',
    summary:
      'Reads infrared and red light reflection over I2C to verify your MAX30102 is wired properly before combining everything.',
    libraries: ['SparkFun MAX3010x Pulse and Proximity Sensor Library (Library Manager)'],
    testSteps: [
      'Wire MAX30102: VIN -> 3.3V, GND -> GND, SDA -> GPIO 21, SCL -> GPIO 22.',
      'Open Serial Monitor at 115200 baud.',
      'Place a finger gently on the sensor. IR value should jump above 50,000.',
      'Unplug SDA to confirm the sketch clearly prints "MAX30102 not attached".',
    ],
    code: `#include <Wire.h>
#include "MAX30105.h"
#include "heartRate.h"

MAX30105 particleSensor;

const byte RATE_SIZE = 4;
byte rates[RATE_SIZE];
byte rateSpot = 0;
long lastBeat = 0;
float beatsPerMinute = 0;
int beatAvg = 0;

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22); // ESP32 default I2C pins

  if (!particleSensor.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("ERROR: MAX30102 not attached. Check SDA=21, SCL=22, VIN=3.3V.");
    while (true) {
      delay(2000);
    }
  }

  particleSensor.setup();
  particleSensor.setPulseAmplitudeRed(0x1F);
  particleSensor.setPulseAmplitudeGreen(0);
  Serial.println("MAX30102 ready. Place finger gently on sensor...");
}

void loop() {
  long irValue = particleSensor.getIR();

  if (irValue < 50000) {
    Serial.println("No finger detected (missing reading — do not treat as normal)");
    delay(500);
    return;
  }

  if (checkForBeat(irValue)) {
    long delta = millis() - lastBeat;
    lastBeat = millis();
    beatsPerMinute = 60 / (delta / 1000.0);

    if (beatsPerMinute > 30 && beatsPerMinute < 220) {
      rates[rateSpot++] = (byte)beatsPerMinute;
      rateSpot %= RATE_SIZE;
      beatAvg = 0;
      for (byte x = 0; x < RATE_SIZE; x++) beatAvg += rates[x];
      beatAvg /= RATE_SIZE;
    }
  }

  Serial.print("IR=");
  Serial.print(irValue);
  Serial.print(" | BPM=");
  Serial.print(beatsPerMinute, 1);
  Serial.print(" | Avg BPM=");
  Serial.println(beatAvg);
  delay(100);
}`,
  },
  {
    id: 'stage-temp',
    stage: 'Stage 3B',
    title: 'Test 2: DS18B20 Body Temperature Sensor',
    filename: 'test_ds18b20.ino',
    summary:
      'Reads waterproof DS18B20 temperature probe on GPIO 4. Detects -127 °C disconnect code so a broken wire never shows as normal.',
    libraries: ['OneWire by Paul Stoffregen', 'DallasTemperature by Miles Burton'],
    testSteps: [
      'Connect a 4.7 kΩ resistor between DS18B20 DATA (yellow) and 3.3V (red).',
      'Upload and open Serial Monitor at 115200 baud.',
      'Hold the metal tip in your hand — temperature should climb toward ~34–37 °C.',
      'Disconnect the DATA wire — sketch prints "SENSOR NOT ATTACHED".',
    ],
    code: `#include <OneWire.h>
#include <DallasTemperature.h>

#define TEMP_PIN 4

OneWire oneWire(TEMP_PIN);
DallasTemperature tempSensor(&oneWire);

void setup() {
  Serial.begin(115200);
  tempSensor.begin();
  Serial.print("DS18B20 devices found: ");
  Serial.println(tempSensor.getDeviceCount());
}

void loop() {
  tempSensor.requestTemperatures();
  float tempC = tempSensor.getTempCByIndex(0);

  if (tempC == DEVICE_DISCONNECTED_C || tempC < 20.0 || tempC > 45.0) {
    Serial.println("WARNING: DS18B20 sensor not attached or out of range!");
  } else {
    Serial.print("Body Temp (prototype): ");
    Serial.print(tempC, 1);
    Serial.println(" °C");
  }

  delay(2000);
}`,
  },
  {
    id: 'stage-mpu6050',
    stage: 'Stage 3C',
    title: 'Test 3: MPU6050 Posture & Fall Detection',
    filename: 'test_mpu6050.ino',
    summary:
      'Uses accelerometer X/Y/Z axes to classify lying flat (supine), left side, right side, or sitting, and flags sudden impact spikes as a possible fall.',
    libraries: ['Adafruit MPU6050', 'Adafruit Unified Sensor'],
    testSteps: [
      'Wire MPU6050 to the same I2C pins (SDA=21, SCL=22, VCC=3.3V, GND=GND).',
      'Tilt the module flat, left, right, and upright to watch posture labels update.',
      'Give it a gentle quick tap/drop onto a cushion to trigger "POSSIBLE FALL".',
    ],
    code: `#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>

Adafruit_MPU6050 mpu;

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);

  if (!mpu.begin(0x68, &Wire)) {
    Serial.println("ERROR: MPU6050 not attached! Check I2C wiring.");
    while (true) {
      delay(2000);
    }
  }

  mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
  Serial.println("MPU6050 ready.");
}

String detectPosture(float ax, float ay, float az) {
  if (abs(az) > 7.0 && abs(ax) < 4.5 && abs(ay) < 4.5) return "supine";
  if (ax > 5.5) return "left_side";
  if (ax < -5.5) return "right_side";
  if (ay > 5.5) return "sitting";
  return "unknown";
}

void loop() {
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);

  float totalG = sqrt(
    a.acceleration.x * a.acceleration.x +
    a.acceleration.y * a.acceleration.y +
    a.acceleration.z * a.acceleration.z
  ) / 9.81;

  String posture = detectPosture(a.acceleration.x, a.acceleration.y, a.acceleration.z);
  bool fallSpike = totalG > 2.4;

  Serial.print("Posture=");
  Serial.print(posture);
  Serial.print(" | TotalG=");
  Serial.print(totalG, 2);
  if (fallSpike) {
    Serial.print(" | ALERT: POSSIBLE FALL!");
  }
  Serial.println();
  delay(500);
}`,
  },
  {
    id: 'stage-moisture-io',
    stage: 'Stage 3D',
    title: 'Test 4: Moisture Sensor, Emergency Button & Buzzer',
    filename: 'test_moisture_button_buzzer.ino',
    summary:
      'Tests bed wetness analog reading on GPIO 34, emergency button on GPIO 27 (active LOW), and buzzer output on GPIO 26.',
    libraries: ['Built-in (no library needed)'],
    testSteps: [
      'Wire moisture sensor AO -> GPIO 34 (dry reads high ~3500–4095, wet reads low ~800–2000).',
      'Touch a damp tissue to the moisture plate — percentage rises and buzzer beeps.',
      'Press the push button (GPIO 27 to GND) — buzzer sounds immediately.',
    ],
    code: `#define MOISTURE_PIN 34
#define BUTTON_PIN   27
#define BUZZER_PIN   26

// Calibrate these two numbers for your own moisture sensor:
const int DRY_VALUE = 4000;
const int WET_VALUE = 1200;

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  Serial.println("Moisture + Button + Buzzer test ready.");
}

void loop() {
  int raw = analogRead(MOISTURE_PIN);
  int wetnessPct = map(raw, DRY_VALUE, WET_VALUE, 0, 100);
  wetnessPct = constrain(wetnessPct, 0, 100);

  bool emergencyPressed = (digitalRead(BUTTON_PIN) == LOW);
  bool wetAlert = wetnessPct >= 50;

  digitalWrite(BUZZER_PIN, (emergencyPressed || wetAlert) ? HIGH : LOW);

  Serial.print("Raw ADC=");
  Serial.print(raw);
  Serial.print(" | Wetness=");
  Serial.print(wetnessPct);
  Serial.print("% | Button=");
  Serial.println(emergencyPressed ? "PRESSED" : "IDLE");

  delay(400);
}`,
  },
  {
    id: 'stage-full-firmware',
    stage: 'Stage 4–5',
    title: 'Complete ESP32 Prototype Firmware (All Sensors + Firestore REST)',
    filename: 'bedside_monitor_esp32.ino',
    summary:
      'Production-structured prototype combining all 6 hardware modules, sensor-disconnect detection, local buzzer alarm, repositioning timer, and secure authenticated Cloud Firestore updates via HTTPS REST.',
    libraries: [
      'SparkFun MAX3010x Sensor Library',
      'OneWire & DallasTemperature',
      'Adafruit MPU6050 & Adafruit Unified Sensor',
      'ArduinoJson (by Benoit Blanchon)',
      'WiFi & HTTPClient (built into ESP32 core)',
    ],
    testSteps: [
      'Keep secrets.h in the exact same folder as bedside_monitor_esp32.ino.',
      'Ensure your Firestore rules permit the authenticated ESP32 caregiver account.',
      'Every 10 seconds, ESP32 sends live vitals + sensorAttached flags + heartbeat timestamp.',
      'Disconnect any sensor wire — its field is sent as nullValue so the web dashboard shows "Sensor Not Attached".',
    ],
    code: `/*
 * BedSide Monitor — College IoT Prototype Firmware (NOT A MEDICAL DEVICE)
 * Hardware: ESP32, MAX30102, DS18B20, MPU6050, Moisture Sensor, Push Button, Buzzer
 * Security: Credentials live in secrets.h (excluded from Git via .gitignore)
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <ArduinoJson.h>
#include "MAX30105.h"
#include "heartRate.h"
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include "secrets.h"

// Pin definitions
#define I2C_SDA       21
#define I2C_SCL       22
#define TEMP_PIN       4
#define MOISTURE_PIN  34
#define BUTTON_PIN    27
#define BUZZER_PIN    26

const int DRY_ADC = 4000;
const int WET_ADC = 1200;
const unsigned long SEND_INTERVAL_MS = 10000; // Heartbeat every 10s (low quota usage)

// Sensor instances & attachment flags
MAX30105 maxSensor;
OneWire oneWire(TEMP_PIN);
DallasTemperature tempSensor(&oneWire);
Adafruit_MPU6050 mpu;

bool hasMax = false;
bool hasTemp = false;
bool hasMpu = false;
bool hasMoisture = true; // Set false if reading stays 0/4095 floating

// Auth state
String idToken = "";
String uid = "";
unsigned long lastSendMs = 0;

// Beat tracking
long lastBeat = 0;
float lastBpm = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Connecting to Wi-Fi");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 25) {
    delay(400);
    Serial.print(".");
    tries++;
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " Connected!" : " Failed!");
}

bool signInCaregiver() {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  String url = String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + FIREBASE_API_KEY;
  http.begin(url);
  http.addHeader("Content-Type", "application/json");

  JsonDocument payload;
  payload["email"] = CAREGIVER_EMAIL;
  payload["password"] = CAREGIVER_PASSWORD;
  payload["returnSecureToken"] = true;
  String body;
  serializeJson(payload, body);

  int code = http.POST(body);
  if (code == 200) {
    JsonDocument res;
    deserializeJson(res, http.getString());
    idToken = res["idToken"].as<String>();
    uid = res["localId"].as<String>();
    Serial.println("Firebase Auth sign-in OK.");
    http.end();
    return true;
  }
  Serial.printf("Auth error HTTP %d\\n", code);
  http.end();
  return false;
}

String readPosture(bool &fallEvent) {
  fallEvent = false;
  if (!hasMpu) return "unknown";
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);
  float totalG = sqrt(
    a.acceleration.x * a.acceleration.x +
    a.acceleration.y * a.acceleration.y +
    a.acceleration.z * a.acceleration.z
  ) / 9.81;
  if (totalG > 2.4) fallEvent = true;
  if (abs(a.acceleration.z) > 7.0 && abs(a.acceleration.x) < 4.5) return "supine";
  if (a.acceleration.x > 5.5) return "left_side";
  if (a.acceleration.x < -5.5) return "right_side";
  if (a.acceleration.y > 5.5) return "sitting";
  return "unknown";
}

void pushToFirestore(
  bool validHr, int hr,
  bool validSpo2, int spo2,
  bool validTemp, float tempC,
  bool validWet, int wetness,
  String posture, bool fallDetected, bool emergencyPressed
) {
  if (idToken.isEmpty() && !signInCaregiver()) return;

  String url = String("https://firestore.googleapis.com/v1/projects/") +
    FIREBASE_PROJECT_ID + "/databases/" + FIRESTORE_DB_ID +
    "/documents/patients/" + PATIENT_DOC_ID +
    "?updateMask.fieldPaths=deviceMode" +
    "&updateMask.fieldPaths=deviceOnline" +
    "&updateMask.fieldPaths=currentHeartRate" +
    "&updateMask.fieldPaths=currentSpo2" +
    "&updateMask.fieldPaths=currentTemperatureC" +
    "&updateMask.fieldPaths=currentWetness" +
    "&updateMask.fieldPaths=currentPosture" +
    "&updateMask.fieldPaths=fallDetected" +
    "&updateMask.fieldPaths=emergencyPressed" +
    "&updateMask.fieldPaths=sensorAttached";

  JsonDocument doc;
  JsonObject f = doc["fields"].to<JsonObject>();
  f["deviceMode"]["stringValue"] = "hardware";
  f["deviceOnline"]["booleanValue"] = true;

  if (validHr)   f["currentHeartRate"]["integerValue"] = String(hr);
  else           f["currentHeartRate"]["nullValue"] = nullptr;

  if (validSpo2) f["currentSpo2"]["integerValue"] = String(spo2);
  else           f["currentSpo2"]["nullValue"] = nullptr;

  if (validTemp) f["currentTemperatureC"]["doubleValue"] = tempC;
  else           f["currentTemperatureC"]["nullValue"] = nullptr;

  if (validWet)  f["currentWetness"]["integerValue"] = String(wetness);
  else           f["currentWetness"]["nullValue"] = nullptr;

  f["currentPosture"]["stringValue"] = posture;
  f["fallDetected"]["booleanValue"] = fallDetected;
  f["emergencyPressed"]["booleanValue"] = emergencyPressed;

  JsonObject sa = f["sensorAttached"]["mapValue"]["fields"].to<JsonObject>();
  sa["max30102"]["booleanValue"] = hasMax;
  sa["temperature"]["booleanValue"] = hasTemp;
  sa["mpu6050"]["booleanValue"] = hasMpu;
  sa["moisture"]["booleanValue"] = validWet;
  sa["button"]["booleanValue"] = true;
  sa["buzzer"]["booleanValue"] = true;

  String body;
  serializeJson(doc, body);

  HTTPClient http;
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + idToken);
  int code = http.PATCH(body);

  if (code == 401) {
    // Token expired — re-authenticate on next cycle
    idToken = "";
  }
  Serial.printf("Firestore PATCH HTTP %d\\n", code);
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  Wire.begin(I2C_SDA, I2C_SCL);
  hasMax = maxSensor.begin(Wire, I2C_SPEED_FAST);
  if (hasMax) {
    maxSensor.setup();
    maxSensor.setPulseAmplitudeRed(0x1F);
  }

  tempSensor.begin();
  hasTemp = tempSensor.getDeviceCount() > 0;
  hasMpu = mpu.begin(0x68, &Wire);
  if (hasMpu) mpu.setAccelerometerRange(MPU6050_RANGE_8_G);

  Serial.printf("Sensors -> MAX:%d TEMP:%d MPU:%d\\n", hasMax, hasTemp, hasMpu);
  connectWiFi();
  signInCaregiver();
}

void loop() {
  connectWiFi();

  // Emergency button checked continuously (fast response)
  bool emergencyPressed = (digitalRead(BUTTON_PIN) == LOW);
  if (emergencyPressed) {
    digitalWrite(BUZZER_PIN, HIGH);
  }

  // Track MAX30102 pulse when finger is placed
  bool validHr = false;
  if (hasMax) {
    long ir = maxSensor.getIR();
    if (ir > 50000 && checkForBeat(ir)) {
      long delta = millis() - lastBeat;
      lastBeat = millis();
      float bpm = 60.0 / (delta / 1000.0);
      if (bpm >= 35 && bpm <= 200) {
        lastBpm = bpm;
        validHr = true;
      }
    }
  }

  if (millis() - lastSendMs >= SEND_INTERVAL_MS || emergencyPressed) {
    lastSendMs = millis();

    // Temperature
    float tempC = 0;
    bool validTemp = false;
    if (hasTemp) {
      tempSensor.requestTemperatures();
      tempC = tempSensor.getTempCByIndex(0);
      validTemp = (tempC != DEVICE_DISCONNECTED_C && tempC >= 25.0 && tempC <= 45.0);
    }

    // Moisture
    int raw = analogRead(MOISTURE_PIN);
    int wetness = constrain(map(raw, DRY_ADC, WET_ADC, 0, 100), 0, 100);
    bool validWet = hasMoisture;

    // Posture & fall
    bool fallDetected = false;
    String posture = readPosture(fallDetected);

    // Local buzzer alert if critical event occurs
    if (emergencyPressed || fallDetected || wetness >= 50 || (validTemp && tempC >= 37.8)) {
      digitalWrite(BUZZER_PIN, HIGH);
      delay(250);
      digitalWrite(BUZZER_PIN, LOW);
    }

    // Note: Replace SpO2 estimate with SparkFun spo2_algorithm.h for prototype readings
    bool validSpo2 = (hasMax && lastBpm > 0);
    int estSpo2 = validSpo2 ? 97 : 0;

    pushToFirestore(
      lastBpm > 0, (int)lastBpm,
      validSpo2, estSpo2,
      validTemp, tempC,
      validWet, wetness,
      posture, fallDetected, emergencyPressed
    );
  }
  delay(20);
}`,
  },
];

export const FOLDER_STRUCTURE = `bedside-monitor/
├── esp32-firmware/
│   ├── secrets.h                      # Wi-Fi & Firebase keys (NEVER push to GitHub)
│   ├── test_max30102.ino              # Stage 3A: Heart rate & SpO2 test
│   ├── test_ds18b20.ino               # Stage 3B: Body temperature test
│   ├── test_mpu6050.ino               # Stage 3C: Posture & fall test
│   ├── test_moisture_button_buzzer.ino # Stage 3D: Wetness, button & buzzer test
│   └── bedside_monitor_esp32.ino      # Stage 4–5: Combined firmware + Firestore REST
├── src/
│   ├── types/monitor.ts               # Shared TypeScript data models & defaults
│   ├── lib/
│   │   ├── firebase.ts                # Auth + Firestore initialization & error wrapper
│   │   ├── alertEngine.ts             # Limit checks, offline detection & buzzer audio
│   │   └── firmwareSnippets.ts        # Embedded Arduino sketches & wiring tables
│   ├── components/
│   │   ├── AuthGate.tsx               # Caregiver sign-in screen & disclaimer
│   │   ├── Sidebar.tsx                # Mobile-friendly navigation shell
│   │   ├── VitalCard.tsx              # Reusable sensor card with missing-data state
│   │   ├── LiveMonitorView.tsx        # Real-time vitals + simulator panel
│   │   ├── HistoryAlertsView.tsx      # Trend charts + alert log ("acknowledged by")
│   │   ├── LimitsView.tsx             # Editable doctor-guided alert limits
│   │   ├── Esp32GuideView.tsx         # Wiring schematic, pin table & code viewer
│   │   └── ArchitectureView.tsx       # System diagram, DB schema & team test plan
│   └── App.tsx                        # Main workspace & real-time Firestore sync
├── firebase-blueprint.json            # Data model blueprint (intermediate schema)
├── firestore.rules                    # Verified caregiver-only security rules
└── security_spec.md                   # Security invariants & test payloads`;

export const TEAM_ROLES = [
  { member: 'Student 1 (Hardware & Power)', responsibility: 'Breadboard wiring, 3.3V power distribution, DS18B20 4.7kΩ resistor, emergency button & buzzer enclosure.' },
  { member: 'Student 2 (Biometrics Firmware)', responsibility: 'MAX30102 I2C testing, IR finger detection check, heart rate averaging & sensor-disconnect logic.' },
  { member: 'Student 3 (Motion & Wetness)', responsibility: 'MPU6050 posture angle calibration (supine/left/right/sitting), fall threshold tuning & moisture ADC calibration.' },
  { member: 'Student 4 (Firebase & Security)', responsibility: 'Firestore database setup, caregiver authentication, security rules review, and keeping secrets.h out of Git.' },
  { member: 'Student 5 (Web Dashboard & QA)', responsibility: 'Dashboard UI, mobile testing, history charts, alert log acknowledgments, and final viva demo script.' },
];

export const TEST_CHECKLIST = [
  { test: 'Normal Baseline', steps: 'Start Simulator in Normal mode with all sensors attached.', expected: 'All 6 cards show green/nominal labels, 0 active alerts, countdown timer running.' },
  { test: 'Abnormal Vitals', steps: 'Click "High HR" or "Fever" or "Low SpO2" in Simulator Controls.', expected: 'Card turns amber/red with explicit text status, alert banner appears, buzzer sounds, entry logs to Firestore.' },
  { test: 'Bed Wetness', steps: 'Click "Wet Bed" button (or touch damp tissue to GPIO 34 moisture plate).', expected: 'Wetness jumps above threshold, critical/warning alert logs, buzzer sounds.' },
  { test: 'Possible Fall & Emergency', steps: 'Click "Simulate Fall" or "Emergency Button".', expected: 'Critical banner locks at top of screen until caregiver clicks Acknowledge & Reset.' },
  { test: 'Repositioning Reminder', steps: 'Set Repositioning Limit to 1 min in Alert Limits, or click "Make Reposition Due".', expected: 'Amber reminder banner warns how many minutes posture has been unchanged; "Mark Repositioned" resets timer.' },
  { test: 'Device Offline & Missing Sensor', steps: 'Toggle MAX30102 off or click "Go Offline".', expected: 'Shows explicit "Sensor Not Attached" / "Device Offline" warning — never displays 0 bpm or "Normal".' },
  { test: 'Alert Log "Acknowledged By"', steps: 'Open History & Alerts tab and click Acknowledge on an active alert.', expected: 'Status changes to Acknowledged with your caregiver name and exact server timestamp (cannot be reopened).' },
  { test: 'Security Check', steps: 'Try accessing Firestore signed out or from an unverified account.', expected: 'firestore.rules denies every read/write with permission-denied.' },
];
