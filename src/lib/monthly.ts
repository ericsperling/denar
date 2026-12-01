// Monatsbilanz (T-Konto) und Finanzaufteilung.
//
// Sicht: Was ist in diesem Monat an Geld reingekommen (Haben) und wohin ist es
// geflossen (Soll)? Der Rest gleicht aus und wird als Übertrag in den nächsten
// Monat mitgenommen.
//
// Zuordnung der Buchungen:
//   Haben: Gehalt (Kategorie „Gehalt"), Leihe (geliehenes Geld), Sonstiges (alle anderen Einnahmen)
//   Soll:  Ausgaben nach Kategorie, Tilgung (Rückzahlung von Schulden),
//          Verliehen (Geld an andere), Sparen (Umbuchungen aufs Depot-Konto, z. B. TR)
//   Umbuchungen zwischen normalen Konten (VR → Revolut) zählen nicht.
import type { Account, Debt, Pot, Transaction } from '../db/types'
import { monthKey, shiftMonth } from './dates'

export interface MonthFlows {
  salary: number
  loanIn: number
  otherIn: number
  /** Ausgaben je Kategorie-ID */
  expensesByCat: Record<string, number>
  expenses: number
  repayment: number
  lent: number
  /** netto aufs Depot umgebucht (negativ = mehr entnommen als gespart) */
  savings: number
}

export interface BalanceContext {
  accounts: Account[]
  debts: Debt[]
}

/** Alle Geldflüsse eines Monats ('YYYY-MM') */
export function monthFlows(txs: Transaction[], month: string, ctx: BalanceContext): MonthFlows {
  const f: MonthFlows = { salary: 0, loanIn: 0, otherIn: 0, expensesByCat: {}, expenses: 0, repayment: 0, lent: 0, savings: 0 }
  const isDepot = (id?: string) => ctx.accounts.find((a) => a.id === id)?.kind === 'depot'
  const debtDir = (id: string) => ctx.debts.find((d) => d.id === id)?.direction

  for (const t of txs) {
    if (!t.date.startsWith(month)) continue
    if (t.type === 'transfer') {
      const toDepot = isDepot(t.toAccountId)
      const fromDepot = isDepot(t.accountId)
      if (toDepot && !fromDepot) f.savings += t.amount
      else if (fromDepot && !toDepot) f.savings -= t.amount
    } else if (t.type === 'income') {
      if (t.debtId) {
        // Geld von einer Schuld = Leihe; Rückzahlung einer Forderung = Sonstiges
        if (debtDir(t.debtId) === 'debt') f.loanIn += t.amount
        else f.otherIn += t.amount
      } else if (t.categoryId === 'salary') f.salary += t.amount
      else if (t.categoryId === 'loan-in') f.loanIn += t.amount
      else f.otherIn += t.amount
    } else {
      if (t.debtId) {
        if (debtDir(t.debtId) === 'claim') f.lent += t.amount
        else f.repayment += t.amount
      } else {
        const cat = t.categoryId ?? 'other-out'
        f.expensesByCat[cat] = (f.expensesByCat[cat] ?? 0) + t.amount
        f.expenses += t.amount
      }
    }
  }
  return f
}

/** Haben minus Soll eines Monats – ohne Übertrag */
function monthResult(f: MonthFlows): number {
  return f.salary + f.loanIn + f.otherIn - f.expenses - f.repayment - f.lent - f.savings
}

/**
 * Übertrag in den Monat `month` = Rest des Vormonats (inkl. dessen Übertrag).
 * Startet beim ersten Monat mit Buchungen bei 0.
 */
export function carryInto(txs: Transaction[], month: string, ctx: BalanceContext): number {
  if (txs.length === 0) return 0
  let first = month
  for (const t of txs) if (t.date < first + '-01') first = monthKey(t.date)
  let carry = 0
  for (let m = first; m < month; m = shiftMonth(m, 1)) {
    carry += monthResult(monthFlows(txs, m, ctx))
  }
  return carry
}

export interface TLine {
  key: string
  label: string
  amount: number
  /** gold = Saldo, warn = Fehlbetrag */
  tone?: 'gold' | 'warn'
  /** aufklappbare Unterposten (Ausgaben nach Kategorie) */
  children?: { key: string; amount: number }[]
}

export interface TAccount {
  soll: TLine[]
  haben: TLine[]
  /** Summe beider Seiten (gleich groß – das T-Konto „geht auf") */
  total: number
  /** Rest des Monats inkl. Übertrag (positiv = Saldo, negativ = Fehlbetrag) */
  rest: number
  carry: number
  flows: MonthFlows
}

/** T-Konto eines Monats */
export function tAccount(txs: Transaction[], month: string, ctx: BalanceContext): TAccount {
  const f = monthFlows(txs, month, ctx)
  const carry = carryInto(txs, month, ctx)
  const rest = carry + monthResult(f)

  const haben: TLine[] = []
  const soll: TLine[] = []

  if (carry > 0) haben.push({ key: 'carry', label: 'Übertrag Vormonat', amount: carry })
  if (carry < 0) soll.push({ key: 'carry', label: 'Fehlbetrag Vormonat', amount: -carry, tone: 'warn' })
  haben.push({ key: 'salary', label: 'Gehalt', amount: f.salary })
  haben.push({ key: 'loan', label: 'Leihe', amount: f.loanIn })
  haben.push({ key: 'other', label: 'Sonstiges', amount: f.otherIn })
  if (f.savings < 0) haben.push({ key: 'unsave', label: 'Aus Ersparnissen', amount: -f.savings })

  soll.push({
    key: 'expenses',
    label: 'Ausgaben',
    amount: f.expenses,
    children: Object.entries(f.expensesByCat)
      .map(([key, amount]) => ({ key, amount }))
      .sort((a, b) => b.amount - a.amount),
  })
  soll.push({ key: 'repayment', label: 'Tilgung', amount: f.repayment })
  if (f.lent > 0) soll.push({ key: 'lent', label: 'Verliehen', amount: f.lent })
  soll.push({ key: 'savings', label: 'Sparen', amount: Math.max(0, f.savings) })

  // Ausgleich: Rest auf die kleinere Seite
  if (rest > 0) soll.push({ key: 'rest', label: 'Saldo', amount: rest, tone: 'gold' })
  if (rest < 0) haben.push({ key: 'rest', label: 'Fehlbetrag', amount: -rest, tone: 'warn' })

  const total = haben.reduce((s, l) => s + l.amount, 0)
  return { soll, haben, total, rest, carry, flows: f }
}

// ── Finanzaufteilung ────────────────────────────────────────

export interface PotResult {
  pot: Pot
  /** Soll-Betrag = Ziel-% vom Einkommen */
  target: number
  /** Ist-Betrag */
  actual: number
  /** Ist in Prozent vom Einkommen */
  actualPercent: number
}

/**
 * Soll vs. Ist je Topf. Basis = Einkommen des Monats (Gehalt + Sonstiges;
 * geliehenes Geld und Übertrag zählen nicht als Einkommen).
 */
export function potReport(f: MonthFlows, pots: Pot[]) {
  const income = f.salary + f.otherIn
  const assigned = new Set(pots.flatMap((p) => p.categoryIds))
  const results: PotResult[] = pots.map((pot) => {
    let actual = 0
    for (const id of pot.categoryIds) actual += f.expensesByCat[id] ?? 0
    if (pot.includeRepayments) actual += f.repayment
    if (pot.includeSavings) actual += Math.max(0, f.savings)
    return {
      pot,
      target: Math.round((income * pot.percent) / 100),
      actual,
      actualPercent: income > 0 ? (actual / income) * 100 : 0,
    }
  })
  // Ausgaben in Kategorien, die keinem Topf zugeordnet sind
  let unassigned = 0
  for (const [id, amount] of Object.entries(f.expensesByCat)) if (!assigned.has(id)) unassigned += amount
  return { income, results, unassigned }
}
