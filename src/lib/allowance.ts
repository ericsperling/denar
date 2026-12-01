// Daily Allowance: Wie viel darf ich heute noch ausgeben?
//
//   verfügbar  = Rest des Monats (Saldo aus der Balance, inkl. Übertrag)
//              − noch anstehende feste Abgänge bis Monatsende (Abos, Daueraufträge,
//                Raten, Sparpläne zu TR, die noch nicht gebucht sind)
//   pro Tag    = verfügbar ÷ verbleibende Tage (heute mitgezählt)
//
// Noch kommende Einnahmen (z. B. Gehalt am 28.) zählen bewusst NICHT –
// so gibt man kein Geld aus, das noch nicht da ist.
import type { Recurring, Transaction } from '../db/types'
import { tAccount, type BalanceContext } from './monthly'
import { fromISO, monthKey, toISO, todayISO } from './dates'
import { occurrences } from './recurring'

export function dailyAllowance(txs: Transaction[], ctx: BalanceContext, recs: Recurring[], today = todayISO()) {
  const month = monthKey(today)
  const rest = tAccount(txs, month, ctx).rest

  const d = fromISO(today)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  const monthEnd = toISO(lastDay)
  const isDepot = (id?: string) => ctx.accounts.find((a) => a.id === id)?.kind === 'depot'

  let upcoming = 0
  for (const r of recs) {
    if (r.paused || r.type === 'income') continue
    // Umbuchungen zählen nur, wenn sie aufs Depot gehen (Sparen)
    if (r.type === 'transfer' && !(isDepot(r.toAccountId) && !isDepot(r.accountId))) continue
    const after = r.lastBookedDate && r.lastBookedDate > today ? r.lastBookedDate : today
    upcoming += occurrences(r, after, monthEnd).length * r.amount
  }

  const available = rest - upcoming
  const daysLeft = lastDay.getDate() - d.getDate() + 1
  return {
    rest,
    upcoming,
    available,
    daysLeft,
    perDay: available > 0 ? Math.floor(available / daysLeft) : 0,
  }
}
