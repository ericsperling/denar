// Datums-Hilfen. Daten werden als 'YYYY-MM-DD' (lokale Zeit) gespeichert.

const pad = (n: number) => String(n).padStart(2, '0')

/** Date → 'YYYY-MM-DD' in lokaler Zeit (nicht UTC!) */
export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISO(new Date())
}

/** 'YYYY-MM-DD' → Date (lokal, 0 Uhr) */
export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** 'YYYY-MM-DD' oder Date → Monatsschlüssel 'YYYY-MM' */
export function monthKey(d: string | Date): string {
  return typeof d === 'string' ? d.slice(0, 7) : toISO(d).slice(0, 7)
}

/** Monat verschieben: ('2026-12', 1) → '2027-01' */
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + delta, 1))
}

/** '2026-12' → „Dezember 2026" */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
}

/** '2026-12' → „Dezember" */
export function monthName(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'long' })
}

/** Überschrift für einen Tag im Ledger: „Heute", „Gestern" oder „Mo., 30. November" */
export function dayLabel(iso: string): string {
  const today = todayISO()
  if (iso === today) return 'Heute'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (iso === toISO(y)) return 'Gestern'
  const d = fromISO(iso)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** Tage addieren: ('2026-12-31', 1) → '2027-01-01' */
export function addDays(iso: string, days: number): string {
  const d = fromISO(iso)
  d.setDate(d.getDate() + days)
  return toISO(d)
}

/** '2026-12-01' → „01.12.2026" (kurz: „01.12.") */
export function formatDate(iso: string, short = false): string {
  const [y, m, d] = iso.split('-')
  return short ? `${d}.${m}.` : `${d}.${m}.${y}`
}
