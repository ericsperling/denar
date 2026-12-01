// Ledger: alle Buchungen nach Monat, mit Filtern und Suche.
// Tippen auf eine Buchung öffnet sie zum Bearbeiten (im CASHFLOW-Formular).
import { useState } from 'react'
import { ArrowLeftRight, ChevronLeft, ChevronRight, HandCoins, Repeat, Search, X, type LucideIcon } from 'lucide-react'
import type { Transaction, TxType } from '../../db/types'
import { Amount, Chip } from '../../components/ui'
import { iconFor } from '../../components/icons'
import { useAccounts, useCategories, useDebts, useGoals, useTransactions } from '../../lib/hooks'
import { debtTxTitle } from '../../lib/debts'
import { centsToKeypad, euro } from '../../lib/money'
import { dayLabel, monthKey, monthLabel, shiftMonth } from '../../lib/dates'
import { go } from '../../lib/router'

type TypeFilter = 'all' | TxType

// Merkt sich Monat/Suche/Filter, solange die App offen ist – damit man nach dem
// Bearbeiten einer Buchung wieder am selben Platz landet.
const memory = { month: monthKey(new Date()), query: '', typeFilter: 'all' as TypeFilter }

export function Ledger({ initialAccount }: { initialAccount: string }) {
  const txs = useTransactions()
  const accounts = useAccounts()
  const categories = useCategories()
  const debts = useDebts()
  const goals = useGoals()

  const [month, setMonth] = useState(memory.month)
  const [query, setQuery] = useState(memory.query)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(memory.typeFilter)
  Object.assign(memory, { month, query, typeFilter })
  const [accountFilter, setAccountFilter] = useState(initialAccount)

  const accName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? '?'
  const cat = (id?: string) => categories.find((c) => c.id === id)

  /** Titel und Icon einer Buchung (Umbuchung, Schuld/Forderung oder Kategorie) */
  function look(t: Transaction): { title: string; icon: LucideIcon } {
    if (t.type === 'transfer') {
      // aufs Depot = Sparen, vom Depot weg = Entnahme, sonst normale Umbuchung
      const isDepot = (id?: string) => accounts.find((a) => a.id === id)?.kind === 'depot'
      const base = isDepot(t.toAccountId) && !isDepot(t.accountId) ? 'Sparen' : isDepot(t.accountId) && !isDepot(t.toAccountId) ? 'Entnahme' : 'Umbuchung'
      const goal = goals.find((g) => g.id === t.goalId)
      return { title: goal ? `${base} · ${goal.name}` : base, icon: ArrowLeftRight }
    }
    const c = cat(t.categoryId)
    if (t.debtId) return { title: debtTxTitle(t, debts.find((d) => d.id === t.debtId)), icon: c ? iconFor(c.icon) : HandCoins }
    return { title: c?.name ?? 'Ohne Kategorie', icon: iconFor(c?.icon) }
  }

  // Suchtext einer Buchung: Titel, Notiz, Konten, Betrag, PayPal
  function haystack(t: Transaction) {
    return [
      look(t).title,
      t.note,
      accName(t.accountId),
      t.toAccountId && accName(t.toAccountId),
      euro(t.amount),
      centsToKeypad(t.amount),
      t.paypal && 'PayPal',
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  }

  const q = query.trim().toLowerCase()
  const list = txs
    // Bei Suche: alle Monate durchsuchen, sonst nur der gewählte Monat
    .filter((t) => (q ? haystack(t).includes(q) : t.date.startsWith(month)))
    .filter((t) => typeFilter === 'all' || t.type === typeFilter)
    .filter((t) => !accountFilter || t.accountId === accountFilter || t.toAccountId === accountFilter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)

  // nach Tag gruppieren
  const days: { date: string; items: Transaction[] }[] = []
  for (const t of list) {
    const last = days[days.length - 1]
    if (last?.date === t.date) last.items.push(t)
    else days.push({ date: t.date, items: [t] })
  }

  let income = 0
  let expense = 0
  for (const t of list) {
    if (t.type === 'income') income += t.amount
    if (t.type === 'expense') expense += t.amount
  }

  return (
    <div className="space-y-3 pt-1">
      {/* Monat wählen */}
      {!q && (
        <div className="flex items-center justify-between">
          <button onClick={() => setMonth(shiftMonth(month, -1))} className="press grid h-10 w-10 place-items-center text-gold" aria-label="Vormonat">
            <ChevronLeft size={22} strokeWidth={1.5} />
          </button>
          <span className="font-serif text-xl font-semibold text-paper">{monthLabel(month)}</span>
          <button onClick={() => setMonth(shiftMonth(month, 1))} className="press grid h-10 w-10 place-items-center text-gold" aria-label="Nächster Monat">
            <ChevronRight size={22} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Suche */}
      <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3">
        <Search size={17} className="shrink-0 text-mute" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Suchen (alle Monate)"
          className="w-full bg-transparent py-2.5 text-paper outline-none placeholder:text-faint"
        />
        {query && (
          <button onClick={() => setQuery('')} className="press text-mute" aria-label="Suche leeren">
            <X size={17} />
          </button>
        )}
      </div>

      {/* Filter */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(
          [
            ['all', 'Alle'],
            ['expense', 'Ausgaben'],
            ['income', 'Einnahmen'],
            ['transfer', 'Umbuchungen'],
          ] as [TypeFilter, string][]
        ).map(([v, l]) => (
          <Chip key={v} active={typeFilter === v} onClick={() => setTypeFilter(v)}>
            {l}
          </Chip>
        ))}
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Chip active={!accountFilter} onClick={() => setAccountFilter('')}>
          Alle Konten
        </Chip>
        {accounts
          .filter((a) => !a.archived || a.id === accountFilter)
          .map((a) => (
            <Chip key={a.id} active={accountFilter === a.id} onClick={() => setAccountFilter(a.id)}>
              {a.name}
            </Chip>
          ))}
      </div>

      {/* Summen der angezeigten Buchungen */}
      <div className="flex justify-between px-1 pt-1 text-sm">
        <span className="text-mute">
          Einnahmen <Amount cents={income} tone="income" className="ml-1 text-lg" />
        </span>
        <span className="text-mute">
          Ausgaben <Amount cents={expense} tone="expense" className="ml-1 text-lg" />
        </span>
      </div>

      {days.length === 0 && (
        <p className="py-16 text-center text-sm text-mute">{q ? 'Nichts gefunden.' : 'Keine Buchungen in diesem Monat.'}</p>
      )}

      {days.map((d) => (
        <section key={d.date}>
          <div className="label mb-1.5 px-1">{dayLabel(d.date)}</div>
          <div className="card divide-y divide-line overflow-hidden">
            {d.items.map((t) => (
              <Row key={t.id} t={t} {...look(t)} accName={accName} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** Eine Buchungszeile */
function Row({
  t,
  title,
  icon: Icon,
  accName,
}: {
  t: Transaction
  title: string
  icon: LucideIcon
  accName: (id?: string) => string
}) {
  const isTransfer = t.type === 'transfer'
  const sub = isTransfer ? `${accName(t.accountId)} → ${accName(t.toAccountId)}` : accName(t.accountId)

  return (
    <button onClick={() => go(`/cashflow?edit=${t.id}`)} className="press flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-card-hi">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line ${t.type === 'income' ? 'text-gold' : 'text-mute'}`}>
        <Icon size={18} strokeWidth={1.5} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] text-paper">{title}</span>
          {t.source === 'recurring' && <Repeat size={12} className="shrink-0 text-gold/70" aria-label="automatisch gebucht" />}
          {t.paypal && <span className="shrink-0 rounded border border-gold/40 px-1 text-[10px] tracking-wide text-gold">PayPal</span>}
        </div>
        <div className="truncate text-xs text-mute">
          {sub}
          {t.note && ` · ${t.note}`}
        </div>
      </div>
      <Amount
        cents={t.type === 'expense' ? -t.amount : t.amount}
        signed={!isTransfer}
        tone={t.type === 'income' ? 'income' : isTransfer ? 'muted' : 'expense'}
        className="shrink-0 text-xl"
      />
    </button>
  )
}
