import type { MouseEvent } from 'react'
import { formatDate, humanName } from './display'
import ErrorBox from './ErrorBox'
import { listPatients } from './fhir'
import Link from './Link'
import { navigate, patientHref } from './navigation'
import { useAsync } from './useAsync'

const sortKey = (p: fhir4.Patient) => `${p.name?.[0]?.family ?? ''} ${p.name?.[0]?.given?.join(' ') ?? ''}`

export default function PatientList() {
  const { data, error, loading, reload } = useAsync(listPatients)
  const patients = data && [...data].sort((a, b) => sortKey(a).localeCompare(sortKey(b)))

  function onRowClick(e: MouseEvent, href: string) {
    // The name link handles its own clicks; don't steal a text selection either.
    if ((e.target as Element).closest('a') || getSelection()?.toString()) return
    navigate(href)
  }

  return (
    <>
      <h1>Patients</h1>
      {loading && <p role="status">Loading patients…</p>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {patients?.length === 0 && (
        <p className="box">
          No patients on the server. Load some with <code>bun run seed</code>.
        </p>
      )}
      {patients && patients.length > 0 && (
        <div className="table-scroll">
          <table className="clickable">
            <thead>
              <tr>
                <th>Name</th>
                <th>Sex</th>
                <th>Birth date</th>
                <th>ID</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => {
                const href = patientHref(p.id!)
                return (
                  <tr key={p.id} onClick={(e) => onRowClick(e, href)}>
                    <td>
                      <Link href={href}>{humanName(p.name) || '(no name)'}</Link>
                    </td>
                    <td>{p.gender ?? '—'}</td>
                    <td>{formatDate(p.birthDate) || '—'}</td>
                    <td className="mono">{p.id}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
