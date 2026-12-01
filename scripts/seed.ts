// Generate synthetic patients and load them into the FHIR server.
// Usage: bun scripts/seed.ts [count]   (default 20; FHIR_URL overrides the server)
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toTransaction } from "./toTransaction.ts";

const BASE = process.env.FHIR_URL ?? "http://127.0.0.1:8080/fhir";
const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "fixtures", "patients");
// Low seeds reuse ids found in fixtures/Bundle-001.json, which would overwrite that patient's data.
const FIRST_SEED = 101;

// Added on top of the generator's bundle, which has no encounters or reports.
const EXTRAS = [
  { type: "condition", count: 2 },
  { type: "observation", count: 3 },
  { type: "encounter", count: 2 },
  { type: "diagnostic-report", count: 1 },
];

const count = Number(process.argv[2] ?? 20);
if (!Number.isInteger(count) || count < 1) throw new Error("count must be a positive integer");

/** Run the generator CLI and return the resources it wrote. */
function generate(type: string, seed: number, extraArgs: string[] = []): any[] {
  const dir = mkdtempSync(join(tmpdir(), "fhir-seed-"));
  try {
    const run = Bun.spawnSync(
      ["bunx", "fhir-test-data", "generate", type, "--locale", "us", "--seed", String(seed), "--output", dir, ...extraArgs],
      { cwd: ROOT },
    );
    if (run.exitCode !== 0) throw new Error(`generate ${type} failed: ${run.stderr}`);
    return readdirSync(dir).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function buildPatient(seed: number): fhir4.Bundle {
  const [bundle] = generate("bundle", seed) as fhir4.Bundle[];
  const patient = bundle.entry!.find((e) => e.resource?.resourceType === "Patient")!.resource!;
  const subject = JSON.stringify({ subject: { reference: `Patient/${patient.id}` } });

  EXTRAS.forEach(({ type, count }, i) => {
    // A separate seed range per type keeps ids from colliding.
    const resources = generate(type, seed + 1000 * (i + 1), ["--count", String(count), "--overrides", subject]);
    bundle.entry!.push(...resources.map((resource) => ({ resource })));
  });
  return toTransaction(bundle);
}

// Build everything before loading, so a duplicate id stops the run before the server is touched.
const bundles: fhir4.Bundle[] = [];
const seen = new Set<string>();
for (let i = 0; i < count; i++) {
  const bundle = buildPatient(FIRST_SEED + i);
  for (const e of bundle.entry!) {
    const key = e.request!.url;
    if (seen.has(key)) throw new Error(`Duplicate resource id: ${key}`);
    seen.add(key);
  }
  bundles.push(bundle);
  console.log(`generated ${i + 1}/${count}`);
}

mkdirSync(OUT, { recursive: true });
for (const [i, bundle] of bundles.entries()) {
  const file = `patient-${String(i + 1).padStart(2, "0")}.tx.json`;
  writeFileSync(join(OUT, file), JSON.stringify(bundle, null, 2));

  const res = await fetch(BASE, {
    method: "POST",
    headers: { "Content-Type": "application/fhir+json", Accept: "application/fhir+json" },
    body: JSON.stringify(bundle),
  });
  if (!res.ok) throw new Error(`${file}: ${res.status} ${await res.text()}`);
  console.log(`loaded ${file} (${bundle.entry!.length} resources)`);
}

const total = await fetch(`${BASE}/Patient?_summary=count`, { headers: { "Cache-Control": "no-cache" } });
console.log(`Done. Patients on server: ${((await total.json()) as fhir4.Bundle).total}`);
