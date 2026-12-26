import { FOLDER_STRUCTURE, TEAM_ROLES, TEST_CHECKLIST } from '../lib/firmwareSnippets';

export function ArchitectureView() {
  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs text-slate-500">System architecture · Database design · Team workflow</div>
        <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
          Architecture & Testing Plan
        </h1>
      </div>

      {/* End-to-End Architecture Diagram */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 overflow-x-auto">
        <div>
          <h2 className="text-base font-semibold text-slate-900">End-to-End System Architecture</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Plain-English flow from bedside sensors through Firebase to the caregiver web dashboard.
          </p>
        </div>

        <svg
          viewBox="0 0 880 210"
          className="w-full min-w-[640px] h-auto"
          role="img"
          aria-label="System architecture diagram connecting sensors to ESP32 to Firebase Auth and Cloud Firestore to Web Dashboard"
        >
          {/* Box 1: Sensors */}
          <rect x="16" y="30" width="180" height="150" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="106" y="58" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0f172a">Bedside Sensors</text>
          <text x="106" y="84" textAnchor="middle" fontSize="11" fill="#475569">MAX30102 (HR / SpO2)</text>
          <text x="106" y="104" textAnchor="middle" fontSize="11" fill="#475569">DS18B20 (Temp)</text>
          <text x="106" y="124" textAnchor="middle" fontSize="11" fill="#475569">MPU6050 (Posture/Fall)</text>
          <text x="106" y="144" textAnchor="middle" fontSize="11" fill="#475569">Moisture + Push Button</text>
          <text x="106" y="164" textAnchor="middle" fontSize="11" fill="#475569">Local Active Buzzer</text>

          {/* Arrow 1 -> 2 */}
          <line x1="196" y1="105" x2="236" y2="105" stroke="#0f172a" strokeWidth="2" />
          <polygon points="236,100 246,105 236,110" fill="#0f172a" />

          {/* Box 2: ESP32 */}
          <rect x="246" y="45" width="170" height="120" rx="10" fill="#0f172a" />
          <text x="331" y="78" textAnchor="middle" fontSize="13" fontWeight="600" fill="#ffffff">ESP32 Node</text>
          <text x="331" y="102" textAnchor="middle" fontSize="11" fill="#cbd5e1">Reads & checks wires</text>
          <text x="331" y="122" textAnchor="middle" fontSize="11" fill="#cbd5e1">Sounds buzzer instantly</text>
          <text x="331" y="142" textAnchor="middle" fontSize="11" fill="#cbd5e1">HTTPS PATCH every 10s</text>

          {/* Arrow 2 -> 3 */}
          <line x1="416" y1="105" x2="456" y2="105" stroke="#0f172a" strokeWidth="2" />
          <polygon points="456,100 466,105 456,110" fill="#0f172a" />

          {/* Box 3: Firebase */}
          <rect x="466" y="30" width="185" height="150" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="558" y="58" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0f172a">Firebase Backend</text>
          <text x="558" y="84" textAnchor="middle" fontSize="11" fill="#475569">Firebase Authentication</text>
          <text x="558" y="104" textAnchor="middle" fontSize="11" fill="#475569">Cloud Firestore Database</text>
          <text x="558" y="124" textAnchor="middle" fontSize="11" fill="#475569">Owner-only security rules</text>
          <text x="558" y="144" textAnchor="middle" fontSize="11" fill="#475569">Server timestamps</text>
          <text x="558" y="164" textAnchor="middle" fontSize="11" fill="#475569">Isolated PII email doc</text>

          {/* Arrow 3 -> 4 */}
          <line x1="651" y1="105" x2="691" y2="105" stroke="#0f172a" strokeWidth="2" />
          <polygon points="691,100 701,105 691,110" fill="#0f172a" />

          {/* Box 4: Dashboard */}
          <rect x="701" y="45" width="163" height="120" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="782" y="78" textAnchor="middle" fontSize="13" fontWeight="600" fill="#0f172a">Web Dashboard</text>
          <text x="782" y="102" textAnchor="middle" fontSize="11" fill="#475569">Live vitals & warnings</text>
          <text x="782" y="122" textAnchor="middle" fontSize="11" fill="#475569">History charts & log</text>
          <text x="782" y="142" textAnchor="middle" fontSize="11" fill="#475569">Mobile-friendly UI</text>
        </svg>
      </section>

      {/* Firestore Database Design */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Firestore Database Design</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Secured with owner-only rules in <code className="font-mono">firestore.rules</code>. Unauthenticated reads and writes are completely blocked.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Collection Path</th>
                <th className="py-3 px-4">Purpose</th>
                <th className="py-3 px-4">Key Fields</th>
                <th className="py-3 px-4">Security Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">/caregivers/{'{uid}'}</td>
                <td className="py-3 px-4 text-slate-600">Non-PII caregiver profile</td>
                <td className="py-3 px-4 font-mono text-slate-600">uid, displayName, role</td>
                <td className="py-3 px-4 text-slate-600">Owner only (verified email)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">/caregivers/{'{uid}'}/private/contact</td>
                <td className="py-3 px-4 text-slate-600">Isolated caregiver email (PII)</td>
                <td className="py-3 px-4 font-mono text-slate-600">ownerId, email, updatedAt</td>
                <td className="py-3 px-4 text-slate-600">Owner get/write only; no list</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">/patients/{'{patientId}'}</td>
                <td className="py-3 px-4 text-slate-600">Live reading snapshot & editable limits</td>
                <td className="py-3 px-4 font-mono text-slate-600">ownerId, deviceMode, current*, sensorAttached, limits, lastHeartbeatAt</td>
                <td className="py-3 px-4 text-slate-600">Owner only; nullable sensor values allowed</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">/patients/{'{id}'}/readings/{'{rid}'}</td>
                <td className="py-3 px-4 text-slate-600">Time-series history for charts</td>
                <td className="py-3 px-4 font-mono text-slate-600">heartRate, spo2, temperatureC, wetness, posture, recordedAt</td>
                <td className="py-3 px-4 text-slate-600">Append-only; immutable after create</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">/patients/{'{id}'}/alerts/{'{aid}'}</td>
                <td className="py-3 px-4 text-slate-600">Alert log with acknowledgment</td>
                <td className="py-3 px-4 font-mono text-slate-600">alertType, severity, status, acknowledgedByName, acknowledgedAt</td>
                <td className="py-3 px-4 text-slate-600">Locks permanently once acknowledged</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Folder Structure & 5-Student Team Split */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Recommended Folder Structure</h2>
          <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-xs font-mono leading-relaxed overflow-x-auto">
            <code>{FOLDER_STRUCTURE}</code>
          </pre>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">5-Student Team Division</h2>
          <div className="divide-y divide-slate-100">
            {TEAM_ROLES.map((item) => (
              <div key={item.member} className="py-3 space-y-0.5">
                <div className="text-sm font-semibold text-slate-900">{item.member}</div>
                <div className="text-xs text-slate-600 leading-relaxed">{item.responsibility}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Stage 5 Testing Plan */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Stage 5: Viva & Prototype Test Checklist</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Run all 8 tests before presenting to your college evaluators.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Test Case</th>
                <th className="py-3 px-4">What to Do</th>
                <th className="py-3 px-4">Expected Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {TEST_CHECKLIST.map((row) => (
                <tr key={row.test}>
                  <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{row.test}</td>
                  <td className="py-3 px-4 text-slate-600">{row.steps}</td>
                  <td className="py-3 px-4 text-slate-700">{row.expected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
