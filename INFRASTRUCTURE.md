# fhir_core — Local Infrastructure

This project needs a running **FHIR server** with a **database** behind it. Everything runs locally in Docker; no real patient data is involved.

```
 Web app (web/, Vite :5173) ──/fhir proxy──┐
 TypeScript scripts (scripts/) ────────────┤
        │  HTTP (FHIR REST API, JSON)      │
        ▼  ◄───────────────────────────────┘
 HAPI FHIR server  ── Docker container, port 8080 inside
        │  JDBC
        ▼
 Database  ── H2 (default, inside the container) or PostgreSQL (recommended)
```

---

## 1. Components

| Component | What it is | Why it's needed |
|---|---|---|
| **HAPI FHIR JPA Server** (`hapiproject/hapi`) | Open-source Java FHIR R4 server | Stores resources, runs searches, handles transactions, `$everything`, etc. |
| **Database** | H2 (embedded) or PostgreSQL | Where HAPI persists resources and search indexes |
| **Docker Desktop** | Container runtime | Runs the server (and database) |
| **Bun** | TypeScript runtime and package manager | Runs the project's scripts (`bun scripts/summary.ts <id>`) and the web app |
| **curl + jq** | CLI tools | Loading bundles and inspecting responses |

### Prerequisites
- Docker Desktop running
- Bun 1.3+ (tested on 1.3.1)
- Node.js 20.19+ or 22.12+ for the Vite dev server (tested on v24)
- `package.json` has `"type": "module"` (required for top-level `await`):
  ```bash
  bun pm pkg set type=module
  bun install
  ```

---

## 2. The database

### Option A — Default H2 (quick start)
`hapiproject/hapi` ships with an embedded **H2** database stored **inside the container**.

- ✅ Zero setup
- ⚠️ Data survives `docker stop` / `docker start`, but is **lost when the container is removed** (`docker rm`) or recreated
- ⚠️ Not what production uses

Fine for experiments — you can always reload fixtures.

### Option B — PostgreSQL (recommended)
Closer to real deployments, persists across container rebuilds, and you can inspect HAPI's tables with any SQL client.

`docker-compose.yml`:
```yaml
services:
  hapi:
    image: hapiproject/hapi:latest
    container_name: hapi
    ports:
      - "8090:8080"
    environment:
      spring.datasource.url: jdbc:postgresql://hapi-db:5432/hapi
      spring.datasource.username: hapi
      spring.datasource.password: hapi
      spring.datasource.driverClassName: org.postgresql.Driver
      spring.jpa.properties.hibernate.dialect: ca.uhn.fhir.jpa.model.dialect.HapiFhirPostgresDialect
    depends_on:
      - hapi-db

  hapi-db:
    image: postgres:16
    container_name: hapi-db
    environment:
      POSTGRES_DB: hapi
      POSTGRES_USER: hapi
      POSTGRES_PASSWORD: hapi
    ports:
      - "5433:5432"   # 5433 to avoid clashing with other local Postgres instances
    volumes:
      - hapi-pgdata:/var/lib/postgresql/data

volumes:
  hapi-pgdata:
```

```bash
docker compose up -d
docker compose logs -f hapi    # wait for "Started Application"
```

> This is a separate Postgres from any Supabase stack you may have running (Supabase uses port 54322). Keep them separate.

---

## 3. The FHIR server

### Start (H2 version)
```bash
docker run -d --name hapi -p 8090:8080 hapiproject/hapi:latest
```

### Base URL
```
http://127.0.0.1:8090/fhir
```

`summary.ts` and the web app default to `http://127.0.0.1:8080/fhir`. If your server is on another port, set `FHIR_URL`:
```bash
FHIR_URL=http://127.0.0.1:8090/fhir bun scripts/summary.ts <patient-id>
```

### Verify it's up (allow ~1 minute after start)
```bash
curl -s http://127.0.0.1:8090/fhir/metadata | jq '.software'
# → { "name": "HAPI FHIR Server", ... }
```
HAPI's own built-in test UI is at `http://127.0.0.1:8090/` (not the project's web app; see section 5).

### ⚠️ Port and `localhost` gotcha (learned the hard way)
A local **Node dev server was also listening on 8080** (IPv6 `localhost`). On macOS `localhost` resolves to `::1` first, so requests went to Node and returned a bare `404` with `Keep-Alive: timeout=5` headers.

Rules:
- Run HAPI on **8090** (or any free port), not 8080
- Prefer **`127.0.0.1`** over `localhost` in URLs
- Check for conflicts with `lsof -i :<port>`
- A genuine HAPI response always has the header `X-Powered-By: HAPI FHIR ...`

---

## 4. Loading data

### Seed 20 patients
```bash
bun run seed                     # or: bun scripts/seed.ts 5
```
Generates synthetic patients (each with conditions, observations, encounters and a diagnostic report, plus whatever allergies or medications the generator adds), saves the bundles to `fixtures/patients/` and loads them. Seeds are fixed, so rerunning updates the same patients instead of adding new ones. Uses `FHIR_URL` if set.

### Load a single bundle by hand

Fixtures are generated with [`fhir-test-data`](https://dnlbox.github.io/fhir-test-data/) and live in `fixtures/`. Each bundle = **one patient** plus their Practitioner, Organization and clinical resources.

```bash
# Generate (different seed = different patient)
bunx fhir-test-data generate bundle --locale us --seed 1 --output ./fixtures/

# Convert to a transaction that PUTs each resource at its own id
bun scripts/toTransaction.ts   # fixtures/Bundle-001.json -> Bundle-001.tx.json

# Load
curl -i -X POST http://127.0.0.1:8090/fhir \
  -H "Content-Type: application/fhir+json" \
  -d @fixtures/Bundle-001.tx.json
```

**Why PUT, not POST:** fixtures reference each other by fixed IDs (e.g. `Organization/00000000-...`). With POST, HAPI assigns new IDs and references break (`HAPI-1094 ... not found`). PUT keeps the IDs and makes reloading idempotent.

---

## 5. Web UI

A React + TypeScript patient viewer in `web/`, served by the Vite dev server. There is no backend.

### Start
```bash
cd web && bun install            # first time only
bun run web                      # from the repo root; same as: cd web && bun run dev
```
Open `http://localhost:5173`.

### How it reaches the FHIR server
Vite's dev proxy (`web/vite.config.ts`) forwards every `/fhir/*` request to the origin of `FHIR_URL` (default `http://127.0.0.1:8080/fhir`). The browser only talks to Vite, so HAPI needs no CORS setup.

For the 8090 setup used in this document:
```bash
FHIR_URL=http://127.0.0.1:8090/fhir bun run web
```
`FHIR_URL` is read when the dev server starts, so restart it after changing the variable.

Check the proxy: `curl -s http://localhost:5173/fhir/metadata | jq .software.name` → `"HAPI FHIR Server"`.

### What it shows
- Patient list: name, sex, birth date and ID. Click a row to open the patient.
- Patient page (`?patient=<id>`): a one-line patient summary and demographics, then one collapsible section per resource type, each with a one-line summary, a table of the main fields and a raw JSON switch.

The data layer rejects responses without the `X-Powered-By: HAPI` header, so if another app answers on the port you get a clear error instead of broken pages.

---

## 6. Day-to-day commands

| Task | Command |
|---|---|
| Is it running? | `docker ps` |
| Stop / start | `docker stop hapi` / `docker start hapi` |
| Logs | `docker logs -f hapi` |
| Wipe and start fresh (H2) | `docker rm -f hapi` then re-run `docker run ...` |
| List patient IDs | `curl -s "http://127.0.0.1:8090/fhir/Patient?_count=100" \| jq -r '.entry[].resource.id'` |
| Count patients | `curl -s "http://127.0.0.1:8090/fhir/Patient?_summary=count" \| jq .total` |
| Whole patient record | `curl -s "http://127.0.0.1:8090/fhir/Patient/$ID/\$everything"` |
| Run summary client | `bun scripts/summary.ts <patient-id>` |
| Run web UI | `bun run web` (http://localhost:5173) |

---

## 7. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `404`, empty body, no `X-Powered-By: HAPI` | Another app on the port | Use `127.0.0.1`, move HAPI to 8090, check `lsof -i :<port>` |
| `curl: Failed to open fixtures/...` | File doesn't exist / wrong folder | `pwd`, `ls fixtures`, run `scripts/toTransaction.ts` first |
| `HAPI-1094 ... not found` | POST transaction with fixed-ID references | Use `scripts/toTransaction.ts`, which uses PUT |
| `jq: parse error: Invalid numeric literal` | Response was HTML (e.g. literal `<id>` in URL) | Substitute a real ID; inspect with `\| head -c 500` |
| `Top-level await is currently not supported with the "cjs" output format` | Project is CommonJS | `bun pm pkg set type=module` |
| Server unreachable right after start | HAPI still booting | Wait ~1 min, watch `docker logs -f hapi` |
| Web UI shows a "not a HAPI server" or proxy error | `FHIR_URL` points at the wrong port, or HAPI is down | Check `FHIR_URL` and `docker ps`, then restart `bun run web` |
