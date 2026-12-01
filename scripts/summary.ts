const BASE = process.env.FHIR_URL ?? "http://127.0.0.1:8080/fhir";

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${BASE}/${path}`, { headers: { Accept: "application/fhir+json" } });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

const id = process.argv[2];
const p = await get<fhir4.Patient>(`Patient/${id}`);
const conds = await get<fhir4.Bundle<fhir4.Condition>>(`Condition?patient=${id}`);
const obs = await get<fhir4.Bundle<fhir4.Observation>>(`Observation?patient=${id}&_sort=-date&_count=5`);

console.log(`${p.name?.[0]?.given?.join(" ")} ${p.name?.[0]?.family}, born ${p.birthDate}`);
console.log("Conditions:", conds.entry?.map(e => e.resource?.code?.text) ?? []);
for (const e of obs.entry ?? []) {
  const o = e.resource!;
  console.log(`  ${o.code.text}: ${o.valueQuantity?.value ?? ""} ${o.valueQuantity?.unit ?? ""}`);
}
