// Turn FHIR datatypes into short display strings. Missing values become ''.

export function humanName(names?: fhir4.HumanName[]): string {
  const n = names?.find((x) => x.use === 'official') ?? names?.[0]
  if (!n) return ''
  return n.text ?? [...(n.prefix ?? []), ...(n.given ?? []), n.family, ...(n.suffix ?? [])].filter(Boolean).join(' ')
}

/** Generated codes can lack `text`, so fall back to the first coding. */
export function codeText(concept?: fhir4.CodeableConcept): string {
  const coding = concept?.coding?.[0]
  return concept?.text ?? coding?.display ?? coding?.code ?? ''
}

export function codeList(concepts?: fhir4.CodeableConcept[]): string {
  return (concepts ?? []).map(codeText).filter(Boolean).join(', ')
}

/** The date part of a FHIR date or dateTime, as written (no timezone conversion). */
export function formatDate(value?: string): string {
  return value?.slice(0, 10) ?? ''
}

export function quantity(q?: fhir4.Quantity): string {
  if (q?.value === undefined) return ''
  return [q.value, q.unit ?? q.code].filter((v) => v !== undefined).join(' ')
}

export function reference(ref?: fhir4.Reference): string {
  return ref?.display ?? ref?.reference ?? ''
}

export function age(birthDate?: string, now = new Date()): number | undefined {
  if (!birthDate) return undefined
  const [year, month = 1, day = 1] = birthDate.split('-').map(Number)
  const beforeBirthday = now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day)
  return now.getFullYear() - year - (beforeBirthday ? 1 : 0)
}

export function address(a?: fhir4.Address): string {
  if (!a) return ''
  return a.text ?? [...(a.line ?? []), a.city, a.state, a.postalCode, a.country].filter(Boolean).join(', ')
}
