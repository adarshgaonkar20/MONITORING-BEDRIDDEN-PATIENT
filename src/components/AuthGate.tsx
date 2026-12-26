import { Activity, ShieldCheck, AlertTriangle, Cpu } from 'lucide-react';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  error: string | null;
}

export function AuthGate({ onSignIn, signingIn, error }: AuthGateProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean Top Bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            BedSide Monitor
          </span>
          <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap shrink-0">
            ESP32 · Firebase Auth · Cloud Firestore
          </span>
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Caregiver Sign In'}
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="text-xs font-medium text-slate-500">
              College IoT Prototype · Team of 5 Students · ESP32 + Web Dashboard
            </div>
            <h1 className="text-4xl lg:text-5xl font-semibold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Smart monitoring system for bedridden patients
            </h1>
            <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
              A secure, mobile-friendly caregiver console paired with complete Arduino IDE code for
              ESP32, MAX30102, DS18B20 temperature probe, MPU6050 posture sensor, bed moisture sensor,
              emergency button, and buzzer.
            </p>

            {/* Student Disclaimer */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 max-w-2xl">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-900 leading-relaxed">
                <span className="font-semibold">Student prototype — not a medical device.</span>{' '}
                Readings and alerts are for college demonstration and learning only. Never rely on
                this prototype for clinical diagnosis or patient safety.
              </p>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-800 max-w-2xl">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={signingIn}
                className="px-6 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
              </button>
              <span className="text-xs text-slate-500">
                Database access is restricted to authenticated, verified caregivers.
              </span>
            </div>
          </div>

          {/* Right Summary Panel */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">What is included inside</h2>
              <p className="text-sm text-slate-500 mt-1">
                Built across Stages 1 to 5 with no placeholders.
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="py-3.5 flex items-start gap-3">
                <Activity className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-medium text-slate-900">Live Dashboard & Simulator</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Heart rate, SpO2, temperature, posture, wetness, repositioning timer, and missing-sensor warnings.
                  </div>
                </div>
              </div>
              <div className="py-3.5 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-medium text-slate-900">Secure Caregiver Sync</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Editable alert limits, trend charts, and alert log with &ldquo;acknowledged by&rdquo; saved in Firestore.
                  </div>
                </div>
              </div>
              <div className="py-3.5 flex items-start gap-3">
                <Cpu className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-medium text-slate-900">ESP32 Code & Wiring Guide</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Downloadable per-sensor test sketches, full firmware, secrets.h template, pinout table, and team test plan.
                  </div>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              Hardware: ESP32 · MAX30102 · DS18B20 · MPU6050 · Moisture · Button · Buzzer
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
