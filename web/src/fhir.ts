// Data layer: all requests go through Vite's /fhir dev proxy to the HAPI server.

export class FhirError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'FhirError'
    this.status = status
  }
}

export type ResourcesByType = Record<string, fhir4.Resource[]>

/** Turn "Patient/1", "/fhir/Patient/1" or an absolute server URL into a proxied "/fhir/..." path. */
function toProxyPath(path: string): string {
  if (/^https?:\/\//.test(path)) {
    const url = new URL(path)
    return url.pathname + url.search
  }
  if (path.startsWith('/fhir/')) return path
  return `/fhir/${path.replace(/^\/+/, '')}`
}

export async function get<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(toProxyPath(path), { headers: { Accept: 'application/fhir+json' } })
  } catch (e) {
    throw new FhirError(0, `Network error: ${(e as Error).message}`)
  }

  // A wrong server on the port (or the proxy failing) would otherwise give confusing errors.
  if (!res.headers.get('X-Powered-By')?.includes('HAPI')) {
    throw new FhirError(
      res.status,
      `No HAPI FHIR server answered (HTTP ${res.status}). Check that HAPI is running and FHIR_URL points to it.`,
    )
  }

  if (!res.ok) {
    let detail = res.statusText
    try {
      const outcome = (await res.json()) as fhir4.OperationOutcome
      detail = outcome.issue?.[0]?.diagnostics ?? detail
    } catch {
      // Body was not JSON; keep the status text.
    }
    throw new FhirError(res.status, `HTTP ${res.status}: ${detail}`)
  }

  return (await res.json()) as T
}

export function groupByType(resources: fhir4.Resource[]): ResourcesByType {
  const groups: ResourcesByType = {}
  for (const r of resources) (groups[r.resourceType] ??= []).push(r)
  return groups
}

export async function listPatients(): Promise<fhir4.Patient[]> {
  const bundle = await get<fhir4.Bundle<fhir4.Patient>>('Patient?_count=100')
  return (bundle.entry ?? []).flatMap((e) => (e.resource ? [e.resource] : []))
}

/** All resources for a patient from $everything, following paging links, grouped by resourceType. */
export async function getEverything(id: string): Promise<ResourcesByType> {
  const resources: fhir4.Resource[] = []
  let next: string | undefined = `Patient/${encodeURIComponent(id)}/$everything?_count=200`

  while (next) {
    const bundle: fhir4.Bundle = await get<fhir4.Bundle>(next)
    for (const e of bundle.entry ?? []) if (e.resource) resources.push(e.resource)
    next = bundle.link?.find((l) => l.relation === 'next')?.url
  }

  return groupByType(resources)
}
