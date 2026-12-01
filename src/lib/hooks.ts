// Live-Abfragen: Komponenten aktualisieren sich automatisch,
// sobald sich die Datenbank ändert (dexie-react-hooks).
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Account, Category, Debt, Goal, Pot, Recurring, Transaction } from '../db/types'
import { accountBalances, netWorth } from './balances'
import { debtTotals } from './debts'

const noAccounts: Account[] = []
const noCategories: Category[] = []
const noTxs: Transaction[] = []
const noRecurring: Recurring[] = []
const noDebts: Debt[] = []
const noGoals: Goal[] = []
const noPots: Pot[] = []

/** Alle Konten (auch archivierte), sortiert */
export function useAccounts(): Account[] {
  return useLiveQuery(() => db.accounts.orderBy('order').toArray()) ?? noAccounts
}

/** Alle Kategorien in Grundreihenfolge */
export function useCategories(): Category[] {
  return useLiveQuery(() => db.categories.toArray().then((c) => c.sort((a, b) => a.order - b.order))) ?? noCategories
}

/** Alle Buchungen. Für eine private App mit einigen tausend Einträgen völlig ausreichend schnell. */
export function useTransactions(): Transaction[] {
  return useLiveQuery(() => db.transactions.toArray()) ?? noTxs
}

/** Alle wiederkehrenden Buchungen */
export function useRecurring(): Recurring[] {
  return useLiveQuery(() => db.recurring.toArray()) ?? noRecurring
}

/** Alle Schulden und Forderungen, neueste zuerst */
export function useDebts(): Debt[] {
  return useLiveQuery(() => db.debts.toArray().then((d) => d.sort((a, b) => b.date.localeCompare(a.date)))) ?? noDebts
}

/** Alle Sparziele (älteste zuerst) */
export function useGoals(): Goal[] {
  return useLiveQuery(() => db.goals.toArray().then((g) => g.sort((a, b) => a.createdAt - b.createdAt))) ?? noGoals
}

/** Töpfe der Finanzaufteilung, sortiert */
export function usePots(): Pot[] {
  return useLiveQuery(() => db.pots.orderBy('order').toArray()) ?? noPots
}

/**
 * Konten + Salden + Net Worth in einem.
 * Net Worth = Konten (inkl. Depot) − offene Schulden + offene Forderungen.
 * (Verliehenes Geld gehört dir ja noch – sonst würde Verleihen den Net Worth senken.)
 */
export function useBalances() {
  const accounts = useAccounts()
  const txs = useTransactions()
  const debts = useDebts()
  const balances = accountBalances(accounts, txs)
  const accountsTotal = netWorth(accounts, balances)
  const open = debtTotals(debts, txs)
  return {
    accounts,
    txs,
    debts,
    balances,
    accountsTotal,
    openDebt: open.debt,
    openClaim: open.claim,
    netWorth: accountsTotal - open.debt + open.claim,
  }
}
