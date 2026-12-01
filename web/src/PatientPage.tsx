import { useCallback } from 'react'
import { address, age, formatDate, humanName } from './display'
import ErrorBox from './ErrorBox'
import { FhirError, getEverything, type ResourcesByType } from './fhir'
import Link from './Link'
import ResourceSection from './ResourceSection'
import { summarizePatient } from './summarize'
import { useAsync } from './useAsync'

// Clinical types come first, in this order; any other type follows alphabetically.
const TYPE_ORDER = [
  'Condition',
  'Observation',
  'MedicationStatement',
  'AllergyIntolerance',
  'DiagnosticReport',
  'Encounter',
]

const rank = (type: string) => {
  const i = TYPE_ORDER.indexOf(type)
  return i === -1 ? TYPE_ORDER.length : i
}

export default function PatientPage({ id }: { id: string }) {
  const load = useCallback(() => getEverything(id), [id])
  const { data, error, loading, reload } = useAsync(load)

  const patient = data?.Patient?.find((r) => r.id === id) as fhir4.Patient | undefined
  const types = Object.keys(data ?? {})
    .filter((t) => t !== 'Patient')
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  // 410 is a deleted resource.
  const notFound = (error instanceof FhirError && (error.status === 404 || error.status === 410)) || (data && !patient)

  return (
    <>
      <nav>
        <Link href="/">← All patients</Link>
      </nav>
      {loading && <p role="status">Loading patient…</p>}
      {notFound ? (
        <p className="box" role="alert">
          Patient <code>{id}</code> was not found.
        </p>
      ) : (
        error && <ErrorBox error={error} onRetry={reload} />
      )}
      {data && patient && (
        <>
          <PatientHeader patient={patient} data={data} />
          {types.length === 0 && <p className="box">No data for this patient.</p>}
          {types.map((type) => (
            <ResourceSection key={type} type={type} resources={data[type]} />
          ))}
        </>
      )}
    </>
  )
}

function PatientHeader({ patient, data }: { patient: fhir4.Patient; data: ResourcesByType }) {
  const summary = summarizePatient(data)
  const years = age(patient.birthDate)
  const born = formatDate(patient.birthDate)
  const telecom = (system: string) => patient.telecom?.find((t) => t.system === system)?.value
  const facts: [string, string | undefined][] = [
    ['Sex', patient.gender],
    // A deceased patient has no current age.
    ['Born', born && (years === undefined || patient.deceasedBoolean || patient.deceasedDateTime ? born : `${born} (age ${years})`)],
    ['Deceased', patient.deceasedDateTime ? formatDate(patient.deceasedDateTime) : patient.deceasedBoolean ? 'yes' : undefined],
    ['MRN', patient.identifier?.[0]?.value],
    ['Phone', telecom('phone')],
    ['Email', telecom('email')],
    ['Address', address(patient.address?.[0])],
    ['ID', patient.id],
  ]

  return (
    <header className="card">
      <h1>{humanName(patient.name) || '(no name)'}</h1>
      {summary && <p className="summary-line">{summary}</p>}
      <dl>
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </header>
  )
}
