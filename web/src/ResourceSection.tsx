import { Fragment, useState } from 'react'
import { tableFor } from './columns'
import { summarize } from './summarize'

export default function ResourceSection({ type, resources }: { type: string; resources: fhir4.Resource[] }) {
  const [openJson, setOpenJson] = useState<ReadonlySet<fhir4.Resource>>(new Set())
  const { columns, sortDate } = tableFor(type)
  const rows = sortDate ? [...resources].sort((a, b) => sortDate(b).localeCompare(sortDate(a))) : resources

  function toggle(r: fhir4.Resource) {
    setOpenJson((open) => {
      const next = new Set(open)
      if (!next.delete(r)) next.add(r)
      return next
    })
  }

  return (
    <details className="section" open>
      <summary>
        <h2>{type}</h2> <span className="count">({resources.length})</span>
      </summary>
      <p className="summary-line">{summarize(type, resources)}</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label}>{c.label}</th>
              ))}
              <th>Raw</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <Fragment key={r.id ?? i}>
                <tr>
                  {columns.map((c) => (
                    <td key={c.label}>{c.value(r) || '—'}</td>
                  ))}
                  <td>
                    <button type="button" aria-expanded={openJson.has(r)} onClick={() => toggle(r)}>
                      JSON
                    </button>
                  </td>
                </tr>
                {openJson.has(r) && (
                  <tr>
                    <td colSpan={columns.length + 1}>
                      <pre>{JSON.stringify(r, null, 2)}</pre>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
