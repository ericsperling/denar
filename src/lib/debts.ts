// Debts & Claims: Fortschritt wird aus den verknüpften Buchungen berechnet.
//
// Schuld (debt, ich habe geliehen):
//   Auszahlung  = Einnahme mit debtId (Kategorie „Leihe") – Geld kommt aufs Konto
//   Rückzahlung = Ausgabe  mit debtId („Tilgung")
// Forderung (claim, ich habe verliehen):
//   Auszahlung  = Ausgabe  mit debtId („Verliehen")
//   Rückzahlung = Einnahme mit debtId
import type { Debt, Transaction } from '../db/types'
import { addDays, todayISO } from './dates'

/** Welcher Buchungstyp zählt als Rückzahlung? */
export function repaymentType(d: Debt): 'expense' | 'income' {
  return d.direction === 'debt' ? 'expense' : 'income'
}

export interface DebtProgress {
  paid: number
  /** offener Rest (0, wenn erledigt) */
  remaining: number
  /** 0…1 für den Fortschrittsbalken */
  ratio: number
  done: boolean
}

export function debtProgress(d: Debt, txs: Transaction[]): DebtProgress {
  const type = repaymentType(d)
  let paid = 0
  for (const t of txs) if (t.debtId === d.id && t.type === type) paid += t.amount
  const open = Math.max(0, d.amount - paid)
  const done = !!d.settledAt || open === 0
  return {
    paid,
    remaining: done ? 0 : open,
    ratio: d.amount > 0 ? Math.min(1, paid / d.amount) : 1,
    done,
  }
}

/** Summe offener Schulden und Forderungen (für Net Worth) */
export function debtTotals(debts: Debt[], txs: Transaction[]) {
  let debt = 0
  let claim = 0
  for (const d of debts) {
    const { remaining } = debtProgress(d, txs)
    if (d.direction === 'debt') debt += remaining
    else claim += remaining
  }
  return { debt, claim }
}

/** Offen und fällig (oder in den nächsten `days` Tagen fällig) → Erinnerung */
export function isDueSoon(d: Debt, txs: Transaction[], days = 3): boolean {
  if (!d.dueDate) return false
  if (debtProgress(d, txs).done) return false
  return d.dueDate <= addDays(todayISO(), days)
}

/** Titel einer verknüpften Buchung im Ledger, z. B. „Tilgung · Max" */
export function debtTxTitle(t: Transaction, d: Debt | undefined): string {
  const who = d?.person ?? '?'
  if (!d) return t.type === 'income' ? 'Rückzahlung' : 'Tilgung'
  if (d.direction === 'debt') return t.type === 'income' ? `Leihe · ${who}` : `Tilgung · ${who}`
  return t.type === 'expense' ? `Verliehen · ${who}` : `Rückzahlung · ${who}`
}
