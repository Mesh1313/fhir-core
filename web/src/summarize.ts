// One-line, rule-based summaries of a patient's resources. No AI calls.
import { tableFor } from './columns'
import { codeList, codeText, formatDate, humanName, quantity, reference } from './display'
import type { ResourcesByType } from './fhir'

const IRREGULAR: Record<string, string> = { allergy: 'allergies', 'active allergy': 'active allergies' }

function plural(n: number, word: string): string {
  return `${n} ${n === 1 ? word : (IRREGULAR[word] ?? `${word}s`)}`
}

/** First `max` distinct, non-empty names, plus "+N more". */
function names(list: string[], max = 3): string {
  const unique = [...new Set(list.filter(Boolean))]
  const shown = unique.slice(0, max).join(', ')
  return unique.length > max ? `${shown}, +${unique.length - max} more` : shown
}

/** Sorted by the type's table date, newest first; unchanged order if the type has none. */
function newestFirst<T extends fhir4.Resource>(type: string, resources: T[]): T[] {
  const { sortDate } = tableFor(type)
  return sortDate ? [...resources].sort((a, b) => sortDate(b).localeCompare(sortDate(a))) : resources
}

const isActive = (status?: fhir4.CodeableConcept) => status?.coding?.[0]?.code === 'active'

/** "3 conditions, 2 active: A, B" – lists the active names, or all names if none is active. */
function countWithActive(count: string, active: string[], all: string[]): string {
  if (active.length === 0) return `${count}: ${names(all)}`
  return `${count}, ${active.length} active: ${names(active)}`
}

type Rule = (resources: fhir4.Resource[]) => string

/** Typed rule for one resource type. */
function rule<T extends fhir4.Resource>(fn: (resources: T[]) => string): Rule {
  return (resources) => fn(resources as T[])
}

const RULES: Record<string, Rule> = {
  Condition: rule<fhir4.Condition>((rs) => {
    const active = rs.filter((r) => isActive(r.clinicalStatus)).map((r) => codeText(r.code))
    return countWithActive(plural(rs.length, 'condition'), active, rs.map((r) => codeText(r.code)))
  }),

  Observation: rule<fhir4.Observation>((rs) => {
    // Newest observation per code.
    const latest = new Map<string, fhir4.Observation>()
    for (const r of newestFirst('Observation', rs)) {
      const c = r.code.coding?.[0]
      const key = c?.code ? `${c.system ?? ''}|${c.code}` : codeText(r.code)
      if (!latest.has(key)) latest.set(key, r)
    }
    const max = 4
    const parts = [...latest.values()].slice(0, max).map((r) => {
      const value = quantity(r.valueQuantity) || codeText(r.valueCodeableConcept) || r.valueString || '—'
      const date = formatDate(r.effectiveDateTime)
      return `${codeText(r.code) || 'Unnamed'} ${value}${date ? ` (${date})` : ''}`
    })
    const more = latest.size > max ? `, +${latest.size - max} more` : ''
    return `${plural(rs.length, 'observation')}: ${parts.join(', ')}${more}`
  }),

  MedicationStatement: rule<fhir4.MedicationStatement>((rs) => {
    const name = (r: fhir4.MedicationStatement) =>
      codeText(r.medicationCodeableConcept) || reference(r.medicationReference)
    const active = rs.filter((r) => r.status === 'active').map(name)
    return countWithActive(plural(rs.length, 'medication'), active, rs.map(name))
  }),

  AllergyIntolerance: rule<fhir4.AllergyIntolerance>(
    (rs) => `${plural(rs.length, 'allergy')}: ${names(rs.map((r) => codeText(r.code)))}`,
  ),

  DiagnosticReport: rule<fhir4.DiagnosticReport>((rs) => {
    const r = newestFirst('DiagnosticReport', rs)[0]
    const details = [codeText(r.code), formatDate(r.effectiveDateTime ?? r.effectivePeriod?.start), r.status]
    return `${plural(rs.length, 'report')}; latest: ${details.filter(Boolean).join(', ')}`
  }),

  Encounter: rule<fhir4.Encounter>((rs) => {
    const sorted = newestFirst('Encounter', rs)
    const dates = sorted.map((r) => formatDate(r.period?.start)).filter(Boolean)
    const range = dates.length === 0 ? '' : dates[0] === dates.at(-1) ? `, ${dates[0]}` : `, ${dates.at(-1)} to ${dates[0]}`
    const latest = sorted[0]
    const kind = codeList(latest.type) || latest.class?.display || latest.class?.code || 'Encounter'
    return `${plural(rs.length, 'encounter')}${range}; latest: ${kind} (${latest.status})`
  }),
}

type Loose = fhir4.Resource & { code?: fhir4.CodeableConcept; name?: unknown }

function looseName(r: Loose): string {
  if (typeof r.name === 'string') return r.name
  if (Array.isArray(r.name)) return humanName(r.name as fhir4.HumanName[])
  return codeText(r.code)
}

const FALLBACK: Rule = (rs) => {
  const list = names((rs as Loose[]).map(looseName))
  return `${plural(rs.length, 'resource')}${list ? `: ${list}` : ''}`
}

export function summarize(type: string, resources: fhir4.Resource[]): string {
  if (resources.length === 0) return ''
  return (RULES[type] ?? FALLBACK)(resources)
}

/** One line for the whole patient, e.g. "2 active conditions · 1 allergy · last encounter 2024-05-01". */
export function summarizePatient(data: ResourcesByType): string {
  const of = <T extends fhir4.Resource>(type: string) => (data[type] ?? []) as T[]
  const conditions = of<fhir4.Condition>('Condition')
  const meds = of<fhir4.MedicationStatement>('MedicationStatement')
  const lastEncounter = formatDate(newestFirst('Encounter', of<fhir4.Encounter>('Encounter'))[0]?.period?.start)

  const parts: [number, string][] = [
    [conditions.filter((r) => isActive(r.clinicalStatus)).length, 'active condition'],
    [meds.filter((r) => r.status === 'active').length, 'active medication'],
    [of('AllergyIntolerance').length, 'allergy'],
    [of('Observation').length, 'observation'],
    [of('DiagnosticReport').length, 'report'],
  ]
  const line = parts.filter(([n]) => n > 0).map(([n, word]) => plural(n, word))
  if (lastEncounter) line.push(`last encounter ${lastEncounter}`)
  return line.join(' · ')
}
