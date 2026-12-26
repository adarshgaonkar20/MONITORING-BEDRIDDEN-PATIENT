import { useState } from 'react';
import { Check, Copy, Download, AlertTriangle } from 'lucide-react';
import { CODE_ARTIFACTS, WIRING_TABLE } from '../lib/firmwareSnippets';

export function Esp32GuideView() {
  const [selectedId, setSelectedId] = useState<string>(CODE_ARTIFACTS[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selected = CODE_ARTIFACTS.find((item) => item.id === selectedId) ?? CODE_ARTIFACTS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selected.code);
      setCopiedId(selected.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownload = () => {
    const blob = new Blob([selected.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selected.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs text-slate-500">Arduino IDE · One sensor at a time → Combined firmware</div>
        <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
          ESP32 Code & Wiring Guide
        </h1>
      </div>

      {/* Security & Safety Note */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="text-sm text-amber-900 leading-relaxed">
          Always power MAX30102, MPU6050, DS18B20, and Moisture Sensor from <strong>3.3V</strong> (never
          5V on ESP32 GPIO pins). Keep Wi-Fi passwords and Firebase keys inside{' '}
          <code className="font-mono text-xs bg-amber-100 px-1 py-0.5 rounded">secrets.h</code> and
          add it to <code className="font-mono text-xs bg-amber-100 px-1 py-0.5 rounded">.gitignore</code>.
        </p>
      </div>

      {/* Clean SVG Wiring Diagram */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 overflow-x-auto">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Wiring Overview Diagram</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            MAX30102 and MPU6050 share the same I2C bus (GPIO 21 SDA, GPIO 22 SCL). DS18B20 needs a 4.7 kΩ pull-up resistor between GPIO 4 and 3.3V.
          </p>
        </div>

        <svg
          viewBox="0 0 880 300"
          className="w-full min-w-[640px] h-auto"
          role="img"
          aria-label="ESP32 wiring diagram showing MAX30102, MPU6050, DS18B20, moisture sensor, emergency button, and buzzer connections"
        >
          {/* Left Sensor Column */}
          <rect x="20" y="20" width="230" height="68" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="36" y="46" fontSize="13" fontWeight="600" fill="#0f172a">MAX30102 (HR & SpO2)</text>
          <text x="36" y="66" fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">3.3V · GND · SDA/SCL (0x57)</text>

          <rect x="20" y="114" width="230" height="68" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="36" y="140" fontSize="13" fontWeight="600" fill="#0f172a">MPU6050 (Posture & Fall)</text>
          <text x="36" y="160" fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">3.3V · GND · SDA/SCL (0x68)</text>

          <rect x="20" y="208" width="230" height="68" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="36" y="234" fontSize="13" fontWeight="600" fill="#0f172a">DS18B20 Temp Probe</text>
          <text x="36" y="254" fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">3.3V + 4.7kΩ pull-up · DQ</text>

          {/* Center ESP32 */}
          <rect x="340" y="34" width="200" height="232" rx="14" fill="#0f172a" stroke="#0f172a" strokeWidth="2" />
          <text x="440" y="68" textAnchor="middle" fontSize="15" fontWeight="700" fill="#ffffff">ESP32 DevKit</text>
          <text x="440" y="88" textAnchor="middle" fontSize="11" fill="#cbd5e1">Wi-Fi · 3.3V Logic</text>

          <text x="358" y="122" fontSize="11" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">GPIO 21 (SDA)</text>
          <text x="358" y="144" fontSize="11" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">GPIO 22 (SCL)</text>
          <text x="358" y="242" fontSize="11" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">GPIO 4 (1-Wire)</text>

          <text x="522" y="122" textAnchor="end" fontSize="11" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">GPIO 34 (ADC)</text>
          <text x="522" y="182" textAnchor="end" fontSize="11" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">GPIO 27 (BTN)</text>
          <text x="522" y="242" textAnchor="end" fontSize="11" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">GPIO 26 (BUZ)</text>

          {/* Right Sensor Column */}
          <rect x="630" y="20" width="230" height="68" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="646" y="46" fontSize="13" fontWeight="600" fill="#0f172a">Moisture Sensor (Bed)</text>
          <text x="646" y="66" fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">3.3V · GND · AO (Analog)</text>

          <rect x="630" y="114" width="230" height="68" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="646" y="140" fontSize="13" fontWeight="600" fill="#0f172a">Emergency Push Button</text>
          <text x="646" y="160" fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">INPUT_PULLUP · To GND</text>

          <rect x="630" y="208" width="230" height="68" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="646" y="234" fontSize="13" fontWeight="600" fill="#0f172a">Active Alert Buzzer</text>
          <text x="646" y="254" fontSize="11" fill="#475569" fontFamily="JetBrains Mono, monospace">(+) GPIO 26 · (–) GND</text>

          {/* Left Wires */}
          <path d="M250 54 L295 54 L295 118 L340 118" fill="none" stroke="#0284c7" strokeWidth="2" />
          <path d="M250 148 L295 148 L295 140 L340 140" fill="none" stroke="#0d9488" strokeWidth="2" />
          <path d="M250 242 L340 242" fill="none" stroke="#d97706" strokeWidth="2" />

          {/* Right Wires */}
          <path d="M540 118 L585 118 L585 54 L630 54" fill="none" stroke="#0284c7" strokeWidth="2" />
          <path d="M540 178 L585 178 L585 148 L630 148" fill="none" stroke="#dc2626" strokeWidth="2" />
          <path d="M540 238 L630 238" fill="none" stroke="#0f172a" strokeWidth="2" />
        </svg>
      </section>

      {/* Complete Pinout Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Pinout & Wiring Table</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Component</th>
                <th className="py-3 px-4">Sensor Pin</th>
                <th className="py-3 px-4">ESP32 Pin</th>
                <th className="py-3 px-4">Power</th>
                <th className="py-3 px-4">Important Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {WIRING_TABLE.map((row) => (
                <tr key={row.component}>
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">{row.component}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{row.sensorPin}</td>
                  <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{row.esp32Pin}</td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{row.voltage}</td>
                  <td className="py-3 px-4 text-slate-600">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Stage-by-Stage Arduino IDE Code Browser */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap gap-2">
          {CODE_ARTIFACTS.map((item) => {
            const active = item.id === selected.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.stage}: {item.filename}
              </button>
            );
          })}
        </div>

        <div className="p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="text-xs font-medium text-slate-500">{selected.stage} · Arduino IDE</div>
              <h3 className="text-lg font-semibold text-slate-900">{selected.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{selected.summary}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedId === selected.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Code
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download {selected.filename}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-slate-900">Required Arduino Libraries</div>
              <ul className="list-disc list-inside text-slate-600 space-y-1">
                {selected.libraries.map((lib) => (
                  <li key={lib}>{lib}</li>
                ))}
              </ul>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-slate-900">How to Test This Stage</div>
              <ol className="list-decimal list-inside text-slate-600 space-y-1">
                {selected.testSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          </div>

          <div className="bg-slate-950 text-slate-100 rounded-xl overflow-hidden border border-slate-800">
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-xs font-mono text-slate-300">
              {selected.filename}
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-[520px] overflow-y-auto">
              <code>{selected.code}</code>
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
