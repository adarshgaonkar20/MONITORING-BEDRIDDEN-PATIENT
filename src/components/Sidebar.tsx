import {
  Activity,
  BarChart3,
  SlidersHorizontal,
  Cpu,
  Network,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';

export type NavTab = 'monitor' | 'history' | 'limits' | 'esp32' | 'architecture';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  caregiverName: string;
  patientName: string;
  roomLabel: string;
  activeAlertCount: number;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Activity }[] = [
  { id: 'monitor', label: 'Live Monitor', icon: Activity },
  { id: 'history', label: 'History & Alerts', icon: BarChart3 },
  { id: 'limits', label: 'Alert Limits', icon: SlidersHorizontal },
  { id: 'esp32', label: 'ESP32 Code & Wiring', icon: Cpu },
  { id: 'architecture', label: 'Architecture & Plan', icon: Network },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  caregiverName,
  patientName,
  roomLabel,
  activeAlertCount,
  onSignOut,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
        <div>
          <div className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            BedSide Monitor
          </div>
          <div className="text-xs text-slate-500 mt-0.5 truncate max-w-[180px]">
            {patientName} · {roomLabel}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'history' && activeAlertCount > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded ${
                    active ? 'bg-red-500 text-white' : 'text-red-700 bg-red-50'
                  }`}
                >
                  {activeAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3">
        <div className="text-xs text-slate-500 leading-relaxed">
          Student prototype · Not a medical device
        </div>
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 truncate">{caregiverName}</div>
            <div className="text-xs text-slate-500">Signed-in caregiver</div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header (compact, stays well below 15% viewport height) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="p-2 -ml-2 text-slate-700 hover:text-slate-900 rounded-lg cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="text-sm font-semibold text-slate-900 whitespace-nowrap truncate">
          BedSide Monitor
        </span>
        <button
          type="button"
          onClick={() => handleSelect('history')}
          className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {activeAlertCount > 0 ? `${activeAlertCount} alerts` : '0 alerts'}
        </button>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-50">{navContent}</aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{navContent}</aside>
    </>
  );
}
