import { readFileSync, writeFileSync } from "node:fs";

// PUT each resource at its own id, so fixed-id references keep working and reloads are idempotent.
export function toTransaction(bundle: fhir4.Bundle): fhir4.Bundle {
  return {
    ...bundle,
    type: "transaction",
    entry: bundle.entry?.map((e) => {
      const { resourceType, id } = e.resource!;
      return { ...e, request: { method: "PUT", url: `${resourceType}/${id}` } };
    }),
  };
}

// CLI: bun scripts/toTransaction.ts [bundle.json]  ->  bundle.tx.json
if (import.meta.main) {
  const input = process.argv[2] ?? "fixtures/Bundle-001.json";
  const output = input.replace(/\.json$/, ".tx.json");
  const bundle = toTransaction(JSON.parse(readFileSync(input, "utf8")));
  writeFileSync(output, JSON.stringify(bundle, null, 2));
  console.log(`Wrote ${output}`);
}
