// Lokale Datenbank (IndexedDB über Dexie). Alles bleibt auf dem Gerät.
import Dexie, { type EntityTable } from 'dexie'
import type { Account, Category, Debt, Goal, Pot, Recurring, Setting, Transaction } from './types'
import { defaultPots, reconcileCategories, seed } from './seed'

export const db = new Dexie('denar') as Dexie & {
  accounts: EntityTable<Account, 'id'>
  categories: EntityTable<Category, 'id'>
  transactions: EntityTable<Transaction, 'id'>
  settings: EntityTable<Setting, 'key'>
  recurring: EntityTable<Recurring, 'id'>
  debts: EntityTable<Debt, 'id'>
  goals: EntityTable<Goal, 'id'>
  pots: EntityTable<Pot, 'id'>
}

// Version 1. Bei späteren Änderungen eine neue version(2) darunter
// anlegen – Dexie migriert dann automatisch.
// Hinter dem Primärschlüssel stehen nur Felder, nach denen gesucht/sortiert wird.
db.version(1).stores({
  accounts: 'id, order',
  categories: 'id, kind, lastUsedAt',
  transactions: 'id, date, accountId, toAccountId, categoryId, type, createdAt',
  settings: 'key',
})

// Version 2 (Phase 2): Recurring, Debts & Claims; Buchungen bekommen Verweise darauf.
// Nur geänderte/neue Tabellen müssen hier stehen.
db.version(2).stores({
  transactions: 'id, date, accountId, toAccountId, categoryId, type, createdAt, recurringId, debtId',
  recurring: 'id, kind',
  debts: 'id, direction',
})

// Version 3 (Phase 3): Sparziele und Töpfe der Finanzaufteilung
db.version(3)
  .stores({
    transactions: 'id, date, accountId, toAccountId, categoryId, type, createdAt, recurringId, debtId, goalId',
    goals: 'id',
    pots: 'id, order',
  })
  .upgrade(async (tx) => {
    // bestehende Datenbank: Standard-Töpfe 50/30/20 anlegen
    if ((await tx.table('pots').count()) === 0) await tx.table('pots').bulkAdd(defaultPots())
  })

// Version 4 (Phase 4): Kategorien „Nicht erfasst" für den Kontoabgleich
db.version(4)
  .stores({})
  .upgrade(async (tx) => {
    for (const c of reconcileCategories) {
      if (!(await tx.table('categories').get(c.id))) await tx.table('categories').add(c)
    }
    // Ausgaben „Nicht erfasst" zählen im Topf „Leben"
    const life = await tx.table('pots').get('life')
    if (life && !life.categoryIds.includes('unrecorded-out')) {
      await tx.table('pots').update('life', { categoryIds: [...life.categoryIds, 'unrecorded-out'] })
    }
  })

// Wird genau einmal ausgeführt: beim allerersten Öffnen der App.
db.on('populate', (tx) => seed(tx))

/** Eindeutige ID. crypto.randomUUID gibt es nur über https/localhost – sonst Ersatz. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}
