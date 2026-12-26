import { Timestamp } from 'firebase/firestore';

export type Posture = 'supine' | 'left_side' | 'right_side' | 'sitting' | 'unknown';
export type DeviceMode = 'simulator' | 'hardware';
export type AlertType =
  | 'heart_rate'
  | 'spo2'
  | 'temperature'
  | 'wetness'
  | 'fall'
  | 'emergency'
  | 'reposition'
  | 'sensor_offline'
  | 'device_offline';
export type AlertSeverity = 'warning' | 'critical';
export type AlertStatus = 'active' | 'acknowledged';

export interface SensorAttachedMap {
  max30102: boolean;
  temperature: boolean;
  mpu6050: boolean;
  moisture: boolean;
  button: boolean;
  buzzer: boolean;
}

export interface AlertLimits {
  hrMin: number;
  hrMax: number;
  spo2Min: number;
  tempMin: number;
  tempMax: number;
  wetnessThreshold: number;
  repositionMinutes: number;
}

export interface PatientBedDoc {
  id: string;
  ownerId: string;
  patientName: string;
  roomLabel: string;
  deviceId: string;
  deviceMode: DeviceMode;
  deviceOnline: boolean;
  currentHeartRate: number | null;
  currentSpo2: number | null;
  currentTemperatureC: number | null;
  currentWetness: number | null;
  currentPosture: Posture;
  fallDetected: boolean;
  emergencyPressed: boolean;
  buzzerMuted: boolean;
  sensorAttached: SensorAttachedMap;
  limits: AlertLimits;
  lastHeartbeatAt: Timestamp | null;
  lastPostureChangeAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SensorReadingDoc {
  id: string;
  ownerId: string;
  patientId: string;
  heartRate: number | null;
  spo2: number | null;
  temperatureC: number | null;
  wetness: number | null;
  posture: Posture;
  fallDetected: boolean;
  emergencyPressed: boolean;
  source: DeviceMode;
  recordedAt: Timestamp | null;
}

export interface PatientAlertDoc {
  id: string;
  ownerId: string;
  patientId: string;
  alertType: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  readingValue: string;
  limitText: string;
  status: AlertStatus;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  acknowledgedAt?: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface LiveVitalsSnapshot {
  heartRate: number | null;
  spo2: number | null;
  temperatureC: number | null;
  wetness: number | null;
  posture: Posture;
  fallDetected: boolean;
  emergencyPressed: boolean;
  buzzerMuted: boolean;
  deviceOnline: boolean;
  sensorAttached: SensorAttachedMap;
  lastHeartbeatMs: number;
  lastPostureChangeMs: number;
}

export interface LocalReadingPoint {
  timeLabel: string;
  timestampMs: number;
  heartRate: number | null;
  spo2: number | null;
  temperatureC: number | null;
  wetness: number | null;
  posture: Posture;
}

export const DEFAULT_LIMITS: AlertLimits = {
  hrMin: 55,
  hrMax: 110,
  spo2Min: 94,
  tempMin: 35.8,
  tempMax: 37.8,
  wetnessThreshold: 50,
  repositionMinutes: 120,
};

export const DEFAULT_SENSORS: SensorAttachedMap = {
  max30102: true,
  temperature: true,
  mpu6050: true,
  moisture: true,
  button: true,
  buzzer: true,
};

export const POSTURE_LABELS: Record<Posture, string> = {
  supine: 'Lying on Back (Supine)',
  left_side: 'Left Side',
  right_side: 'Right Side',
  sitting: 'Head Raised / Sitting',
  unknown: 'Unknown Posture',
};

export const SENSOR_LABELS: Record<keyof SensorAttachedMap, { name: string; hint: string }> = {
  max30102: {
    name: 'MAX30102 (HR & SpO2)',
    hint: 'Check I2C wiring: SDA → GPIO 21, SCL → GPIO 22, VIN → 3.3V',
  },
  temperature: {
    name: 'DS18B20 Body Temp',
    hint: 'Check DATA → GPIO 4 with 4.7kΩ pull-up resistor to 3.3V',
  },
  mpu6050: {
    name: 'MPU6050 (Posture / Fall)',
    hint: 'Check I2C wiring: SDA → GPIO 21, SCL → GPIO 22, VCC → 3.3V',
  },
  moisture: {
    name: 'Bed Moisture Sensor',
    hint: 'Check analog signal AO → GPIO 34, VCC → 3.3V, GND → GND',
  },
  button: {
    name: 'Emergency Push Button',
    hint: 'Check button wired between GPIO 27 and GND (INPUT_PULLUP)',
  },
  buzzer: {
    name: 'Active Alert Buzzer',
    hint: 'Check buzzer (+) → GPIO 26 and (–) → GND',
  },
};

export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DEVICE_OFFLINE_THRESHOLD_MS = 35_000;

export function sanitizeId(raw: string, fallback = 'bed-01'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function formatShortTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  return ts.toDate().toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
