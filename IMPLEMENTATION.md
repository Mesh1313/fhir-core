# Patient viewer web app: implementation plan

A web interface to view a patient and all of their data, with a short summary for each data structure. Built with Bun, Vite and React. See [INFRASTRUCTURE.md](INFRASTRUCTURE.md) for the FHIR server setup.

## Design (kept simple)

- **Location:** a `web/` folder with React + TypeScript. No backend; the browser talks to HAPI through Vite.
- **Requests:** Vite's dev proxy forwards `/fhir` to the FHIR server (`FHIR_URL`, default `http://127.0.0.1:8080/fhir`). This avoids CORS problems and the `localhost`/IPv6 issue.
- **Pages:** two views, switched with a query string (`?patient=<id>`). No router library.
- **Summaries:** plain rules in code, one function per resource type, plus a general fallback. No AI calls.
- **Types:** `@types/fhir` (`fhir4.*`).

## Phases

### Phase 0: Housekeeping
- [x] Make the URL in `scripts/summary.ts` configurable with `FHIR_URL` (default port 8080, where HAPI currently runs).
- [x] Replace `package-lock.json` with `bun install`. Run scripts with `bun scripts/summary.ts`; remove `tsx`.
- [x] Update INFRASTRUCTURE.md to use `bun`/`bunx` instead of `npm`/`npx`.

### Phase 1: Set up the app
- [x] `bun create vite web --template react-ts`
- [x] Add a `/fhir` dev proxy to `web/vite.config.ts`, targeting `FHIR_URL` (default `http://127.0.0.1:8080`).
- [x] Smoke test: the page loads `/fhir/metadata` and shows `software.name`.

**Done when:** `bun run dev` shows "HAPI FHIR Server".

### Test data (added after Phase 1)
- [x] Move the scripts to `scripts/`.
- [x] `scripts/seed.ts` (`bun run seed`) generates and loads 20 patients; bundles are saved to `fixtures/patients/`. With the original patient, the server holds 21.

### Phase 2: Data layer (`web/src/fhir.ts`)
- [x] `get<T>(path)` checks the `X-Powered-By: HAPI` header, so a wrong server on the port gives a clear error.
- [x] `listPatients()` calls `Patient?_count=100`.
- [x] `getEverything(id)` calls `Patient/{id}/$everything`, follows `link[rel=next]` (rewritten to a relative `/fhir/...` path) and groups resources by `resourceType`.

**Done when:** grouped counts for a seeded patient print correctly in the console.

### Phase 3: UI
- [x] Patient list: table of name, sex, birth date and ID; clicking a row opens the patient.
- [x] Patient page: header card with demographics, then one collapsible section per resource type.
- [x] Each section: compact table of the main fields and a "raw JSON" switch per resource.
- [x] Loading, empty and error states.

**Done when:** every patient on the server can be clicked through.

### Phase 4: Summaries (`web/src/summarize.ts`)
- [ ] `summarize(type, resources[]): string`
  - Condition: "3 conditions, 3 active: Hypertension, Type 2 diabetes mellitus…"
  - Observation: latest value per code, e.g. "Systolic BP 128 mmHg (2024-05-01), HbA1c 6.8%"
  - MedicationStatement: active medications and count
  - AllergyIntolerance: count and allergy names
  - DiagnosticReport: count, latest report name, date and status
  - Encounter: count, date range, and type and status of the most recent one
  - Fallback: "N resources" plus a few display names
- [ ] One summary line for the whole patient at the top of the page.

**Done when:** every section has a one-line summary above its table.

### Phase 5: Final touches and docs
- [ ] Add a "Web UI" section to INFRASTRUCTURE.md (`cd web && bun run dev`, port 5173, proxy).
- [ ] Optional root script: `"web": "bun --cwd web run dev"`.

## Notes from the data
- Resource types in the seeded data: Patient, Organization, Practitioner, PractitionerRole, Observation, Condition, Encounter, DiagnosticReport, AllergyIntolerance, MedicationStatement. There is no MedicationRequest. Not every patient has allergies or medications.
- Generated codes can lack `code.text` (conditions and observations do); display names fall back to `code.coding[0].display`, then the code. Medications use `medicationCodeableConcept`.
- Observations each hold a single `valueQuantity`. Systolic and diastolic pressure are separate observations, not one panel.
- Encounter statuses are random (including cancelled and planned), so show the status.
- `$everything` did not return PractitionerRole for the patients checked; fetch it separately if the UI should show it.

## Out of scope
- Editing resources, login, production build or hosting.
- AI-written summaries.
- Sharing summary code between `scripts/summary.ts` and the web app.
