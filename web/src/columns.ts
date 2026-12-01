// Which fields each resource type shows in its table.
import { address, codeList, codeText, formatDate, humanName, quantity, reference } from './display'

export type Column = { label: string; value: (r: fhir4.Resource) => string }

type Table = {
  columns: Column[]
  /** When set, rows are sorted by this date, newest first. */
  sortDate?: (r: fhir4.Resource) => string
}

/** Typed table definition for one resource type. */
function table<T extends fhir4.Resource>(
  columns: [string, (r: T) => string | undefined][],
  sortDate?: (r: T) => string | undefined,
): Table {
  return {
    columns: columns.map(([label, value]) => ({ label, value: (r) => value(r as T) ?? '' })),
    sortDate: sortDate && ((r) => sortDate(r as T) ?? ''),
  }
}

const TABLES: Record<string, Table> = {
  Condition: table<fhir4.Condition>(
    [
      ['Condition', (r) => codeText(r.code)],
      ['Clinical status', (r) => codeText(r.clinicalStatus)],
      ['Verification', (r) => codeText(r.verificationStatus)],
      ['Onset', (r) => formatDate(r.onsetDateTime)],
    ],
    (r) => r.onsetDateTime,
  ),
  Observation: table<fhir4.Observation>(
    [
      ['Observation', (r) => codeText(r.code)],
      ['Value', (r) => quantity(r.valueQuantity) || codeText(r.valueCodeableConcept) || r.valueString],
      ['Date', (r) => formatDate(r.effectiveDateTime)],
      ['Status', (r) => r.status],
    ],
    (r) => r.effectiveDateTime,
  ),
  MedicationStatement: table<fhir4.MedicationStatement>(
    [
      ['Medication', (r) => codeText(r.medicationCodeableConcept) || reference(r.medicationReference)],
      ['Status', (r) => r.status],
      ['Dosage', (r) => r.dosage?.map((d) => d.text).filter(Boolean).join('; ')],
      ['From', (r) => formatDate(r.effectivePeriod?.start ?? r.effectiveDateTime)],
      ['To', (r) => formatDate(r.effectivePeriod?.end)],
    ],
    (r) => r.effectivePeriod?.start ?? r.effectiveDateTime,
  ),
  AllergyIntolerance: table<fhir4.AllergyIntolerance>(
    [
      ['Substance', (r) => codeText(r.code)],
      ['Clinical status', (r) => codeText(r.clinicalStatus)],
      ['Criticality', (r) => r.criticality],
      ['Category', (r) => r.category?.join(', ')],
      ['Recorded', (r) => formatDate(r.recordedDate)],
    ],
    (r) => r.recordedDate,
  ),
  DiagnosticReport: table<fhir4.DiagnosticReport>(
    [
      ['Report', (r) => codeText(r.code)],
      ['Category', (r) => codeList(r.category)],
      ['Status', (r) => r.status],
      ['Date', (r) => formatDate(r.effectiveDateTime ?? r.effectivePeriod?.start)],
    ],
    (r) => r.effectiveDateTime ?? r.effectivePeriod?.start,
  ),
  Encounter: table<fhir4.Encounter>(
    [
      ['Type', (r) => codeList(r.type)],
      ['Class', (r) => r.class?.display ?? r.class?.code],
      ['Status', (r) => r.status],
      ['Start', (r) => formatDate(r.period?.start)],
      ['End', (r) => formatDate(r.period?.end)],
    ],
    (r) => r.period?.start,
  ),
  Organization: table<fhir4.Organization>([
    ['Name', (r) => r.name],
    ['Type', (r) => codeList(r.type)],
    ['Address', (r) => address(r.address?.[0])],
  ]),
  Practitioner: table<fhir4.Practitioner>([
    ['Name', (r) => humanName(r.name)],
    ['Qualification', (r) => codeList(r.qualification?.map((q) => q.code))],
  ]),
  PractitionerRole: table<fhir4.PractitionerRole>([
    ['Practitioner', (r) => reference(r.practitioner)],
    ['Organization', (r) => reference(r.organization)],
    ['Role', (r) => codeList(r.code)],
    ['Specialty', (r) => codeList(r.specialty)],
  ]),
}

type Loose = fhir4.Resource & { code?: fhir4.CodeableConcept; name?: unknown; status?: unknown }

const FALLBACK = table<Loose>([
  ['ID', (r) => r.id],
  ['Name', (r) => (typeof r.name === 'string' ? r.name : codeText(r.code))],
  ['Status', (r) => (typeof r.status === 'string' ? r.status : '')],
])

export function tableFor(type: string): Table {
  return TABLES[type] ?? FALLBACK
}
