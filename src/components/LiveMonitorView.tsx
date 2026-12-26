import {
  AlertTriangle,
  BellOff,
  BellRing,
  Clock,
  CloudUpload,
  RefreshCw,
  RotateCcw,
  Siren,
  Wifi,
  WifiOff,
  Play,
  Pause,
} from 'lucide-react';
import {
  AlertLimits,
  DeviceMode,
  LiveVitalsSnapshot,
  POSTURE_LABELS,
  Posture,
  SENSOR_LABELS,
  SensorAttachedMap,
  formatShortTime,
} from '../types/monitor';
import { EvaluatedAlert, formatDuration, playBuzzerBeep } from '../lib/alertEngine';
import { VitalCard, VitalState } from './VitalCard';

interface LiveMonitorViewProps {
  patientName: string;
  roomLabel: string;
  deviceId: string;
  deviceMode: DeviceMode;
  snapshot: LiveVitalsSnapshot;
  limits: AlertLimits;
  activeAlerts: EvaluatedAlert[];
  simRunning: boolean;
  syncingCloud: boolean;
  lastSyncedMs: number | null;
  nowMs: number;
  offlineThresholdMs: number;
  onToggleMode: (mode: DeviceMode) => void;
  onToggleSimRunning: () => void;
  onSyncNow: () => void;
  onMarkRepositioned: (newPosture: Posture) => void;
  onToggleMute: () => void;
  onClearCriticalEvents: () => void;
  onTriggerScenario: (
    scenario:
      | 'normal'
      | 'high_hr'
      | 'low_spo2'
      | 'fever'
      | 'wet_bed'
      | 'fall'
      | 'emergency'
      | 'reposition_due'
      | 'offline',
  ) => void;
  onToggleSensorAttached: (sensor: keyof SensorAttachedMap) => void;
  onOpenLimits: () => void;
  onOpenAlerts: () => void;
}

export function LiveMonitorView({
  patientName,
  roomLabel,
  deviceId,
  deviceMode,
  snapshot,
  limits,
  activeAlerts,
  simRunning,
  syncingCloud,
  lastSyncedMs,
  nowMs,
  offlineThresholdMs,
  onToggleMode,
  onToggleSimRunning,
  onSyncNow,
  onMarkRepositioned,
  onToggleMute,
  onClearCriticalEvents,
  onTriggerScenario,
  onToggleSensorAttached,
  onOpenLimits,
  onOpenAlerts,
}: LiveMonitorViewProps) {
  const isStale = nowMs - snapshot.lastHeartbeatMs > offlineThresholdMs;
  const isOffline = !snapshot.deviceOnline || isStale;

  const criticalAlerts = activeAlerts.filter((a) => a.severity === 'critical');
  const elapsedPostureMs = Math.max(0, nowMs - snapshot.lastPostureChangeMs);
  const limitPostureMs = limits.repositionMinutes * 60_000;
  const remainingMs = Math.max(0, limitPostureMs - elapsedPostureMs);
  const repositionDue = !isOffline && snapshot.sensorAttached.mpu6050 && elapsedPostureMs >= limitPostureMs;
  const repositionProgress = Math.min(100, Math.round((elapsedPostureMs / Math.max(1, limitPostureMs)) * 100));

  // Derive individual card states (explicit text + icon, never hue alone)
  let hrState: VitalState = 'normal';
  let hrStatus = 'Normal';
  if (isOffline) {
    hrState = 'offline';
    hrStatus = 'Device offline';
  } else if (!snapshot.sensorAttached.max30102 || snapshot.heartRate === null) {
    hrState = 'detached';
    hrStatus = 'Not attached';
  } else if (snapshot.heartRate < limits.hrMin || snapshot.heartRate > limits.hrMax) {
    hrState =
      snapshot.heartRate < limits.hrMin - 10 || snapshot.heartRate > limits.hrMax + 20
        ? 'critical'
        : 'warning';
    hrStatus = snapshot.heartRate > limits.hrMax ? 'High' : 'Low';
  }

  let spo2State: VitalState = 'normal';
  let spo2Status = 'Normal';
  if (isOffline) {
    spo2State = 'offline';
    spo2Status = 'Device offline';
  } else if (!snapshot.sensorAttached.max30102 || snapshot.spo2 === null) {
    spo2State = 'detached';
    spo2Status = 'Not attached';
  } else if (snapshot.spo2 < limits.spo2Min) {
    spo2State = snapshot.spo2 < 90 ? 'critical' : 'warning';
    spo2Status = 'Low';
  }

  let tempState: VitalState = 'normal';
  let tempStatus = 'Normal';
  if (isOffline) {
    tempState = 'offline';
    tempStatus = 'Device offline';
  } else if (!snapshot.sensorAttached.temperature || snapshot.temperatureC === null) {
    tempState = 'detached';
    tempStatus = 'Not attached';
  } else if (snapshot.temperatureC < limits.tempMin || snapshot.temperatureC > limits.tempMax) {
    tempState =
      snapshot.temperatureC >= limits.tempMax + 1.2 || snapshot.temperatureC <= limits.tempMin - 1
        ? 'critical'
        : 'warning';
    tempStatus = snapshot.temperatureC > limits.tempMax ? 'High' : 'Low';
  }

  let wetState: VitalState = 'normal';
  let wetStatus = 'Dry';
  if (isOffline) {
    wetState = 'offline';
    wetStatus = 'Device offline';
  } else if (!snapshot.sensorAttached.moisture || snapshot.wetness === null) {
    wetState = 'detached';
    wetStatus = 'Not attached';
  } else if (snapshot.wetness >= limits.wetnessThreshold) {
    wetState = snapshot.wetness >= 80 ? 'critical' : 'warning';
    wetStatus = 'Wet bed';
  }

  let postureState: VitalState = 'normal';
  let postureStatus = 'Stable';
  if (isOffline) {
    postureState = 'offline';
    postureStatus = 'Device offline';
  } else if (!snapshot.sensorAttached.mpu6050) {
    postureState = 'detached';
    postureStatus = 'Not attached';
  } else if (snapshot.fallDetected) {
    postureState = 'critical';
    postureStatus = 'Possible fall';
  } else if (repositionDue) {
    postureState = 'warning';
    postureStatus = 'Turn due';
  }

  let safetyState: VitalState = 'normal';
  let safetyStatus = 'Idle';
  if (isOffline) {
    safetyState = 'offline';
    safetyStatus = 'Device offline';
  } else if (!snapshot.sensorAttached.button) {
    safetyState = 'detached';
    safetyStatus = 'Button missing';
  } else if (snapshot.emergencyPressed) {
    safetyState = 'critical';
    safetyStatus = 'Emergency';
  }

  const nextPostureMap: Record<Posture, Posture> = {
    supine: 'left_side',
    left_side: 'right_side',
    right_side: 'sitting',
    sitting: 'supine',
    unknown: 'supine',
  };

  return (
    <div className="space-y-6">
      {/* Prototype Disclaimer Bar */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            <strong className="font-semibold">Student college prototype — not a medical device.</strong>{' '}
            Do not claim medical accuracy or use for clinical care.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenLimits}
          className="text-xs font-medium text-amber-900 underline underline-offset-2 hover:text-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Edit Limits
        </button>
      </div>

      {/* Page Heading & Toolbar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{roomLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{deviceId}</span>
            <span aria-hidden="true">·</span>
            <span className={`inline-flex items-center gap-1.5 font-medium ${isOffline ? 'text-red-700' : 'text-emerald-700'}`}>
              {isOffline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  Device Offline
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  Online ({formatShortTime(snapshot.lastHeartbeatMs)})
                </>
              )}
            </span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            {patientName}
          </h1>
        </div>

        {/* Mode Segmented Control & Primary Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-1 bg-slate-200/70 rounded-lg" role="group" aria-label="Data source mode">
            <button
              type="button"
              onClick={() => onToggleMode('simulator')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                deviceMode === 'simulator'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Simulator
            </button>
            <button
              type="button"
              onClick={() => onToggleMode('hardware')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                deviceMode === 'hardware'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live ESP32
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {snapshot.buzzerMuted ? <BellOff className="w-3.5 h-3.5" /> : <BellRing className="w-3.5 h-3.5" />}
            {snapshot.buzzerMuted ? 'Buzzer Muted' : 'Buzzer On'}
          </button>

          <button
            type="button"
            onClick={onSyncNow}
            disabled={syncingCloud}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {syncingCloud ? 'Saving...' : 'Save Snapshot'}
          </button>
        </div>
      </div>

      {/* Offline / Active Critical Alerts Banner */}
      {activeAlerts.length > 0 && (
        <div
          className={`border rounded-xl p-4 space-y-3 ${
            criticalAlerts.length > 0
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
          role="alert"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Siren className="w-5 h-5 shrink-0" />
              <span>
                {activeAlerts.length} active {activeAlerts.length === 1 ? 'warning' : 'warnings'} require attention
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(snapshot.emergencyPressed || snapshot.fallDetected) && (
                <button
                  type="button"
                  onClick={onClearCriticalEvents}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-red-300 text-red-800 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Clear Fall / Emergency
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAlerts}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Alert Log
              </button>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs sm:text-sm">
            {activeAlerts.map((alert) => (
              <li key={alert.key} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{alert.title}:</span>
                <span>{alert.message}</span>
                <span className="font-mono tabular-nums opacity-80">({alert.readingValue})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 6 Live Sensor Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <VitalCard
          label="Heart Rate"
          sensorName="MAX30102 · I2C (GPIO 21/22)"
          value={
            isOffline
              ? 'Offline'
              : !snapshot.sensorAttached.max30102 || snapshot.heartRate === null
                ? 'Not attached'
                : String(snapshot.heartRate)
          }
          unit="bpm"
          limitText={`${limits.hrMin}–${limits.hrMax} bpm`}
          state={hrState}
          statusText={hrStatus}
          helperText={
            !snapshot.sensorAttached.max30102
              ? SENSOR_LABELS.max30102.hint
              : 'Optical pulse estimate for prototype demo.'
          }
        />

        <VitalCard
          label="Blood Oxygen (SpO2)"
          sensorName="MAX30102 · I2C (GPIO 21/22)"
          value={
            isOffline
              ? 'Offline'
              : !snapshot.sensorAttached.max30102 || snapshot.spo2 === null
                ? 'Not attached'
                : String(snapshot.spo2)
          }
          unit="%"
          limitText={`>= ${limits.spo2Min}%`}
          state={spo2State}
          statusText={spo2Status}
          helperText={
            !snapshot.sensorAttached.max30102
              ? SENSOR_LABELS.max30102.hint
              : 'Unverified prototype reading; keep finger steady.'
          }
        />

        <VitalCard
          label="Body Temperature"
          sensorName="DS18B20 · OneWire (GPIO 4)"
          value={
            isOffline
              ? 'Offline'
              : !snapshot.sensorAttached.temperature || snapshot.temperatureC === null
                ? 'Not attached'
                : snapshot.temperatureC.toFixed(1)
          }
          unit="°C"
          limitText={`${limits.tempMin.toFixed(1)}–${limits.tempMax.toFixed(1)} °C`}
          state={tempState}
          statusText={tempStatus}
          helperText={
            !snapshot.sensorAttached.temperature
              ? SENSOR_LABELS.temperature.hint
              : 'Surface/probe reading (4.7 kΩ pull-up resistor required).'
          }
        />

        <VitalCard
          label="Bed Moisture"
          sensorName="Analog Sensor · GPIO 34"
          value={
            isOffline
              ? 'Offline'
              : !snapshot.sensorAttached.moisture || snapshot.wetness === null
                ? 'Not attached'
                : String(snapshot.wetness)
          }
          unit="%"
          limitText={`< ${limits.wetnessThreshold}%`}
          state={wetState}
          statusText={wetStatus}
          helperText={
            !snapshot.sensorAttached.moisture
              ? SENSOR_LABELS.moisture.hint
              : snapshot.wetness !== null && snapshot.wetness >= limits.wetnessThreshold
                ? 'Check bedding and change pad promptly.'
                : 'Dry linen baseline.'
          }
        />

        <VitalCard
          label="Posture & Fall"
          sensorName="MPU6050 · I2C (GPIO 21/22)"
          value={
            isOffline
              ? 'Offline'
              : !snapshot.sensorAttached.mpu6050
                ? 'Not attached'
                : snapshot.fallDetected
                  ? 'Fall Alert'
                  : POSTURE_LABELS[snapshot.posture]
          }
          limitText={`Turn every ${limits.repositionMinutes} min`}
          state={postureState}
          statusText={postureStatus}
          helperText={
            !snapshot.sensorAttached.mpu6050
              ? SENSOR_LABELS.mpu6050.hint
              : snapshot.fallDetected
                ? 'Sudden acceleration spike detected — verify patient immediately.'
                : 'Tilt-based orientation estimate.'
          }
        />

        <VitalCard
          label="Emergency & Buzzer"
          sensorName="Button GPIO 27 · Buzzer GPIO 26"
          value={
            isOffline
              ? 'Offline'
              : !snapshot.sensorAttached.button
                ? 'Not attached'
                : snapshot.emergencyPressed
                  ? 'Pressed'
                  : 'Ready'
          }
          limitText={snapshot.sensorAttached.buzzer ? 'Buzzer attached' : 'Buzzer missing'}
          state={safetyState}
          statusText={safetyStatus}
          helperText={
            !snapshot.sensorAttached.button
              ? SENSOR_LABELS.button.hint
              : !snapshot.sensorAttached.buzzer
                ? SENSOR_LABELS.buzzer.hint
                : 'Pressing the bedside button sounds local buzzer immediately.'
          }
        />
      </div>

      {/* Repositioning Reminder Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Clock className={`w-5 h-5 shrink-0 mt-0.5 ${repositionDue ? 'text-amber-700' : 'text-slate-600'}`} />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Repositioning Reminder</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Current posture: <span className="text-slate-900 font-medium">{POSTURE_LABELS[snapshot.posture]}</span>
                {' · '}Interval: <span className="font-mono tabular-nums text-slate-900">{limits.repositionMinutes} min</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onMarkRepositioned(nextPostureMap[snapshot.posture])}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Mark Repositioned ({POSTURE_LABELS[nextPostureMap[snapshot.posture]].split(' ')[0]})
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Time in current posture:{' '}
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatDuration(elapsedPostureMs)}
              </span>
            </span>
            <span className={repositionDue ? 'font-semibold text-amber-800' : 'text-slate-600'}>
              {repositionDue
                ? 'Repositioning overdue'
                : `${formatDuration(remainingMs)} until reminder`}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                repositionDue ? 'bg-amber-600' : 'bg-slate-900'
              }`}
              style={{ width: `${repositionProgress}%` }}
            />
          </div>
        </div>
      </section>

      {/* Simulator Controls Panel (Stage 1 & Stage 5 Demo Testing) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {deviceMode === 'simulator' ? 'Simulator Test Controls' : 'Live ESP32 Hardware Mode'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {deviceMode === 'simulator'
                ? 'Updates locally every 2 seconds and syncs to Firestore every 15 seconds (low quota usage). Last cloud sync: ' +
                  (lastSyncedMs ? formatShortTime(lastSyncedMs) : 'not synced yet')
                : 'Listening in real time to Cloud Firestore for incoming ESP32 updates. If no heartbeat arrives within 35 seconds, Device Offline appears automatically.'}
            </p>
          </div>
          {deviceMode === 'simulator' && (
            <button
              type="button"
              onClick={onToggleSimRunning}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {simRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {simRunning ? 'Pause Stream' : 'Resume Stream'}
            </button>
          )}
        </div>

        {deviceMode === 'simulator' && (
          <>
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700">Trigger alert scenarios for your demo</div>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'normal', label: 'Normal Baseline' },
                  { id: 'high_hr', label: 'High Heart Rate' },
                  { id: 'low_spo2', label: 'Low SpO2' },
                  { id: 'fever', label: 'High Temp' },
                  { id: 'wet_bed', label: 'Wet Bed' },
                  { id: 'fall', label: 'Possible Fall' },
                  { id: 'emergency', label: 'Emergency Button' },
                  { id: 'reposition_due', label: 'Reposition Due' },
                  { id: 'offline', label: 'Device Offline' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onTriggerScenario(
                        item.id as
                          | 'normal'
                          | 'high_hr'
                          | 'low_spo2'
                          | 'fever'
                          | 'wet_bed'
                          | 'fall'
                          | 'emergency'
                          | 'reposition_due'
                          | 'offline',
                      )
                    }
                    className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => playBuzzerBeep(920, 220)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Test Buzzer Sound
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-medium text-slate-700">
                Simulate disconnected hardware sensors (verify missing data never looks normal)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(Object.keys(SENSOR_LABELS) as (keyof SensorAttachedMap)[]).map((sensorKey) => {
                  const attached = snapshot.sensorAttached[sensorKey];
                  return (
                    <button
                      key={sensorKey}
                      type="button"
                      onClick={() => onToggleSensorAttached(sensorKey)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs border rounded-lg transition-colors text-left cursor-pointer ${
                        attached
                          ? 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                          : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      <span className="font-medium truncate">{SENSOR_LABELS[sensorKey].name}</span>
                      <span className="font-mono whitespace-nowrap shrink-0">
                        {attached ? 'Attached' : 'Detached'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
