// Sparziele: Fortschritt = vorher Gespartes + zugeordnete Umbuchungen
// (aufs Depot-Konto = +, vom Depot-Konto weg = −).
import type { Account, Goal, Transaction } from '../db/types'
import { fromISO, todayISO } from './dates'

export function goalSaved(g: Goal, txs: Transaction[], accounts: Account[]): number {
  const isDepot = (id?: string) => accounts.find((a) => a.id === id)?.kind === 'depot'
  let saved = g.initialAmount
  for (const t of txs) {
    if (t.goalId !== g.id || t.type !== 'transfer') continue
    if (isDepot(t.toAccountId) && !isDepot(t.accountId)) saved += t.amount
    else if (isDepot(t.accountId) && !isDepot(t.toAccountId)) saved -= t.amount
  }
  return saved
}

export function goalProgress(g: Goal, txs: Transaction[], accounts: Account[]) {
  const saved = goalSaved(g, txs, accounts)
  const remaining = Math.max(0, g.target - saved)
  const ratio = g.target > 0 ? Math.min(1, Math.max(0, saved / g.target)) : 0
  // Wie viel pro Monat bis zum Zieldatum? (mindestens 1 Monat)
  let perMonth: number | undefined
  if (g.targetDate && remaining > 0) {
    const now = fromISO(todayISO())
    const end = fromISO(g.targetDate)
    const months = Math.max(1, (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth())
    perMonth = Math.ceil(remaining / months)
  }
  return { saved, remaining, ratio, reached: saved >= g.target, perMonth }
}

/** Darf diese Umbuchung einem Sparziel zugeordnet werden? (genau eine Seite ist ein Depot-Konto) */
export function isSavingsTransfer(fromId: string, toId: string, accounts: Account[]): boolean {
  const isDepot = (id: string) => accounts.find((a) => a.id === id)?.kind === 'depot'
  return isDepot(fromId) !== isDepot(toId)
}
