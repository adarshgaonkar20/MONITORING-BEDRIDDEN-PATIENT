import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './lib/firebase';
import {
  AlertLimits,
  DEFAULT_LIMITS,
  DEFAULT_SENSORS,
  DEVICE_OFFLINE_THRESHOLD_MS,
  DeviceMode,
  LiveVitalsSnapshot,
  LocalReadingPoint,
  PatientAlertDoc,
  PatientBedDoc,
  Posture,
  SensorAttachedMap,
  SensorReadingDoc,
  clampNumber,
  formatShortTime,
  sanitizeId,
} from './types/monitor';
import { evaluateActiveAlerts, playBuzzerBeep } from './lib/alertEngine';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { NavTab, Sidebar } from './components/Sidebar';
import { LiveMonitorView } from './components/LiveMonitorView';
import { HistoryAlertsView } from './components/HistoryAlertsView';
import { LimitsView } from './components/LimitsView';
import { Esp32GuideView } from './components/Esp32GuideView';
import { ArchitectureView } from './components/ArchitectureView';

function MonitorApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('monitor');
  const [patientDoc, setPatientDoc] = useState<PatientBedDoc | null>(null);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [loadingPatient, setLoadingPatient] = useState(false);
  const [alerts, setAlerts] = useState<PatientAlertDoc[]>([]);
  const [cloudReadings, setCloudReadings] = useState<SensorReadingDoc[]>([]);
  const [localPoints, setLocalPoints] = useState<LocalReadingPoint[]>([]);

  const [simRunning, setSimRunning] = useState(true);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [savingLimits, setSavingLimits] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [lastSyncedMs, setLastSyncedMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [simSnapshot, setSimSnapshot] = useState<LiveVitalsSnapshot>(() => {
    const now = Date.now();
    return {
      heartRate: 76,
      spo2: 98,
      temperatureC: 36.7,
      wetness: 12,
      posture: 'supine',
      fallDetected: false,
      emergencyPressed: false,
      buzzerMuted: false,
      deviceOnline: true,
      sensorAttached: { ...DEFAULT_SENSORS },
      lastHeartbeatMs: now,
      lastPostureChangeMs: now,
    };
  });

  const lastLoggedAlertKeysRef = useRef<Record<string, number>>({});
  const lastBuzzerMsRef = useRef<number>(0);

  // Derived patientId scoped securely to this caregiver
  const patientId = useMemo(() => {
    if (!user?.uid) return null;
    return sanitizeId(`bed-${user.uid.slice(0, 12)}`, 'bed-01');
  }, [user?.uid]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setPatientDoc(null);
        setWorkspaceReady(false);
        setAlerts([]);
        setCloudReadings([]);
        setLocalPoints([]);
      }
    });
    return unsubscribe;
  }, []);

  // Bootstrap caregiver profile, isolated PII contact, and default monitored bed
  useEffect(() => {
    if (!authReady || !user || !patientId) return;
    let cancelled = false;

    const bootstrapWorkspace = async () => {
      setWorkspaceReady(false);
      setLoadingPatient(true);
      const caregiverRef = doc(db, 'caregivers', user.uid);
      const contactRef = doc(db, 'caregivers', user.uid, 'private', 'contact');
      const patientRef = doc(db, 'patients', patientId);

      try {
        const displayName = (user.displayName?.trim() || user.email?.split('@')[0] || 'Caregiver').slice(0, 80);

        const cgSnap = await getDoc(caregiverRef);
        if (!cgSnap.exists()) {
          await setDoc(caregiverRef, {
            uid: user.uid,
            displayName,
            role: 'caregiver',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (user.email) {
          const contactSnap = await getDoc(contactRef);
          if (!contactSnap.exists()) {
            await setDoc(contactRef, {
              ownerId: user.uid,
              email: user.email.slice(0, 200),
              updatedAt: serverTimestamp(),
            });
          }
        }

        const patSnap = await getDoc(patientRef);
        if (!patSnap.exists()) {
          await setDoc(patientRef, {
            ownerId: user.uid,
            patientName: 'Demo Bed 01',
            roomLabel: 'Ward A · Bed 1',
            deviceId: 'ESP32-BED-01',
            deviceMode: 'simulator',
            deviceOnline: true,
            currentHeartRate: 76,
            currentSpo2: 98,
            currentTemperatureC: 36.7,
            currentWetness: 12,
            currentPosture: 'supine',
            fallDetected: false,
            emergencyPressed: false,
            buzzerMuted: false,
            sensorAttached: { ...DEFAULT_SENSORS },
            limits: { ...DEFAULT_LIMITS },
            lastHeartbeatAt: serverTimestamp(),
            lastPostureChangeAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!cancelled) {
          setWorkspaceReady(true);
        }
      } catch (error) {
        if (!cancelled) {
          handleFirestoreError(error, OperationType.WRITE, `patients/${patientId}`);
        }
      } finally {
        if (!cancelled) {
          setLoadingPatient(false);
        }
      }
    };

    void bootstrapWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, patientId]);

  // Real-time listener for PatientBed doc
  useEffect(() => {
    if (!authReady || !user || !patientId || !workspaceReady) return;
    const path = `patients/${patientId}`;
    const unsubscribe = onSnapshot(
      doc(db, 'patients', patientId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Omit<PatientBedDoc, 'id'>;
        setPatientDoc({ id: snap.id, ...data });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return unsubscribe;
  }, [authReady, user, patientId, workspaceReady]);

  // Real-time listener for Alert Log (bounded to 50 recent alerts)
  useEffect(() => {
    if (!authReady || !user || !patientId || !workspaceReady) return;
    const path = `patients/${patientId}/alerts`;
    const alertsQuery = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      alertsQuery,
      (snap) => {
        const items: PatientAlertDoc[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PatientAlertDoc, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now()));
        setAlerts(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, user, patientId, workspaceReady]);

  // Real-time listener for Historical Readings (bounded to 40 points)
  useEffect(() => {
    if (!authReady || !user || !patientId || !workspaceReady) return;
    const path = `patients/${patientId}/readings`;
    const readingsQuery = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      limit(40),
    );
    const unsubscribe = onSnapshot(
      readingsQuery,
      (snap) => {
        const items: SensorReadingDoc[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SensorReadingDoc, 'id'>),
          }))
          .sort((a, b) => (a.recordedAt?.toMillis() ?? 0) - (b.recordedAt?.toMillis() ?? 0));
        setCloudReadings(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, user, patientId, workspaceReady]);

  const deviceMode: DeviceMode = patientDoc?.deviceMode ?? 'simulator';
  const limits: AlertLimits = patientDoc?.limits ?? DEFAULT_LIMITS;

  // Build active live snapshot depending on Simulator vs Live ESP32 mode
  const activeSnapshot: LiveVitalsSnapshot = useMemo(() => {
    if (deviceMode === 'hardware' && patientDoc) {
      return {
        heartRate: patientDoc.currentHeartRate,
        spo2: patientDoc.currentSpo2,
        temperatureC: patientDoc.currentTemperatureC,
        wetness: patientDoc.currentWetness,
        posture: patientDoc.currentPosture,
        fallDetected: patientDoc.fallDetected,
        emergencyPressed: patientDoc.emergencyPressed,
        buzzerMuted: patientDoc.buzzerMuted,
        deviceOnline: patientDoc.deviceOnline,
        sensorAttached: patientDoc.sensorAttached,
        lastHeartbeatMs: patientDoc.lastHeartbeatAt?.toMillis() ?? 0,
        lastPostureChangeMs: patientDoc.lastPostureChangeAt?.toMillis() ?? nowMs,
      };
    }
    return simSnapshot;
  }, [deviceMode, patientDoc, simSnapshot, nowMs]);

  // Tick clock every 1 second for live countdown & offline detection
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Local smooth simulator update every 2 seconds (zero Firestore write spam!)
  useEffect(() => {
    if (!user || deviceMode !== 'simulator' || !simRunning) return;
    const timer = window.setInterval(() => {
      const tickNow = Date.now();
      setSimSnapshot((prev) => {
        if (!prev.deviceOnline) return prev;
        const nextHr = prev.sensorAttached.max30102
          ? prev.heartRate === null
            ? 76
            : Math.round(clampNumber(prev.heartRate + (Math.random() - 0.5) * 3.5, 42, 165))
          : null;
        const nextSpo2 = prev.sensorAttached.max30102
          ? prev.spo2 === null
            ? 98
            : Math.round(clampNumber(prev.spo2 + (Math.random() - 0.5) * 0.8, 84, 100))
          : null;
        const nextTemp = prev.sensorAttached.temperature
          ? prev.temperatureC === null
            ? 36.7
            : Math.round(clampNumber(prev.temperatureC + (Math.random() - 0.5) * 0.12, 34.5, 40.5) * 10) / 10
          : null;
        const nextWet = prev.sensorAttached.moisture
          ? prev.wetness === null
            ? 12
            : Math.round(clampNumber(prev.wetness + (Math.random() - 0.5) * 2, 5, 98))
          : null;

        setLocalPoints((old) =>
          [
            ...old,
            {
              timeLabel: formatShortTime(tickNow),
              timestampMs: tickNow,
              heartRate: nextHr,
              spo2: nextSpo2,
              temperatureC: nextTemp,
              wetness: nextWet,
              posture: prev.posture,
            },
          ].slice(-30),
        );

        return {
          ...prev,
          heartRate: nextHr,
          spo2: nextSpo2,
          temperatureC: nextTemp,
          wetness: nextWet,
          lastHeartbeatMs: tickNow,
        };
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [user, deviceMode, simRunning]);

  // Evaluate active alerts continuously
  const activeAlerts = useMemo(
    () => evaluateActiveAlerts(activeSnapshot, limits, nowMs, DEVICE_OFFLINE_THRESHOLD_MS),
    [activeSnapshot, limits, nowMs],
  );

  // Sync alert log entry to Firestore (deduplicated per alert key per 60 seconds)
  const logAlertIfNew = useCallback(
    async (snapshotToCheck: LiveVitalsSnapshot) => {
      if (!user || !patientId || !patientDoc) return;
      const detected = evaluateActiveAlerts(
        snapshotToCheck,
        limits,
        Date.now(),
        DEVICE_OFFLINE_THRESHOLD_MS,
      );
      const now = Date.now();
      for (const item of detected) {
        const prevLogged = lastLoggedAlertKeysRef.current[item.key] ?? 0;
        if (now - prevLogged < 60_000) continue;
        lastLoggedAlertKeysRef.current[item.key] = now;
        try {
          await addDoc(collection(db, 'patients', patientId, 'alerts'), {
            ownerId: user.uid,
            patientId,
            alertType: item.alertType,
            severity: item.severity,
            title: item.title.slice(0, 80),
            message: item.message.slice(0, 240),
            readingValue: item.readingValue.slice(0, 48),
            limitText: item.limitText.slice(0, 48),
            status: 'active',
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `patients/${patientId}/alerts`);
        }
      }
    },
    [user, patientId, patientDoc, limits],
  );

  // Play Web Audio buzzer when critical alerts are active (unless muted or buzzer detached)
  useEffect(() => {
    if (!user) return;
    const hasCritical = activeAlerts.some((a) => a.severity === 'critical');
    if (
      hasCritical &&
      !activeSnapshot.buzzerMuted &&
      activeSnapshot.sensorAttached.buzzer &&
      nowMs - lastBuzzerMsRef.current > 4500
    ) {
      lastBuzzerMsRef.current = nowMs;
      playBuzzerBeep(940, 200);
    }
  }, [user, activeAlerts, activeSnapshot.buzzerMuted, activeSnapshot.sensorAttached.buzzer, nowMs]);

  // Write snapshot & reading to Firestore (used manually & throttled every 20s in simulator mode)
  const syncSnapshotToCloud = useCallback(
    async (snap: LiveVitalsSnapshot, includeReading = true) => {
      if (!user || !patientId || !patientDoc) return;
      setSyncingCloud(true);
      try {
        await updateDoc(doc(db, 'patients', patientId), {
          deviceMode: patientDoc.deviceMode,
          deviceOnline: snap.deviceOnline,
          currentHeartRate: snap.sensorAttached.max30102 ? snap.heartRate : null,
          currentSpo2: snap.sensorAttached.max30102 ? snap.spo2 : null,
          currentTemperatureC: snap.sensorAttached.temperature ? snap.temperatureC : null,
          currentWetness: snap.sensorAttached.moisture ? snap.wetness : null,
          currentPosture: snap.sensorAttached.mpu6050 ? snap.posture : 'unknown',
          fallDetected: snap.fallDetected,
          emergencyPressed: snap.emergencyPressed,
          buzzerMuted: snap.buzzerMuted,
          sensorAttached: snap.sensorAttached,
          ...(snap.deviceOnline ? { lastHeartbeatAt: serverTimestamp() } : {}),
          updatedAt: serverTimestamp(),
        });

        if (includeReading && snap.deviceOnline) {
          await addDoc(collection(db, 'patients', patientId, 'readings'), {
            ownerId: user.uid,
            patientId,
            heartRate: snap.sensorAttached.max30102 ? snap.heartRate : null,
            spo2: snap.sensorAttached.max30102 ? snap.spo2 : null,
            temperatureC: snap.sensorAttached.temperature ? snap.temperatureC : null,
            wetness: snap.sensorAttached.moisture ? snap.wetness : null,
            posture: snap.sensorAttached.mpu6050 ? snap.posture : 'unknown',
            fallDetected: snap.fallDetected,
            emergencyPressed: snap.emergencyPressed,
            source: patientDoc.deviceMode,
            recordedAt: serverTimestamp(),
          });
        }

        await logAlertIfNew(snap);
        setLastSyncedMs(Date.now());
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}`);
      } finally {
        setSyncingCloud(false);
      }
    },
    [user, patientId, patientDoc, logAlertIfNew],
  );

  // Merge cloud historical readings with latest local simulator points for instant smooth charts
  const chartPoints: LocalReadingPoint[] = useMemo(() => {
    if (deviceMode === 'hardware' || localPoints.length === 0) {
      return cloudReadings.map((r) => {
        const ms = r.recordedAt?.toMillis() ?? Date.now();
        return {
          timeLabel: formatShortTime(ms),
          timestampMs: ms,
          heartRate: r.heartRate,
          spo2: r.spo2,
          temperatureC: r.temperatureC,
          wetness: r.wetness,
          posture: r.posture,
        };
      });
    }
    return localPoints;
  }, [deviceMode, cloudReadings, localPoints]);

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Could not complete Google Sign-In. Please allow popups and try again.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleToggleMode = async (nextMode: DeviceMode) => {
    if (!user || !patientId || !patientDoc) return;
    try {
      await updateDoc(doc(db, 'patients', patientId), {
        deviceMode: nextMode,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}`);
    }
  };

  const handleMarkRepositioned = async (newPosture: Posture) => {
    if (!user || !patientId || !patientDoc) return;
    const now = Date.now();
    const updated: LiveVitalsSnapshot = {
      ...simSnapshot,
      posture: newPosture,
      lastPostureChangeMs: now,
    };
    setSimSnapshot(updated);
    delete lastLoggedAlertKeysRef.current.reposition;
    try {
      await updateDoc(doc(db, 'patients', patientId), {
        currentPosture: newPosture,
        lastPostureChangeAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}`);
    }
  };

  const handleToggleMute = async () => {
    if (!user || !patientId || !patientDoc) return;
    const nextMuted = !activeSnapshot.buzzerMuted;
    setSimSnapshot((prev) => ({ ...prev, buzzerMuted: nextMuted }));
    try {
      await updateDoc(doc(db, 'patients', patientId), {
        buzzerMuted: nextMuted,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}`);
    }
  };

  const handleClearCriticalEvents = async () => {
    if (!user || !patientId || !patientDoc) return;
    setSimSnapshot((prev) => ({
      ...prev,
      fallDetected: false,
      emergencyPressed: false,
    }));
    delete lastLoggedAlertKeysRef.current.fall;
    delete lastLoggedAlertKeysRef.current.emergency;
    try {
      await updateDoc(doc(db, 'patients', patientId), {
        fallDetected: false,
        emergencyPressed: false,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}`);
    }
  };

  const handleTriggerScenario = (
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
  ) => {
    const now = Date.now();
    let next: LiveVitalsSnapshot = { ...simSnapshot };

    if (scenario === 'normal') {
      lastLoggedAlertKeysRef.current = {};
      next = {
        ...next,
        heartRate: 76,
        spo2: 98,
        temperatureC: 36.7,
        wetness: 12,
        posture: 'supine',
        fallDetected: false,
        emergencyPressed: false,
        deviceOnline: true,
        sensorAttached: { ...DEFAULT_SENSORS },
        lastHeartbeatMs: now,
        lastPostureChangeMs: now,
      };
    } else if (scenario === 'high_hr') {
      delete lastLoggedAlertKeysRef.current.heart_rate_high;
      next = { ...next, deviceOnline: true, lastHeartbeatMs: now, heartRate: Math.max(limits.hrMax + 24, 134) };
    } else if (scenario === 'low_spo2') {
      delete lastLoggedAlertKeysRef.current.spo2_low;
      next = { ...next, deviceOnline: true, lastHeartbeatMs: now, spo2: Math.min(limits.spo2Min - 6, 88) };
    } else if (scenario === 'fever') {
      delete lastLoggedAlertKeysRef.current.temperature_high;
      next = { ...next, deviceOnline: true, lastHeartbeatMs: now, temperatureC: Number((limits.tempMax + 1.5).toFixed(1)) };
    } else if (scenario === 'wet_bed') {
      delete lastLoggedAlertKeysRef.current.wetness;
      next = { ...next, deviceOnline: true, lastHeartbeatMs: now, wetness: Math.max(limits.wetnessThreshold + 32, 86) };
    } else if (scenario === 'fall') {
      delete lastLoggedAlertKeysRef.current.fall;
      next = { ...next, deviceOnline: true, lastHeartbeatMs: now, fallDetected: true };
    } else if (scenario === 'emergency') {
      delete lastLoggedAlertKeysRef.current.emergency;
      next = { ...next, deviceOnline: true, lastHeartbeatMs: now, emergencyPressed: true };
    } else if (scenario === 'reposition_due') {
      delete lastLoggedAlertKeysRef.current.reposition;
      next = {
        ...next,
        deviceOnline: true,
        lastHeartbeatMs: now,
        lastPostureChangeMs: now - (limits.repositionMinutes * 60_000 + 120_000),
      };
    } else if (scenario === 'offline') {
      delete lastLoggedAlertKeysRef.current.device_offline;
      next = {
        ...next,
        deviceOnline: false,
        lastHeartbeatMs: now - DEVICE_OFFLINE_THRESHOLD_MS - 10_000,
      };
    }

    setSimSnapshot(next);
    if (!next.buzzerMuted && next.sensorAttached.buzzer && scenario !== 'normal') {
      playBuzzerBeep(scenario === 'emergency' || scenario === 'fall' ? 1050 : 780, 220);
    }
    void syncSnapshotToCloud(next, true);
  };

  const handleToggleSensorAttached = (sensor: keyof SensorAttachedMap) => {
    const nextAttached = !simSnapshot.sensorAttached[sensor];
    const nextSensors: SensorAttachedMap = {
      ...simSnapshot.sensorAttached,
      [sensor]: nextAttached,
    };
    const next: LiveVitalsSnapshot = {
      ...simSnapshot,
      sensorAttached: nextSensors,
      heartRate: sensor === 'max30102' && !nextAttached ? null : simSnapshot.heartRate ?? 76,
      spo2: sensor === 'max30102' && !nextAttached ? null : simSnapshot.spo2 ?? 98,
      temperatureC: sensor === 'temperature' && !nextAttached ? null : simSnapshot.temperatureC ?? 36.7,
      wetness: sensor === 'moisture' && !nextAttached ? null : simSnapshot.wetness ?? 12,
      lastHeartbeatMs: Date.now(),
    };
    if (!nextAttached) {
      delete lastLoggedAlertKeysRef.current[`sensor_${sensor}`];
    }
    setSimSnapshot(next);
    void syncSnapshotToCloud(next, false);
  };

  const handleSaveSettings = async (payload: {
    patientName: string;
    roomLabel: string;
    deviceId: string;
    limits: AlertLimits;
  }): Promise<boolean> => {
    if (!user || !patientId || !patientDoc) return false;
    setSavingLimits(true);
    try {
      await updateDoc(doc(db, 'patients', patientId), {
        patientName: payload.patientName,
        roomLabel: payload.roomLabel,
        deviceId: payload.deviceId,
        limits: payload.limits,
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}`);
      return false;
    } finally {
      setSavingLimits(false);
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    if (!user || !patientId) return;
    setAcknowledgingId(alertId);
    const ackName = (user.displayName?.trim() || user.email?.split('@')[0] || 'Caregiver').slice(0, 80);
    try {
      await updateDoc(doc(db, 'patients', patientId, 'alerts', alertId), {
        status: 'acknowledged',
        acknowledgedByUid: user.uid,
        acknowledgedByName: ackName,
        acknowledgedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `patients/${patientId}/alerts/${alertId}`);
    } finally {
      setAcknowledgingId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
        Loading BedSide Monitor...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onSignIn={handleSignIn}
        signingIn={signingIn}
        error={authError}
      />
    );
  }

  const unacknowledgedCount = alerts.filter((a) => a.status === 'active').length;
  const caregiverName = user.displayName?.trim() || user.email?.split('@')[0] || 'Caregiver';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        caregiverName={caregiverName}
        patientName={patientDoc?.patientName ?? 'Demo Bed 01'}
        roomLabel={patientDoc?.roomLabel ?? 'Ward A · Bed 1'}
        activeAlertCount={unacknowledgedCount}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
        <div className="max-w-6xl mx-auto">
          {loadingPatient && !patientDoc ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              Setting up your secure caregiver workspace in Cloud Firestore...
            </div>
          ) : (
            <>
              {activeTab === 'monitor' && (
                <LiveMonitorView
                  patientName={patientDoc?.patientName ?? 'Demo Bed 01'}
                  roomLabel={patientDoc?.roomLabel ?? 'Ward A · Bed 1'}
                  deviceId={patientDoc?.deviceId ?? 'ESP32-BED-01'}
                  deviceMode={deviceMode}
                  snapshot={activeSnapshot}
                  limits={limits}
                  activeAlerts={activeAlerts}
                  simRunning={simRunning}
                  syncingCloud={syncingCloud}
                  lastSyncedMs={lastSyncedMs}
                  nowMs={nowMs}
                  offlineThresholdMs={DEVICE_OFFLINE_THRESHOLD_MS}
                  onToggleMode={(mode) => void handleToggleMode(mode)}
                  onToggleSimRunning={() => setSimRunning((prev) => !prev)}
                  onSyncNow={() => void syncSnapshotToCloud(activeSnapshot, true)}
                  onMarkRepositioned={(posture) => void handleMarkRepositioned(posture)}
                  onToggleMute={() => void handleToggleMute()}
                  onClearCriticalEvents={() => void handleClearCriticalEvents()}
                  onTriggerScenario={handleTriggerScenario}
                  onToggleSensorAttached={handleToggleSensorAttached}
                  onOpenLimits={() => setActiveTab('limits')}
                  onOpenAlerts={() => setActiveTab('history')}
                />
              )}

              {activeTab === 'history' && (
                <HistoryAlertsView
                  chartPoints={chartPoints}
                  alerts={alerts}
                  limits={limits}
                  acknowledgingId={acknowledgingId}
                  onAcknowledgeAlert={(alertId) => void handleAcknowledgeAlert(alertId)}
                />
              )}

              {activeTab === 'limits' && (
                <LimitsView
                  patientName={patientDoc?.patientName ?? 'Demo Bed 01'}
                  roomLabel={patientDoc?.roomLabel ?? 'Ward A · Bed 1'}
                  deviceId={patientDoc?.deviceId ?? 'ESP32-BED-01'}
                  limits={limits}
                  saving={savingLimits}
                  onSaveSettings={handleSaveSettings}
                />
              )}

              {activeTab === 'esp32' && <Esp32GuideView />}

              {activeTab === 'architecture' && <ArchitectureView />}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MonitorApp />
    </ErrorBoundary>
  );
}
