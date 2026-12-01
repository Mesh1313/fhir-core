// Query-string navigation: `/` is the patient list, `?patient=<id>` is one patient.
import { useSyncExternalStore } from 'react'

export function navigate(href: string) {
  history.pushState(null, '', href)
  dispatchEvent(new PopStateEvent('popstate'))
  scrollTo(0, 0)
}

function subscribe(onChange: () => void) {
  addEventListener('popstate', onChange)
  return () => removeEventListener('popstate', onChange)
}

export function usePatientId(): string | null {
  const search = useSyncExternalStore(subscribe, () => location.search)
  return new URLSearchParams(search).get('patient')
}

export function patientHref(id: string): string {
  return `?patient=${encodeURIComponent(id)}`
}
