# Security Specification — BedSide Monitor Firestore Rules

## 1. Data Invariants
1. **Owner-Isolated Caregiver Workspaces**: Every `PatientBed`, `SensorReading`, and `PatientAlert` belongs to an authenticated, email-verified caregiver (`ownerId == request.auth.uid`).
2. **PII Isolation**: Caregiver email addresses are stored exclusively inside `/caregivers/{caregiverId}/private/contact` and can only be read or written by that caregiver (`request.auth.uid == caregiverId`).
3. **Strict Temporal Integrity**: All `createdAt`, `updatedAt`, `recordedAt`, `lastHeartbeatAt`, and `acknowledgedAt` timestamps must equal `request.time`.
4. **Immutable Ownership & Identifiers**: `ownerId`, `patientId`, `uid`, and `createdAt` can never change after creation.
5. **Terminal State Locking on Alerts**: Once an alert's `status` becomes `acknowledged`, it cannot be reverted or modified again.
6. **Honest Missing Data**: Nullable sensor readings (`null` when disconnected) are explicitly allowed so missing sensor values never masquerade as normal readings (`0`).
7. **Zero Shadow Fields**: Every `create` verifies exact `hasAll` and `hasOnly` keys; every `update` uses `affectedKeys().hasOnly(...)` inside named action branches wrapped by `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Malicious Payloads (All Must Return PERMISSION_DENIED)
1. **Spoofed Owner on Patient Create**: Creating `/patients/bed-1` with `ownerId: "victim-uid"` when signed in as `"attacker-uid"`.
2. **Self-Assigned Admin Role on Profile Create**: Creating `/caregivers/attacker-uid` with `role: "admin"` instead of `"caregiver"`.
3. **Shadow Field Injection on Patient Update**: Updating `/patients/bed-1` with an extra field `isVerified: true`.
4. **Cross-Caregiver PII Read**: Reading `/caregivers/victim-uid/private/contact` while signed in as `"attacker-uid"`.
5. **Unscoped List Scraping**: Querying `collection(db, "patients")` without `where("ownerId", "==", request.auth.uid)`.
6. **Forged Client Timestamp**: Creating a reading with `recordedAt` set to a past date instead of `serverTimestamp()`.
7. **Value Poisoning on Limits**: Updating `limits.hrMax` to `9999` or a string `"fast"`.
8. **ID Poisoning**: Creating `/patients/` with a 150-character document ID containing spaces or special symbols.
9. **Re-opening an Acknowledged Alert**: Updating an alert where `existing().status == "acknowledged"` back to `"active"`.
10. **Acknowledged-By Spoofing**: Acknowledging an alert with `acknowledgedByUid: "nurse-bob"` while signed in as `"attacker-uid"`.
11. **Orphaned Reading Create**: Creating `/patients/nonexistent-bed/readings/r1` where the parent patient document does not exist or belongs to another caregiver.
12. **Unverified Email Write**: Attempting any write when `request.auth.token.email_verified == false`.

## 3. Master Source of Truth
- `/caregivers/{caregiverId}` → Owned by `caregiverId` (`uid == caregiverId`).
- `/caregivers/{caregiverId}/private/{docId}` → Owned by `caregiverId` (`ownerId == caregiverId`).
- `/patients/{patientId}` → Owned by `ownerId`.
- `/patients/{patientId}/readings/{readingId}` → Parent `/patients/{patientId}` must exist and have `ownerId == request.auth.uid`; reading also carries immutable `ownerId` and `patientId`.
- `/patients/{patientId}/alerts/{alertId}` → Parent `/patients/{patientId}` must exist and have `ownerId == request.auth.uid`; alert also carries immutable `ownerId` and `patientId`.
