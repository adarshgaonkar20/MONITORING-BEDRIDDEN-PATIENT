import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Save } from 'lucide-react';
import { AlertLimits, DEFAULT_LIMITS, sanitizeId } from '../types/monitor';

interface LimitsViewProps {
  patientName: string;
  roomLabel: string;
  deviceId: string;
  limits: AlertLimits;
  saving: boolean;
  onSaveSettings: (payload: {
    patientName: string;
    roomLabel: string;
    deviceId: string;
    limits: AlertLimits;
  }) => Promise<boolean>;
}

export function LimitsView({
  patientName,
  roomLabel,
  deviceId,
  limits,
  saving,
  onSaveSettings,
}: LimitsViewProps) {
  const [name, setName] = useState(patientName);
  const [room, setRoom] = useState(roomLabel);
  const [devId, setDevId] = useState(deviceId);
  const [formLimits, setFormLimits] = useState<AlertLimits>(limits);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setName(patientName);
    setRoom(roomLabel);
    setDevId(deviceId);
    setFormLimits(limits);
  }, [patientName, roomLabel, deviceId, limits]);

  const updateNum = (field: keyof AlertLimits, raw: string) => {
    const parsed = Number(raw);
    setFormLimits((prev) => ({
      ...prev,
      [field]: Number.isFinite(parsed) ? parsed : 0,
    }));
    setSavedNotice(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    const trimmedName = name.trim().slice(0, 80);
    const trimmedRoom = room.trim().slice(0, 40);
    const safeDeviceId = sanitizeId(devId, deviceId);

    if (trimmedName.length < 1) {
      setError('Patient label cannot be empty.');
      return;
    }
    if (trimmedRoom.length < 1) {
      setError('Room label cannot be empty.');
      return;
    }
    if (formLimits.hrMin < 30 || formLimits.hrMin > 120 || formLimits.hrMax < 70 || formLimits.hrMax > 220 || formLimits.hrMin >= formLimits.hrMax) {
      setError('Heart rate limits must satisfy: 30 <= Min <= 120, 70 <= Max <= 220, and Min < Max.');
      return;
    }
    if (formLimits.spo2Min < 70 || formLimits.spo2Min > 99) {
      setError('SpO2 minimum must be between 70% and 99%.');
      return;
    }
    if (formLimits.tempMin < 33 || formLimits.tempMin > 37.5 || formLimits.tempMax < 36.5 || formLimits.tempMax > 42 || formLimits.tempMin >= formLimits.tempMax) {
      setError('Temperature limits must satisfy: 33 <= Min <= 37.5, 36.5 <= Max <= 42, and Min < Max.');
      return;
    }
    if (formLimits.wetnessThreshold < 10 || formLimits.wetnessThreshold > 95) {
      setError('Wetness threshold must be between 10% and 95%.');
      return;
    }
    if (formLimits.repositionMinutes < 1 || formLimits.repositionMinutes > 360) {
      setError('Repositioning reminder interval must be between 1 and 360 minutes.');
      return;
    }

    const ok = await onSaveSettings({
      patientName: trimmedName,
      roomLabel: trimmedRoom,
      deviceId: safeDeviceId,
      limits: formLimits,
    });
    if (ok) {
      setSavedNotice(true);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <div className="text-xs text-slate-500">Caregiver configuration · Saved to Firestore</div>
        <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
          Alert Limits & Bed Setup
        </h1>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="text-sm text-amber-900 leading-relaxed">
          In real care, alert limits should only be changed following a doctor&rsquo;s advice. These
          defaults are generic educational ranges for your student prototype.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Bed & ESP32 Identity</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">Patient Label</span>
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">Room / Bed Label</span>
              <input
                type="text"
                maxLength={40}
                value={room}
                onChange={(e) => {
                  setRoom(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">ESP32 Device ID</span>
              <input
                type="text"
                maxLength={48}
                value={devId}
                onChange={(e) => {
                  setDevId(e.target.value);
                  setSavedNotice(false);
                }}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Editable Alert Thresholds</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormLimits((prev) => ({ ...prev, repositionMinutes: 1 }));
                  setSavedNotice(false);
                }}
                className="px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-md hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Set 1-min Demo Timer
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormLimits(DEFAULT_LIMITS);
                  setSavedNotice(false);
                }}
                className="px-2.5 py-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-md hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">Heart Rate Min (bpm)</span>
              <input
                type="number"
                step="1"
                min="30"
                max="120"
                value={formLimits.hrMin}
                onChange={(e) => updateNum('hrMin', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">Heart Rate Max (bpm)</span>
              <input
                type="number"
                step="1"
                min="70"
                max="220"
                value={formLimits.hrMax}
                onChange={(e) => updateNum('hrMax', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">SpO2 Minimum (%)</span>
              <input
                type="number"
                step="1"
                min="70"
                max="99"
                value={formLimits.spo2Min}
                onChange={(e) => updateNum('spo2Min', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">Bed Wetness Threshold (%)</span>
              <input
                type="number"
                step="1"
                min="10"
                max="95"
                value={formLimits.wetnessThreshold}
                onChange={(e) => updateNum('wetnessThreshold', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">Body Temp Min (°C)</span>
              <input
                type="number"
                step="0.1"
                min="33"
                max="37.5"
                value={formLimits.tempMin}
                onChange={(e) => updateNum('tempMin', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-slate-700">Body Temp Max (°C)</span>
              <input
                type="number"
                step="0.1"
                min="36.5"
                max="42"
                value={formLimits.tempMax}
                onChange={(e) => updateNum('tempMax', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </label>

            <label className="space-y-1.5 block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">
                Repositioning Reminder Interval (minutes)
              </span>
              <input
                type="number"
                step="1"
                min="1"
                max="360"
                value={formLimits.repositionMinutes}
                onChange={(e) => updateNum('repositionMinutes', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              <span className="text-xs text-slate-500 block">
                Use 120 minutes for standard reminder demos, or 1 minute during live viva presentations.
              </span>
            </label>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Limits saved to Cloud Firestore. Active alert checks updated immediately.
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Limits'}
          </button>
        </div>
      </form>
    </div>
  );
}
