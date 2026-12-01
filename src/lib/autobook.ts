// Auto-Buchung auslösen und kurz Bescheid geben (beim Öffnen und nach Änderungen an Recurring).
import { runAutoBooking } from './recurring'
import { showToast } from '../components/Toast'

export async function autoBook() {
  try {
    const n = await runAutoBooking()
    if (n > 0) showToast(n === 1 ? '1 Buchung automatisch erstellt' : `${n} Buchungen automatisch erstellt`)
  } catch (e) {
    console.error('Auto-Buchung fehlgeschlagen', e)
  }
}
