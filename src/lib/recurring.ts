// Recurring: Termine berechnen und fällige Buchungen automatisch anlegen.
import { db } from '../db/db'
import type { Recurring, RecurringKind, Rhythm, Transaction } from '../db/types'
import { addDays, fromISO, toISO, todayISO } from './dates'
import { debtProgress } from './debts'

export const rhythmLabel: Record<Rhythm, string> = {
  weekly: 'wöchentlich',
  monthly: 'monatlich',
  quarterly: 'vierteljährlich',
  halfyearly: 'halbjährlich',
  yearly: 'jährlich',
}

export const kindLabel: Record<RecurringKind, string> = {
  salary: 'Gehalt',
  standing: 'Dauerauftrag',
  subscription: 'Abo',
  installment: 'Rate',
}

const MONTH_STEP: Record<Exclude<Rhythm, 'weekly'>, number> = { monthly: 1, quarterly: 3, halfyearly: 6, yearly: 12 }

/** Wie oft pro Jahr? (für Umrechnung auf Monatsbetrag) */
export const perYear: Record<Rhythm, number> = { weekly: 52, monthly: 12, quarterly: 4, halfyearly: 2, yearly: 1 }

/**
 * Alle Termine eines Eintrags, die NACH `after` und BIS `until` (inklusive) liegen.
 * Monatlich am 31. → in kürzeren Monaten der letzte Tag (z. B. 28.02.).
 */
export function occurrences(r: Recurring, after: string, until: string): string[] {
  const end = r.endDate && r.endDate < until ? r.endDate : until
  const out: string[] = []
  if (r.rhythm === 'weekly') {
    for (let iso = r.startDate; iso <= end; iso = addDays(iso, 7)) {
      if (iso > after) out.push(iso)
    }
    return out
  }
  const step = MONTH_STEP[r.rhythm]
  const start = fromISO(r.startDate)
  for (let k = 0; k < 2000; k++) {
    const y = start.getFullYear()
    const m = start.getMonth() + k * step
    const lastDay = new Date(y, m + 1, 0).getDate()
    const iso = toISO(new Date(y, m, Math.min(r.day, lastDay)))
    if (iso > end) break
    if (iso >= r.startDate && iso > after) out.push(iso)
  }
  return out
}

/** Bis wann gilt der Eintrag als gebucht? (vor dem ersten Mal: Tag vor dem Start) */
function bookedUntil(r: Recurring): string {
  return r.lastBookedDate ?? addDays(r.startDate, -1)
}

/** Nächster offener Termin (oder undefined, wenn beendet) */
export function nextDue(r: Recurring): string | undefined {
  const after = [bookedUntil(r), addDays(todayISO(), -1)].sort()[1] // das spätere von beiden
  return occurrences(r, after, addDays(todayISO(), 800))[0]
}

/** Deterministische ID: derselbe Termin ergibt immer dieselbe Buchungs-ID → keine Duplikate */
export function recurringTxId(r: Recurring, date: string) {
  return `rec-${r.id}-${date}`
}

/**
 * Bucht alle fälligen Termine bis heute – auch verpasste, wenn die App länger zu war.
 * Doppelt geschützt gegen Duplikate:
 *   1. lastBookedDate merkt sich, bis wann gebucht ist
 *   2. feste IDs pro Termin (ein zweiter Lauf überschreibt nur, statt neu anzulegen)
 * Gibt die Anzahl neuer Buchungen zurück.
 */
export async function runAutoBooking(): Promise<number> {
  const today = todayISO()
  return db.transaction('rw', db.recurring, db.transactions, db.debts, async () => {
    let count = 0
    const recs = await db.recurring.toArray()
    for (const r of recs) {
      if (r.paused) continue
      const dates = occurrences(r, bookedUntil(r), today)
      if (dates.length === 0) continue

      for (const date of dates) {
        let amount = r.amount
        // Rate zu einer Schuld: nie mehr zahlen als noch offen ist
        if (r.debtId) {
          const debt = await db.debts.get(r.debtId)
          if (debt) {
            const linked = await db.transactions.where('debtId').equals(debt.id).toArray()
            const { remaining } = debtProgress(debt, linked)
            if (remaining <= 0) break
            amount = Math.min(amount, remaining)
          }
        }
        const id = recurringTxId(r, date)
        if (await db.transactions.get(id)) continue // schon vorhanden
        const tx: Transaction = {
          id,
          type: r.type,
          amount,
          accountId: r.accountId,
          toAccountId: r.type === 'transfer' ? r.toAccountId : undefined,
          categoryId: r.type === 'transfer' ? undefined : r.categoryId,
          date,
          note: r.name,
          createdAt: Date.now(),
          source: 'recurring',
          recurringId: r.id,
          debtId: r.debtId,
          goalId: r.type === 'transfer' ? r.goalId : undefined,
        }
        await db.transactions.add(tx)
        count++
      }
      await db.recurring.update(r.id, { lastBookedDate: dates[dates.length - 1] })
    }
    return count
  })
}

/** Betrag auf einen Monat umgerechnet (für die Übersicht) */
export function monthlyAmount(r: Recurring): number {
  return Math.round((r.amount * perYear[r.rhythm]) / 12)
}
