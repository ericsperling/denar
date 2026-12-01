// Kontostände werden NICHT gespeichert, sondern immer aus
// Startsaldo + allen Buchungen berechnet. So können sie nie „auseinanderlaufen".
import type { Account, Transaction } from '../db/types'

/** Saldo je Konto (Cent), ohne Depotwert */
export function accountBalances(accounts: Account[], txs: Transaction[]): Record<string, number> {
  const bal: Record<string, number> = {}
  for (const a of accounts) bal[a.id] = a.startBalance
  for (const t of txs) {
    if (t.type === 'expense') bal[t.accountId] = (bal[t.accountId] ?? 0) - t.amount
    else if (t.type === 'income') bal[t.accountId] = (bal[t.accountId] ?? 0) + t.amount
    else if (t.type === 'transfer' && t.toAccountId) {
      bal[t.accountId] = (bal[t.accountId] ?? 0) - t.amount
      bal[t.toAccountId] = (bal[t.toAccountId] ?? 0) + t.amount
    }
  }
  return bal
}

/**
 * Summe aller (nicht archivierten) Konten inkl. Depotwert.
 * (Schulden und Forderungen rechnet useBalances() in hooks.ts noch dazu.)
 */
export function netWorth(accounts: Account[], balances: Record<string, number>): number {
  return accounts
    .filter((a) => !a.archived)
    .reduce((sum, a) => sum + (balances[a.id] ?? 0) + (a.kind === 'depot' ? a.depotValue : 0), 0)
}

/** Einnahmen- und Ausgabensumme eines Monats ('YYYY-MM'); Umbuchungen zählen nicht. */
export function monthTotals(txs: Transaction[], month: string) {
  let income = 0
  let expense = 0
  for (const t of txs) {
    if (!t.date.startsWith(month)) continue
    if (t.type === 'income') income += t.amount
    if (t.type === 'expense') expense += t.amount
  }
  return { income, expense }
}
