import {
  AlertLimits,
  AlertSeverity,
  AlertType,
  LiveVitalsSnapshot,
  SENSOR_LABELS,
  SensorAttachedMap,
} from '../types/monitor';

export interface EvaluatedAlert {
  key: string;
  alertType: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  readingValue: string;
  limitText: string;
}

export function evaluateActiveAlerts(
  snapshot: LiveVitalsSnapshot,
  limits: AlertLimits,
  nowMs: number,
  offlineThresholdMs: number,
): EvaluatedAlert[] {
  const alerts: EvaluatedAlert[] = [];

  const isStale = nowMs - snapshot.lastHeartbeatMs > offlineThresholdMs;
  if (!snapshot.deviceOnline || isStale) {
    alerts.push({
      key: 'device_offline',
      alertType: 'device_offline',
      severity: 'critical',
      title: 'Device Offline',
      message:
        'ESP32 has not sent a recent heartbeat. Missing readings must not be treated as normal. Check Wi-Fi and power.',
      readingValue: 'No signal',
      limitText: `< ${Math.round(offlineThresholdMs / 1000)}s heartbeat`,
    });
    return alerts;
  }

  // Emergency button (highest immediate priority)
  if (snapshot.sensorAttached.button && snapshot.emergencyPressed) {
    alerts.push({
      key: 'emergency',
      alertType: 'emergency',
      severity: 'critical',
      title: 'Emergency Button Pressed',
      message: 'Patient or helper triggered the bedside emergency push button (GPIO 27).',
      readingValue: 'PRESSED',
      limitText: 'Idle (HIGH)',
    });
  }

  // Possible fall
  if (snapshot.sensorAttached.mpu6050 && snapshot.fallDetected) {
    alerts.push({
      key: 'fall',
      alertType: 'fall',
      severity: 'critical',
      title: 'Possible Fall Detected',
      message: 'MPU6050 detected sudden acceleration spike followed by impact orientation.',
      readingValue: 'Impact event',
      limitText: 'Normal motion',
    });
  }

  // Heart rate
  if (!snapshot.sensorAttached.max30102 || snapshot.heartRate === null) {
    alerts.push({
      key: 'sensor_max30102',
      alertType: 'sensor_offline',
      severity: 'warning',
      title: 'MAX30102 Not Attached',
      message: SENSOR_LABELS.max30102.hint,
      readingValue: 'Not attached',
      limitText: `${limits.hrMin}–${limits.hrMax} bpm`,
    });
  } else {
    if (snapshot.heartRate < limits.hrMin || snapshot.heartRate > limits.hrMax) {
      const high = snapshot.heartRate > limits.hrMax;
      alerts.push({
        key: `heart_rate_${high ? 'high' : 'low'}`,
        alertType: 'heart_rate',
        severity: snapshot.heartRate < limits.hrMin - 10 || snapshot.heartRate > limits.hrMax + 20 ? 'critical' : 'warning',
        title: high ? 'Heart Rate Above Limit' : 'Heart Rate Below Limit',
        message: high
          ? `Heart rate reached ${snapshot.heartRate} bpm, above the configured maximum of ${limits.hrMax} bpm.`
          : `Heart rate dropped to ${snapshot.heartRate} bpm, below the configured minimum of ${limits.hrMin} bpm.`,
        readingValue: `${snapshot.heartRate} bpm`,
        limitText: `${limits.hrMin}–${limits.hrMax} bpm`,
      });
    }

    if (snapshot.spo2 === null) {
      alerts.push({
        key: 'sensor_spo2_null',
        alertType: 'sensor_offline',
        severity: 'warning',
        title: 'SpO2 Reading Missing',
        message: 'Check finger placement on the MAX30102 optical sensor.',
        readingValue: 'No reading',
        limitText: `>= ${limits.spo2Min}%`,
      });
    } else if (snapshot.spo2 < limits.spo2Min) {
      alerts.push({
        key: 'spo2_low',
        alertType: 'spo2',
        severity: snapshot.spo2 < 90 ? 'critical' : 'warning',
        title: 'Low SpO2 Detected',
        message: `Estimated blood oxygen is ${snapshot.spo2}%, below the configured limit of ${limits.spo2Min}%.`,
        readingValue: `${snapshot.spo2}%`,
        limitText: `>= ${limits.spo2Min}%`,
      });
    }
  }

  // Temperature
  if (!snapshot.sensorAttached.temperature || snapshot.temperatureC === null) {
    alerts.push({
      key: 'sensor_temperature',
      alertType: 'sensor_offline',
      severity: 'warning',
      title: 'Temperature Sensor Not Attached',
      message: SENSOR_LABELS.temperature.hint,
      readingValue: 'Not attached',
      limitText: `${limits.tempMin.toFixed(1)}–${limits.tempMax.toFixed(1)} °C`,
    });
  } else if (snapshot.temperatureC < limits.tempMin || snapshot.temperatureC > limits.tempMax) {
    const high = snapshot.temperatureC > limits.tempMax;
    alerts.push({
      key: `temperature_${high ? 'high' : 'low'}`,
      alertType: 'temperature',
      severity: snapshot.temperatureC >= limits.tempMax + 1.2 || snapshot.temperatureC <= limits.tempMin - 1 ? 'critical' : 'warning',
      title: high ? 'High Body Temperature' : 'Low Body Temperature',
      message: high
        ? `Temperature reading is ${snapshot.temperatureC.toFixed(1)} °C, above ${limits.tempMax.toFixed(1)} °C limit.`
        : `Temperature reading is ${snapshot.temperatureC.toFixed(1)} °C, below ${limits.tempMin.toFixed(1)} °C limit.`,
      readingValue: `${snapshot.temperatureC.toFixed(1)} °C`,
      limitText: `${limits.tempMin.toFixed(1)}–${limits.tempMax.toFixed(1)} °C`,
    });
  }

  // Moisture / bed wetness
  if (!snapshot.sensorAttached.moisture || snapshot.wetness === null) {
    alerts.push({
      key: 'sensor_moisture',
      alertType: 'sensor_offline',
      severity: 'warning',
      title: 'Moisture Sensor Not Attached',
      message: SENSOR_LABELS.moisture.hint,
      readingValue: 'Not attached',
      limitText: `< ${limits.wetnessThreshold}%`,
    });
  } else if (snapshot.wetness >= limits.wetnessThreshold) {
    alerts.push({
      key: 'wetness',
      alertType: 'wetness',
      severity: snapshot.wetness >= 80 ? 'critical' : 'warning',
      title: 'Wet Bed Detected',
      message: `Moisture level reached ${snapshot.wetness}%, exceeding threshold of ${limits.wetnessThreshold}%. Linen change needed.`,
      readingValue: `${snapshot.wetness}%`,
      limitText: `< ${limits.wetnessThreshold}%`,
    });
  }

  // MPU6050 detached
  if (!snapshot.sensorAttached.mpu6050) {
    alerts.push({
      key: 'sensor_mpu6050',
      alertType: 'sensor_offline',
      severity: 'warning',
      title: 'MPU6050 Not Attached',
      message: SENSOR_LABELS.mpu6050.hint,
      readingValue: 'Not attached',
      limitText: 'Connected',
    });
  } else {
    // Repositioning reminder
    const elapsedMinutes = Math.max(0, (nowMs - snapshot.lastPostureChangeMs) / 60_000);
    if (elapsedMinutes >= limits.repositionMinutes) {
      alerts.push({
        key: 'reposition',
        alertType: 'reposition',
        severity: 'warning',
        title: 'Repositioning Reminder Due',
        message: `Posture has not changed for ${Math.floor(elapsedMinutes)} min (limit: ${limits.repositionMinutes} min). Assist patient to turn gently.`,
        readingValue: `${Math.floor(elapsedMinutes)} min`,
        limitText: `<= ${limits.repositionMinutes} min`,
      });
    }
  }

  // Check button / buzzer attachment
  (['button', 'buzzer'] as (keyof SensorAttachedMap)[]).forEach((key) => {
    if (!snapshot.sensorAttached[key]) {
      alerts.push({
        key: `sensor_${key}`,
        alertType: 'sensor_offline',
        severity: 'warning',
        title: `${SENSOR_LABELS[key].name} Not Attached`,
        message: SENSOR_LABELS[key].hint,
        readingValue: 'Not attached',
        limitText: 'Connected',
      });
    }
  });

  return alerts;
}

// Simple Web Audio API beep simulating the ESP32 active buzzer
let audioCtx: AudioContext | null = null;

export function playBuzzerBeep(frequency = 880, durationMs = 180): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.value = frequency;
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + durationMs / 1000);
  } catch {
    // Browser autoplay policies may block audio until user clicks
  }
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}
