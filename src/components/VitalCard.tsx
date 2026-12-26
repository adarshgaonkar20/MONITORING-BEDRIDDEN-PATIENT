import { AlertTriangle, CheckCircle2, WifiOff, Unplug } from 'lucide-react';

export type VitalState = 'normal' | 'warning' | 'critical' | 'detached' | 'offline';

interface VitalCardProps {
  label: string;
  sensorName: string;
  value: string;
  unit?: string;
  limitText: string;
  state: VitalState;
  statusText: string;
  helperText?: string;
}

const STATE_STYLES: Record<VitalState, { card: string; text: string; icon: typeof CheckCircle2 }> = {
  normal: {
    card: 'bg-white border-slate-200',
    text: 'text-emerald-700',
    icon: CheckCircle2,
  },
  warning: {
    card: 'bg-amber-50/70 border-amber-300',
    text: 'text-amber-800',
    icon: AlertTriangle,
  },
  critical: {
    card: 'bg-red-50/80 border-red-300',
    text: 'text-red-800',
    icon: AlertTriangle,
  },
  detached: {
    card: 'bg-amber-50/60 border-amber-300',
    text: 'text-amber-900',
    icon: Unplug,
  },
  offline: {
    card: 'bg-slate-100 border-slate-300',
    text: 'text-slate-700',
    icon: WifiOff,
  },
};

export function VitalCard({
  label,
  sensorName,
  value,
  unit,
  limitText,
  state,
  statusText,
  helperText,
}: VitalCardProps) {
  const style = STATE_STYLES[state];
  const StatusIcon = style.icon;

  return (
    <div className={`border rounded-xl p-5 flex flex-col justify-between gap-4 ${style.card}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-slate-900">{label}</div>
          <div className="text-xs text-slate-500 mt-0.5">{sensorName}</div>
        </div>
        <div className={`flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${style.text}`}>
          <StatusIcon className="w-4 h-4 shrink-0" />
          <span>{statusText}</span>
        </div>
      </div>

      <div className="flex items-baseline gap-1.5">
        <span
          className={`font-mono tabular-nums tracking-tight font-semibold ${
            state === 'detached' || state === 'offline'
              ? 'text-xl text-slate-600'
              : 'text-3xl text-slate-900'
          }`}
        >
          {value}
        </span>
        {unit && state !== 'detached' && state !== 'offline' && (
          <span className="text-sm font-medium text-slate-500">{unit}</span>
        )}
      </div>

      <div className="pt-3 border-t border-slate-200/70 space-y-1">
        <div className="text-xs text-slate-600">
          Limit: <span className="font-mono tabular-nums text-slate-900">{limitText}</span>
        </div>
        {helperText && <div className="text-xs text-slate-600 leading-relaxed">{helperText}</div>}
      </div>
    </div>
  );
}
