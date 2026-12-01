# fhir_core

A local FHIR R4 playground: a HAPI FHIR server in Docker, scripts to generate and load synthetic patients, and a React web app to browse a patient and all of their data.

All data is synthetic (generated with [`fhir-test-data`](https://dnlbox.github.io/fhir-test-data/)). No real patient data is involved.

```
 web/ (React, Vite dev server :5173) ──/fhir proxy──┐
 scripts/ (Bun) ─────────────────────────────────────┤
                                                     ▼
                                  HAPI FHIR server (Docker, FHIR_URL)
                                                     │
                                          H2 or PostgreSQL
```

## Requirements

- Docker Desktop
- [Bun](https://bun.sh) 1.3+
- Node.js 20.19+ or 22.12+ (used by the Vite dev server)

## Quick start

```bash
# 1. Start the FHIR server (allow ~1 minute to boot)
docker run -d --name hapi -p 8080:8080 hapiproject/hapi:latest
curl -s http://127.0.0.1:8080/fhir/metadata | jq '.software.name'   # "HAPI FHIR Server"

# 2. Install dependencies and load 20 synthetic patients
bun install
bun run seed

# 3. Run the web app
cd web
bun install
bun run dev          # http://localhost:5173
# (or, from the repo root after the install: bun run web)
```

Everything defaults to `http://127.0.0.1:8080/fhir`. If the server runs elsewhere, set `FHIR_URL` (it includes the `/fhir` path):

```bash
export FHIR_URL=http://127.0.0.1:8090/fhir
```

Use `127.0.0.1` rather than `localhost`, and make sure nothing else uses the port. See "Port and `localhost` gotcha" in [INFRASTRUCTURE.md](INFRASTRUCTURE.md) for why.

## Project layout

| Path | What it holds |
|---|---|
| `web/` | Patient viewer: React + TypeScript on Vite. Talks to HAPI through Vite's `/fhir` dev proxy, so there is no backend and no CORS setup. |
| `web/src/fhir.ts` | Data layer: `get`, `listPatients`, `getEverything` (follows `$everything` paging, groups resources by type). |
| `web/src/summarize.ts` | Rule-based one-line summaries per resource type (`summarize`) and for the whole patient (`summarizePatient`). |
| `scripts/seed.ts` | `bun run seed [count]`: generates patients (default 20), saves them to `fixtures/patients/` and loads them. Fixed seeds, so reruns update the same patients. |
| `scripts/toTransaction.ts` | Turns a generated bundle into a transaction that PUTs each resource at its own id, so references stay valid. |
| `scripts/summary.ts` | `bun scripts/summary.ts <patient-id>`: prints a short text summary of a patient. |
| `fixtures/` | Generated bundles, ready to load with `curl` or rerun through the server. |
| [INFRASTRUCTURE.md](INFRASTRUCTURE.md) | Server setup in detail: H2 vs PostgreSQL, loading data by hand, day-to-day commands, troubleshooting. |
| [IMPLEMENTATION.md](IMPLEMENTATION.md) | Plan and progress for the web app. |

## Useful commands

| Task | Command |
|---|---|
| Count patients | `curl -s "http://127.0.0.1:8080/fhir/Patient?_summary=count" \| jq .total` |
| List patient ids | `curl -s "http://127.0.0.1:8080/fhir/Patient?_count=100" \| jq -r '.entry[].resource.id'` |
| Whole patient record | `curl -s "http://127.0.0.1:8080/fhir/Patient/$ID/\$everything"` |
| Text summary | `bun scripts/summary.ts $ID` |
| Run the web app | `bun run web` |
| Type-check the web app | `cd web && bunx tsc -b` |
| Lint the web app | `cd web && bun run lint` |

## Status

All planned phases (0 to 5) are done: server setup, test data, data layer, UI, summaries, and docs. The web app has a patient list, and a patient page with a one-line patient summary, then one section per resource type with a one-line summary, a table and the raw JSON of each resource. See [IMPLEMENTATION.md](IMPLEMENTATION.md) and the "Web UI" section of [INFRASTRUCTURE.md](INFRASTRUCTURE.md).
