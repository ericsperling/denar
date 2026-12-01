// Startdaten beim ersten Öffnen: die drei Konten und Standard-Kategorien.
// Alles davon ist später in den Einstellungen änderbar.
import type { Transaction as DexieTx } from 'dexie'
import type { Account, Category, Pot } from './types'

const accounts: Account[] = [
  { id: 'vr', name: 'VR-Bank', purpose: 'Gehalt, Daueraufträge', kind: 'bank', startBalance: 0, depotValue: 0, isDefault: false, order: 0, archived: false },
  { id: 'revolut', name: 'Revolut', purpose: 'Alltag', kind: 'bank', startBalance: 0, depotValue: 0, isDefault: true, order: 1, archived: false },
  { id: 'tr', name: 'Trade Republic', purpose: 'Sparen, Depot', kind: 'depot', startBalance: 0, depotValue: 0, isDefault: false, order: 2, archived: false },
]

// [id, Name, Icon, Art]
const cats: [string, string, string, Category['kind']][] = [
  ['groceries', 'Lebensmittel', 'cart', 'expense'],
  ['eating', 'Essen & Trinken', 'food', 'expense'],
  ['coffee', 'Café & Snacks', 'coffee', 'expense'],
  ['transport', 'Mobilität', 'train', 'expense'],
  ['car', 'Auto & Tanken', 'fuel', 'expense'],
  ['shopping', 'Shopping', 'bag', 'expense'],
  ['clothes', 'Kleidung', 'shirt', 'expense'],
  ['living', 'Wohnen', 'house', 'expense'],
  ['subscriptions', 'Abos', 'repeat', 'expense'],
  ['phone', 'Handy & Internet', 'phone', 'expense'],
  ['health', 'Gesundheit', 'health', 'expense'],
  ['sport', 'Sport', 'sport', 'expense'],
  ['leisure', 'Freizeit', 'game', 'expense'],
  ['going-out', 'Ausgehen', 'beer', 'expense'],
  ['travel', 'Reisen', 'plane', 'expense'],
  ['gifts', 'Geschenke', 'gift', 'expense'],
  ['education', 'Bildung', 'education', 'expense'],
  ['other-out', 'Sonstiges', 'more', 'expense'],
  ['unrecorded-out', 'Nicht erfasst', 'question', 'expense'],
  // Einnahmen – passend zur späteren Monatsbilanz (Haben-Seite)
  ['salary', 'Gehalt', 'salary', 'income'],
  ['loan-in', 'Leihe', 'handcoins', 'income'],
  ['other-in', 'Sonstiges', 'sparkles', 'income'],
  ['unrecorded-in', 'Nicht erfasst', 'question', 'income'],
]

/** Finanzaufteilung nach der 50/30/20-Regel – in Balance frei änderbar */
export function defaultPots(): Pot[] {
  return [
    {
      id: 'fix', name: 'Fixkosten', percent: 50, order: 0, includeRepayments: true, includeSavings: false,
      categoryIds: ['living', 'subscriptions', 'phone', 'health', 'education'],
    },
    {
      id: 'life', name: 'Leben', percent: 30, order: 1, includeRepayments: false, includeSavings: false,
      categoryIds: ['groceries', 'eating', 'coffee', 'transport', 'car', 'shopping', 'clothes', 'sport', 'leisure', 'going-out', 'travel', 'gifts', 'other-out', 'unrecorded-out'],
    },
    { id: 'save', name: 'Sparen', percent: 20, order: 2, includeRepayments: false, includeSavings: true, categoryIds: [] },
  ]
}

/** „Nicht erfasst" – für Differenzen beim Kontoabgleich (Reconcile). Kommen mit Version 4 dazu. */
export const reconcileCategories: Category[] = [
  { id: 'unrecorded-out', name: 'Nicht erfasst', icon: 'question', kind: 'expense', order: 18, lastUsedAt: 0 },
  { id: 'unrecorded-in', name: 'Nicht erfasst', icon: 'question', kind: 'income', order: 22, lastUsedAt: 0 },
]

export async function seed(tx: DexieTx) {
  await tx.table('pots').bulkAdd(defaultPots())
  await tx.table('accounts').bulkAdd(accounts)
  await tx.table('categories').bulkAdd(
    cats.map(([id, name, icon, kind], i): Category => ({ id, name, icon, kind, order: i, lastUsedAt: 0 })),
  )
}
