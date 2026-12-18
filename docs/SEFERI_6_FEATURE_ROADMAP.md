# SEFERÎ — 6 Feature Development Plan

Target branch: `diagnostic/full-quality-audit`
Base application: Expo SDK 58 / React Native / Firebase
Production branch: `master` (must remain untouched until explicit approval)

## Existing capabilities found during repository review

- **Company management:** `LiveMonitorScreen`, `FleetScreen`, and `ReportsScreen` already provide live fleet monitoring, vehicle/driver views, and company reporting. Extend these instead of creating a duplicate company panel.
- **Maintenance:** `VehicleScreen` already displays maintenance, inspection, and insurance due dates and lets a driver report a vehicle issue. The vehicle model already contains odometer and due-date fields. Build a real maintenance history/work-order flow on top of this.
- **Fuel and costs:** `TripRecord` already stores fuel litres, fuel cost, distance and carbon estimate; `ReportsScreen` already calculates fleet fuel costs and cost per kilometre. Extend with editable fuel-price records, per-vehicle trends and auditable cost breakdowns.
- **Navigation/location:** the app already has Expo Location, live location services and map components. A route assistant must distinguish live provider data from estimates and must not imply traffic/road data exists until a provider is connected.
- **Documents:** trip photos currently have a narrow Storage rule for driver-owned trip images. General company documents need a separate strict upload/read policy and metadata records; do not broaden the existing rule.
- **AI assistant:** an AI chat UI alone is not an assistant. Any real model integration must keep credentials off-device and go through a protected server-side endpoint. Do not ship a secret API key in the APK.

## Feature scope

### 1. Smart route assistant
- Route origin/destination and vehicle profile inputs.
- Route options, estimated distance/duration, rest/fuel stop suggestions.
- Show provider, data freshness and limitations; no fabricated live traffic.
- Driver safety: do not require interaction while the vehicle is moving.

### 2. Vehicle maintenance tracking
- Per-vehicle maintenance records: category, date, odometer, provider, cost, notes and next due date/km.
- Manager-created work orders and status tracking; driver issue reports.
- Reminders for due/overdue maintenance, inspection and insurance.
- Company-scoped reads/writes and immutable audit timestamps.

### 3. Advanced company dashboard
- Extend existing live fleet, driver, vehicle and reports screens.
- Company-wide operational KPIs, overdue maintenance, active trips, exceptions and cost trends.
- Respect manager/driver role boundaries; drivers must never receive company-wide data.

### 4. Digital document management
- Company-scoped document metadata and Storage objects.
- Categories: vehicle, driver, trip, delivery and company.
- Upload limits, MIME allowlist, ownership/role checks, download authorization and retention rules.
- Keep trip-photo permissions separate from general documents.

### 5. Fuel and cost analysis
- Fuel entries linked to vehicle, trip and company; litres, unit price, total, odometer and receipt.
- Reconcile trip estimates with recorded refuelling; clearly label estimates.
- Vehicle/driver/period comparisons and cost-per-km trends.
- Validate all writes and preserve source records for audit.

### 6. SEFERÎ AI assistant
- Natural-language questions over data the signed-in user is authorized to see.
- Driver answers limited to their own vehicle/trips; manager answers scoped to their company.
- Server-side model proxy, rate limits, safe data minimization and no client-side API secrets.
- Clearly label generated suggestions and cite the underlying SEFERÎ records where possible.

## Implementation order

1. Extend existing maintenance and company dashboard models/screens without duplicating current functionality.
2. Add fuel-entry records and connect them to the existing reports.
3. Build the document metadata/storage flow with separate strict Firestore and Storage rules; test in emulators before any deployment.
4. Add route planning behind a provider abstraction and disclose whether results are live or estimates.
5. Add the AI assistant only after a protected server-side endpoint and authorization checks exist.
6. Run TypeScript, lint, Expo Doctor, Android bundle/build and targeted authorization tests after each milestone.

## Non-negotiable safeguards

- Preserve current architecture and all existing features.
- Do not reset, rewrite, or delete project files to make implementation easier.
- Do not weaken Firestore or Storage rules.
- Do not deploy Firebase rules or production services without explicit approval.
- Keep demo data isolated from real Firebase data.
- Work on this diagnostic branch; do not merge into `master` without explicit approval.
- A successful APK build is not proof of real-device, Firebase, route-provider or AI functionality.

## Current implementation status (2026-12-16)

- **Maintenance — initial workflow implemented:** driver issue reports, company maintenance list, manager status transitions, company-scoped Firestore rules, and stricter field validation. Reminder scheduling and full maintenance cost/provider history remain open.
- **Fuel and costs — initial reporting flow implemented:** separate company fuel entries, vehicle/litre/unit-price/odometer fields, period totals, per-vehicle actual cost breakdown, and report sharing. Receipt attachments, driver-side entry UI, fuel-efficiency trends across odometer readings, and emulator tests remain open. Sefer estimates remain separate from actual fuel receipts.
- **Company dashboard — initial KPI extension implemented:** live monitor now summarizes fleet vehicles, assigned trips, upcoming maintenance/document deadlines and trip count. More trend/exception drilldowns remain open.
- **Digital documents — secure foundation and read screen implemented:** metadata service, upload service, separate Storage path/rules, company/role access and document viewer. The device file-picker/upload UI is not yet integrated; emulator permission tests are required before release.
- **Smart route assistant — first usable navigation flow implemented:** assigned route prefill and Google Maps handoff. Live route alternatives, traffic provider integration and verified rest/fuel-stop suggestions remain open; SEFERÎ does not claim to supply live traffic.
- **AI assistant — secure client boundary started:** Firebase ID token is sent to a configurable server proxy; no model secret is included in the APK. The server endpoint, token verification, company/driver data scoping, rate limiting and model integration are not deployed, so AI responses are not active yet.

## CI validation update (2026-12-17)

The latest PR validation for head commit `8722755e493dd51d77a1be5c89360afd66d34607` completed successfully:
- TypeScript: passed (`npx tsc --noEmit`).
- ESLint: passed with 0 errors and 29 existing warnings.
- Expo Doctor: 20/20 checks passed.
- Android JS export/bundle: passed (2,008 modules).
- Android Gradle debug APK: built successfully.
- APK artifact: 106,887,189 bytes; artifact ID `17050641684`.

This is static/build validation only. No Firebase emulator authorization suite or automated application test suite is present in the repository tree. No physical-device launch, sign-in, upload/download, live GPS, route-provider or AI-server end-to-end test has been completed. Firebase rules remain un-deployed and PR #2 remains open/draft.
