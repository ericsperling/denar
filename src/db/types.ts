// ─────────────────────────────────────────────────────────────
// Datenmodell von DENAR.
// Grundregel: ALLE Beträge sind Cent als ganze Zahl (Integer).
// 12,50 € → 1250. So gibt es keine Rundungsfehler.
// Datumsangaben als Text 'YYYY-MM-DD' (lokales Datum, ohne Uhrzeit).
// ─────────────────────────────────────────────────────────────

/** bank = normales Konto · depot = Konto mit zusätzlichem, manuell gepflegtem Depotwert (Trade Republic) */
export type AccountKind = 'bank' | 'depot'

export interface Account {
  id: string
  name: string
  /** kurze Beschreibung, z. B. „Gehalt, Daueraufträge" */
  purpose: string
  kind: AccountKind
  /** Kontostand zu Beginn der Erfassung in DENAR (Cent, darf negativ sein) */
  startBalance: number
  /** nur bei kind = 'depot': aktueller Depotwert, manuell eingetippt (Cent) */
  depotValue: number
  /** Standardkonto für CASHFLOW (genau eines) */
  isDefault: boolean
  /** Reihenfolge in Listen */
  order: number
  /** ausgeblendet (statt löschen, wenn schon Buchungen existieren) */
  archived: boolean
}

export type CategoryKind = 'expense' | 'income'

export interface Category {
  id: string
  name: string
  /** Name eines Icons aus src/components/icons.ts */
  icon: string
  kind: CategoryKind
  /** feste Grundreihenfolge (für Kategorien, die noch nie benutzt wurden) */
  order: number
  /** Zeitstempel der letzten Benutzung → „zuletzt benutzte zuerst" */
  lastUsedAt: number
}

/** expense = Ausgabe · income = Einnahme · transfer = Umbuchung zwischen eigenen Konten */
export type TxType = 'expense' | 'income' | 'transfer'

export interface Transaction {
  id: string
  type: TxType
  /** immer positiv (Cent). Die Richtung ergibt sich aus `type`. */
  amount: number
  /** Konto der Buchung; bei Umbuchung das Quellkonto */
  accountId: string
  /** nur bei Umbuchung: Zielkonto */
  toAccountId?: string
  /** bei Ausgabe/Einnahme Pflicht, bei Umbuchung leer */
  categoryId?: string
  date: string
  note?: string
  /** Zahlung lief über PayPal (gebucht wird trotzdem auf Revolut) */
  paypal?: boolean
  createdAt: number
  /** Herkunft der Buchung */
  source?: 'manual' | 'recurring' | 'reconcile'
  /** automatisch aus diesem Recurring-Eintrag gebucht */
  recurringId?: string
  /** gehört zu dieser Schuld / Forderung (Auszahlung oder Rückzahlung) */
  debtId?: string
  /** Umbuchung zum/vom Depot-Konto, die einem Sparziel zugeordnet ist */
  goalId?: string
}

// ── Recurring ────────────────────────────────────────────────

/** Rhythmus einer wiederkehrenden Buchung */
export type Rhythm = 'weekly' | 'monthly' | 'quarterly' | 'halfyearly' | 'yearly'

/** salary = Gehalt · standing = Dauerauftrag · subscription = Abo · installment = Rate */
export type RecurringKind = 'salary' | 'standing' | 'subscription' | 'installment'

export interface Recurring {
  id: string
  name: string
  kind: RecurringKind
  type: TxType
  amount: number
  accountId: string
  /** nur bei Umbuchung */
  toAccountId?: string
  categoryId?: string
  rhythm: Rhythm
  /** Tag im Monat (1–31; im Februar z. B. automatisch der letzte Tag). Bei wöchentlich ohne Bedeutung. */
  day: number
  /** erste mögliche Buchung (YYYY-MM-DD). Bei wöchentlich bestimmt es den Wochentag. */
  startDate: string
  /** letzte mögliche Buchung (optional) */
  endDate?: string
  paused: boolean
  /** bis zu diesem Datum ist schon gebucht → schützt vor Duplikaten */
  lastBookedDate?: string
  /** Rate zu einer Schuld: Buchungen zählen als Rückzahlung */
  debtId?: string
  /** Sparplan-Umbuchung → zählt für dieses Sparziel */
  goalId?: string
  createdAt: number
}

// ── Debts & Claims ───────────────────────────────────────────

/** debt = ich habe Geld geliehen (ich schulde) · claim = ich habe Geld verliehen (mir wird geschuldet) */
export type DebtDirection = 'debt' | 'claim'

export interface Debt {
  id: string
  direction: DebtDirection
  /** bei wem / an wen */
  person: string
  /** ursprünglicher Betrag (Cent) */
  amount: number
  /** Datum des Leihens */
  date: string
  /** Fälligkeit (optional) */
  dueDate?: string
  note?: string
  /** von Hand als erledigt markiert (z. B. erlassen) – Zeitstempel */
  settledAt?: number
  createdAt: number
}

// ── Goals ────────────────────────────────────────────────────

export interface Goal {
  id: string
  name: string
  /** Zielbetrag (Cent) */
  target: number
  /** schon vorher gespart (Cent) – zählt zum Fortschritt dazu */
  initialAmount: number
  /** bis wann? (optional) */
  targetDate?: string
  archived: boolean
  createdAt: number
}

// ── Finanzaufteilung ─────────────────────────────────────────

/** Topf der Finanzaufteilung, z. B. „Fixkosten 50 %" */
export interface Pot {
  id: string
  name: string
  /** Ziel-Anteil am Einkommen in Prozent */
  percent: number
  /** Ausgaben-Kategorien, die in diesen Topf zählen */
  categoryIds: string[]
  /** Tilgungen von Schulden zählen hier mit */
  includeRepayments: boolean
  /** Sparen (Umbuchungen aufs Depot-Konto) zählt hier mit */
  includeSavings: boolean
  order: number
}

/** einfacher Schlüssel-Wert-Speicher für Einstellungen */
export interface Setting {
  key: string
  value: unknown
}
