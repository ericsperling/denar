// Geld-Hilfen. Intern immer Cent (Integer), angezeigt deutsch formatiert.

const fmt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

/** 123456 → „1.234,56 €" */
export function euro(cents: number): string {
  return fmt.format(cents / 100)
}

/** Wie euro(), aber mit Vorzeichen: „+12,00 €" / „−12,00 €" (echtes Minuszeichen) */
export function euroSigned(cents: number): string {
  if (cents === 0) return euro(0)
  return (cents > 0 ? '+' : '−') + euro(Math.abs(cents))
}

/**
 * Eingabe der eigenen Zahlentastatur („12,5") → Cent (1250).
 * Rechnet nur mit Text + Integer, damit keine Kommazahl-Fehler entstehen.
 */
export function keypadToCents(input: string): number {
  if (!input) return 0
  const [eur, ct = ''] = input.split(',')
  return parseInt(eur || '0', 10) * 100 + parseInt((ct + '00').slice(0, 2), 10)
}

/** Cent → Text für die Zahlentastatur (1250 → „12,5"; ganze Euro ohne Komma) */
export function centsToKeypad(cents: number): string {
  const eur = Math.floor(cents / 100)
  const ct = cents % 100
  if (ct === 0) return String(eur)
  return `${eur},${String(ct).padStart(2, '0').replace(/0$/, '')}`
}

/**
 * Freie Texteingabe (Einstellungen) → Cent. Versteht „1.234,56", „-50", „12.5".
 * Gibt null zurück, wenn es keine gültige Zahl ist.
 */
export function parseEuro(text: string): number | null {
  let s = text.trim().replace(/\s|€/g, '').replace('−', '-')
  if (!s) return 0
  const negative = s.startsWith('-')
  if (negative) s = s.slice(1)
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.') // deutsches Format
  } else if (!/^\d+\.\d{1,2}$/.test(s)) {
    s = s.replace(/\./g, '') // Punkte sind Tausendertrenner
  }
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null
  const [eur, ct = ''] = s.split('.')
  const cents = parseInt(eur, 10) * 100 + parseInt((ct + '00').slice(0, 2), 10)
  return negative ? -cents : cents
}

/** Cent → Text für normale Eingabefelder (8990 → „89,90"; ganze Euro ohne Komma) */
export function centsToInput(cents: number): string {
  const eur = Math.floor(cents / 100)
  const ct = cents % 100
  return ct === 0 ? String(eur) : `${eur},${String(ct).padStart(2, '0')}`
}
