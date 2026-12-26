import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { CheckCircle2, Download, Search, AlertTriangle } from 'lucide-react';
import {
  AlertLimits,
  LocalReadingPoint,
  PatientAlertDoc,
  formatTimestamp,
} from '../types/monitor';

interface HistoryAlertsViewProps {
  chartPoints: LocalReadingPoint[];
  alerts: PatientAlertDoc[];
  limits: AlertLimits;
  acknowledgingId: string | null;
  onAcknowledgeAlert: (alertId: string) => void;
}

export function HistoryAlertsView({
  chartPoints,
  alerts,
  limits,
  acknowledgingId,
  onAcknowledgeAlert,
}: HistoryAlertsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'acknowledged'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (statusFilter !== 'all' && alert.status !== statusFilter) return false;
      if (!q) return true;
      return (
        alert.title.toLowerCase().includes(q) ||
        alert.message.toLowerCase().includes(q) ||
        alert.alertType.toLowerCase().includes(q) ||
        (alert.acknowledgedByName ?? '').toLowerCase().includes(q)
      );
    });
  }, [alerts, statusFilter, searchQuery]);

  const exportAlertsCsv = () => {
    const headers = [
      'Created At',
      'Severity',
      'Type',
      'Title',
      'Reading',
      'Configured Limit',
      'Status',
      'Acknowledged By',
      'Acknowledged At',
    ];
    const rows = filteredAlerts.map((a) => [
      formatTimestamp(a.createdAt),
      a.severity,
      a.alertType,
      a.title,
      a.readingValue,
      a.limitText,
      a.status,
      a.acknowledgedByName ?? '',
      a.acknowledgedAt ? formatTimestamp(a.acknowledgedAt) : '',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bedside-monitor-alert-log.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">Cloud Firestore records · Bounded live window</div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            History Charts & Alert Log
          </h1>
        </div>
        <button
          type="button"
          onClick={exportAlertsCsv}
          disabled={filteredAlerts.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download Alert CSV
        </button>
      </div>

      {/* History Trend Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Heart Rate Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Heart Rate History (bpm)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Limit band: {limits.hrMin}–{limits.hrMax} bpm
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {chartPoints.length} samples
            </span>
          </div>
          <div className="h-60 w-full">
            {chartPoints.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 bg-slate-50 rounded-lg">
                No readings recorded yet. Start the simulator or connect ESP32.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={24} />
                  <YAxis domain={[40, 160]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine y={limits.hrMax} stroke="#dc2626" strokeDasharray="4 4" />
                  <ReferenceLine y={limits.hrMin} stroke="#d97706" strokeDasharray="4 4" />
                  <Area
                    type="monotone"
                    dataKey="heartRate"
                    name="Heart Rate (bpm)"
                    stroke="#0f172a"
                    fill="#e2e8f0"
                    strokeWidth={2}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* SpO2 Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">SpO2 History (%)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Minimum limit: {limits.spo2Min}%
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {chartPoints.length} samples
            </span>
          </div>
          <div className="h-60 w-full">
            {chartPoints.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 bg-slate-50 rounded-lg">
                No readings recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={24} />
                  <YAxis domain={[82, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine y={limits.spo2Min} stroke="#dc2626" strokeDasharray="4 4" />
                  <Area
                    type="monotone"
                    dataKey="spo2"
                    name="SpO2 (%)"
                    stroke="#0284c7"
                    fill="#e0f2fe"
                    strokeWidth={2}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Temperature Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 xl:col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Body Temperature History (°C)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Limit band: {limits.tempMin.toFixed(1)}–{limits.tempMax.toFixed(1)} °C (gaps appear honestly when sensor is detached)
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {chartPoints.length} samples
            </span>
          </div>
          <div className="h-56 w-full">
            {chartPoints.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 bg-slate-50 rounded-lg">
                No temperature readings recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={24} />
                  <YAxis domain={[34, 41]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine y={limits.tempMax} stroke="#dc2626" strokeDasharray="4 4" />
                  <ReferenceLine y={limits.tempMin} stroke="#d97706" strokeDasharray="4 4" />
                  <Area
                    type="monotone"
                    dataKey="temperatureC"
                    name="Temperature (°C)"
                    stroke="#0d9488"
                    fill="#ccfbf1"
                    strokeWidth={2}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Alert Log Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Alert Log</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Once acknowledged, alerts are permanently locked with caregiver name and server timestamp.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search alerts..."
                className="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20 w-48"
              />
            </div>

            <div className="flex items-center p-1 bg-slate-100 rounded-lg">
              {(['all', 'active', 'acknowledged'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No alerts match this filter yet. Trigger a scenario from the Live Monitor tab to test logging and acknowledgment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Alert</th>
                  <th className="py-3 px-4">Reading / Limit</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Acknowledged By</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAlerts.map((alert) => {
                  const isCritical = alert.severity === 'critical';
                  const isActive = alert.status === 'active';
                  return (
                    <tr key={alert.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatTimestamp(alert.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className={`font-semibold flex items-center gap-1.5 ${isCritical ? 'text-red-800' : 'text-amber-800'}`}>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{alert.title}</span>
                        </div>
                        <div className="text-slate-600 mt-0.5 leading-relaxed">{alert.message}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-900 font-medium">{alert.readingValue}</div>
                        <div className="text-slate-500">Limit: {alert.limitText}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isActive ? (
                          <span className={isCritical ? 'font-semibold text-red-700' : 'font-semibold text-amber-800'}>
                            Active ({alert.severity})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Acknowledged
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {alert.acknowledgedByName ? (
                          <div>
                            <div className="text-slate-900 font-medium">{alert.acknowledgedByName}</div>
                            <div className="font-mono tabular-nums text-slate-500">
                              {formatTimestamp(alert.acknowledgedAt)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {isActive ? (
                          <button
                            type="button"
                            onClick={() => onAcknowledgeAlert(alert.id)}
                            disabled={acknowledgingId === alert.id}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                          >
                            {acknowledgingId === alert.id ? 'Saving...' : 'Acknowledge'}
                          </button>
                        ) : (
                          <span className="text-slate-400">Locked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
