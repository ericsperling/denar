// Erinnerungen für den Startbildschirm:
//   • Schulden/Forderungen kurz vor oder nach Fälligkeit
//   • Abo-Check: Verlängerung von Jahres-/Halbjahres-/Quartals-Abos steht bevor
//   • Reconcile: Kontostände seit 7 Tagen nicht abgeglichen
//   • Backup: seit 7 Tagen kein Backup
import type { Debt, Recurring, Transaction } from '../db/types'
import { addDays, formatDate, todayISO } from './dates'
import { debtProgress, isDueSoon } from './debts'
import { nextDue, perYear } from './recurring'
import { euro } from './money'

export interface Reminder {
  id: string
  kind: 'debt' | 'renewal' | 'reconcile' | 'backup'
  text: string
  sub: string
  warn?: boolean
  /** Ziel beim Antippen */
  path: string
  /** Abo-Erinnerungen lassen sich wegklicken (bis zur nächsten Verlängerung) */
  dismiss?: { recurringId: string; date: string }
}

const WEEK = 7 * 24 * 60 * 60 * 1000

/** Wie viele Tage vor der Verlängerung erinnern? Monatliche/wöchentliche Abos: gar nicht (zu oft). */
const RENEWAL_LEAD: Partial<Record<Recurring['rhythm'], number>> = { yearly: 14, halfyearly: 7, quarterly: 7 }

export function yearlyCost(r: Recurring): number {
  return r.amount * perYear[r.rhythm]
}

export function buildReminders(input: {
  debts: Debt[]
  txs: Transaction[]
  recs: Recurring[]
  lastReconcile: number | null
  lastBackup: number | null
  dismissedRenewals: Record<string, string>
}): Reminder[] {
  const today = todayISO()
  const out: Reminder[] = []

  // Schulden & Forderungen
  for (const d of input.debts) {
    if (!isDueSoon(d, input.txs)) continue
    const overdue = d.dueDate! < today
    const rest = euro(debtProgress(d, input.txs).remaining)
    out.push({
      id: 'debt-' + d.id,
      kind: 'debt',
      text: d.direction === 'claim' ? `${d.person} schuldet dir ${rest}` : `Du schuldest ${d.person} ${rest}`,
      sub: `${overdue ? 'überfällig seit' : 'fällig am'} ${formatDate(d.dueDate!)}`,
      warn: overdue,
      path: '/vault/accounts',
    })
  }

  // Abo-Check: bevorstehende Verlängerung
  for (const r of input.recs) {
    const lead = RENEWAL_LEAD[r.rhythm]
    if (r.kind !== 'subscription' || r.paused || !lead) continue
    const next = nextDue(r)
    if (!next || next > addDays(today, lead)) continue
    if (input.dismissedRenewals[r.id] === next) continue
    out.push({
      id: 'renew-' + r.id,
      kind: 'renewal',
      text: `${r.name} verlängert sich am ${formatDate(next, true)}`,
      sub: `${r.rhythm === 'yearly' ? '' : `${euro(r.amount)} · `}${euro(yearlyCost(r))} pro Jahr – noch kündigen?`,
      path: '/vault/recurring',
      dismiss: { recurringId: r.id, date: next },
    })
  }

  // Wöchentliche Pflicht-Erinnerungen – starten eine Woche nach der ersten Buchung
  const firstUse = input.txs.reduce((min, t) => Math.min(min, t.createdAt), Infinity)
  const since = (last: number | null) => Date.now() - (last ?? firstUse)
  if (firstUse !== Infinity && since(input.lastReconcile) > WEEK) {
    out.push({
      id: 'reconcile',
      kind: 'reconcile',
      text: 'Kontostände abgleichen',
      sub: input.lastReconcile ? `zuletzt am ${new Date(input.lastReconcile).toLocaleDateString('de-DE')}` : 'echte Salden eintippen, Differenz buchen',
      path: '/reconcile',
    })
  }
  if (firstUse !== Infinity && since(input.lastBackup) > WEEK) {
    out.push({
      id: 'backup',
      kind: 'backup',
      text: 'Backup machen',
      sub: input.lastBackup ? `letztes am ${new Date(input.lastBackup).toLocaleDateString('de-DE')}` : 'noch nie gesichert',
      path: '/settings',
    })
  }
  return out
}
