// CASHFLOW – Schnellbuchung. Ziel: Betrag tippen → Kategorie → Buchen, unter 5 Sekunden.
// Wird auch zum Bearbeiten einer bestehenden Buchung benutzt (editId).
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, Check, ChevronDown, Delete, RotateCcw } from 'lucide-react'
import { db, newId } from '../db/db'
import type { Transaction, TxType } from '../db/types'
import { Chip, Header, Segmented, inputClass } from '../components/ui'
import { iconFor } from '../components/icons'
import { useAccounts, useCategories, useGoals } from '../lib/hooks'
import { isSavingsTransfer } from '../lib/goals'
import { centsToKeypad, euro, keypadToCents } from '../lib/money'
import { todayISO } from '../lib/dates'
import { haptic } from '../lib/haptic'
import { goBack } from '../lib/router'

const MAX_EURO_DIGITS = 7 // bis 9.999.999 €

export function Cashflow({ editId }: { editId?: string }) {
  const accounts = useAccounts().filter((a) => !a.archived)
  const categories = useCategories()
  const allGoals = useGoals()
  // letzte selbst getippte Buchung für „Wiederholen" (keine Auto-Buchungen, keine Schulden-Zahlungen)
  const lastTx = useLiveQuery(() =>
    db.transactions
      .orderBy('createdAt')
      .reverse()
      .filter((t) => t.source !== 'recurring' && !t.debtId)
      .first(),
  )

  const [type, setType] = useState<TxType>('expense')
  const [amount, setAmount] = useState('') // Text der Zahlentastatur, z. B. „12,5"
  const [accountId, setAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [categoryId, setCategoryId] = useState<string>()
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [paypal, setPaypal] = useState(false)
  const [goalId, setGoalId] = useState<string>() // Umbuchung zu TR → Sparziel
  const [showMore, setShowMore] = useState(false)
  const [done, setDone] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const original = useRef<Transaction | null>(null) // beim Bearbeiten: die alte Buchung

  const defaultAccount = accounts.find((a) => a.isDefault) ?? accounts[0]

  /** Formular mit einer bestehenden Buchung füllen (Bearbeiten oder Wiederholen) */
  function fill(t: Transaction, keepDate: boolean) {
    setType(t.type)
    setAmount(centsToKeypad(t.amount))
    setAccountId(t.accountId)
    setToAccountId(t.toAccountId ?? accounts.find((a) => a.id !== t.accountId)?.id ?? '')
    setCategoryId(t.categoryId)
    setNote(t.note ?? '')
    setPaypal(!!t.paypal)
    setGoalId(t.goalId)
    if (keepDate) setDate(t.date)
    if (keepDate && (t.note || t.paypal || t.date !== todayISO())) setShowMore(true)
  }

  // Startwerte setzen, sobald die Konten geladen sind (nur einmal)
  const started = useRef(false)
  useEffect(() => {
    if (started.current || !defaultAccount) return
    started.current = true
    if (editId) {
      db.transactions.get(editId).then((t) => {
        if (!t) return goBack('/vault/ledger')
        original.current = t
        fill(t, true)
      })
    } else {
      setAccountId(defaultAccount.id)
      setToAccountId(accounts.find((a) => a.id !== defaultAccount.id)?.id ?? '')
    }
  })

  // ── Zahlentastatur ────────────────────────────────────────
  function press(key: string) {
    setAmount((cur) => {
      if (key === 'back') return cur.slice(0, -1)
      if (key === ',') return cur.includes(',') ? cur : (cur || '0') + ','
      // Ziffer
      const [eur, ct] = cur.split(',')
      if (ct !== undefined && ct.length >= 2) return cur // max. 2 Nachkommastellen
      if (ct === undefined && eur.length >= MAX_EURO_DIGITS) return cur
      if (cur === '0') return key // keine führende Null
      return cur + key
    })
  }

  // Langes Drücken auf ⌫ löscht alles
  const clearTimer = useRef<number>(undefined)
  const startClear = () => (clearTimer.current = window.setTimeout(() => setAmount(''), 450))
  const stopClear = () => window.clearTimeout(clearTimer.current)

  // ── Typ wechseln ──────────────────────────────────────────
  function changeType(t: TxType) {
    setType(t)
    // Kategorie passt nicht mehr zu Einnahme/Ausgabe → zurücksetzen
    const cat = categories.find((c) => c.id === categoryId)
    if (!cat || t === 'transfer' || cat.kind !== t) setCategoryId(undefined)
    if (t === 'transfer' && toAccountId === accountId) {
      setToAccountId(accounts.find((a) => a.id !== accountId)?.id ?? '')
    }
  }

  // Umbuchung: Von und Nach dürfen nicht gleich sein → ggf. tauschen
  function pickFrom(id: string) {
    if (id === toAccountId) setToAccountId(accountId)
    setAccountId(id)
  }
  function pickTo(id: string) {
    if (id === accountId) setAccountId(toAccountId)
    setToAccountId(id)
  }

  function togglePaypal() {
    // PayPal ist kein eigenes Konto: Zahlungen laufen über Revolut (= Standardkonto)
    if (!paypal && defaultAccount) setAccountId(defaultAccount.id)
    setPaypal(!paypal)
  }

  // ── Speichern ─────────────────────────────────────────────
  const cents = keypadToCents(amount)
  const isTransfer = type === 'transfer'
  const goals = allGoals.filter((g) => !g.archived || g.id === goalId)
  // Ziel-Zuordnung nur bei Umbuchungen zum/vom Depot-Konto (z. B. Trade Republic)
  const canGoal = isTransfer && !!accountId && !!toAccountId && isSavingsTransfer(accountId, toAccountId, accounts) && goals.length > 0
  // Buchungen zu einer Schuld/Forderung brauchen keine Kategorie
  const debtId = original.current?.debtId
  const valid =
    cents > 0 &&
    !!accountId &&
    (isTransfer ? !!toAccountId && toAccountId !== accountId : !!categoryId || !!debtId)

  async function save() {
    if (!valid || done) return
    haptic() // direkt im Tipp-Ereignis, sonst geht es auf dem iPhone nicht
    const tx: Transaction = {
      id: original.current?.id ?? newId(),
      type,
      amount: cents,
      accountId,
      toAccountId: isTransfer ? toAccountId : undefined,
      categoryId: isTransfer ? undefined : categoryId,
      date: date || todayISO(),
      note: note.trim() || undefined,
      paypal: !isTransfer && paypal ? true : undefined,
      createdAt: original.current?.createdAt ?? Date.now(),
      source: original.current?.source ?? 'manual',
      // Verknüpfungen beim Bearbeiten behalten
      recurringId: original.current?.recurringId,
      debtId: isTransfer ? undefined : debtId,
      goalId: canGoal ? goalId : undefined,
    }
    await db.transaction('rw', db.transactions, db.categories, async () => {
      await db.transactions.put(tx)
      if (tx.categoryId) await db.categories.update(tx.categoryId, { lastUsedAt: Date.now() })
    })
    setDone(true)
    setTimeout(() => goBack(editId ? '/vault/ledger' : '/'), 650)
  }

  async function remove() {
    if (!editId) return
    if (!confirmDelete) return setConfirmDelete(true) // erst nachfragen
    haptic()
    await db.transactions.delete(editId)
    goBack('/vault/ledger')
  }

  // Am PC: Zahlen, Komma, ⌫ und Enter über die echte Tastatur
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === ',' || e.key === '.') press(',')
      else if (e.key === 'Backspace') press('back')
      else if (e.key === 'Enter') saveRef.current()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // Kategorien der passenden Art, zuletzt benutzte zuerst
  const kind = type === 'income' ? 'income' : 'expense'
  const cats = categories
    .filter((c) => c.kind === kind && !c.id.startsWith('unrecorded')) // „Nicht erfasst" nur für Reconcile
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt || a.order - b.order)

  const lastCat = categories.find((c) => c.id === lastTx?.categoryId)

  // Betragsanzeige: Tausenderpunkte, Komma und Nachkommastellen wie getippt
  const [eurPart, ctPart] = amount.split(',')
  const shown = amount
    ? Number(eurPart || 0).toLocaleString('de-DE') + (ctPart !== undefined ? ',' + ctPart : '')
    : '0'
  const amountColor = !amount ? 'text-faint' : type === 'income' ? 'text-gold' : isTransfer ? 'text-mute' : 'text-paper'

  return (
    <div className="flex h-full flex-col">
      <Header title={editId ? 'BEARBEITEN' : 'CASHFLOW'} back={editId ? '/vault/ledger' : '/'} />

      {/* oberer Teil – scrollt, falls „Details" aufgeklappt ist */}
      <div className="no-scrollbar flex-1 overflow-y-auto px-4">
        <Segmented
          value={type}
          onChange={changeType}
          options={[
            { value: 'expense', label: 'Ausgabe' },
            { value: 'income', label: 'Einnahme' },
            { value: 'transfer', label: 'Umbuchung' },
          ]}
        />

        {/* Betrag */}
        <div className={`num no-blur py-5 text-center text-[56px] leading-none ${amountColor}`} data-testid="amount">
          {type === 'expense' && amount ? '−' : type === 'income' && amount ? '+' : ''}
          {shown}
          <span className="ml-1 text-[34px]">€</span>
        </div>

        {/* Konten */}
        {isTransfer ? (
          <div className="space-y-2">
            <AccountRow label="Von" accounts={accounts} value={accountId} onPick={pickFrom} />
            <AccountRow label="Nach" accounts={accounts} value={toAccountId} onPick={pickTo} />
            {canGoal && (
              <div className="flex items-center gap-2">
                <span className="label w-12 shrink-0">Ziel</span>
                <div className="no-scrollbar flex gap-2 overflow-x-auto">
                  <Chip active={!goalId} onClick={() => setGoalId(undefined)}>
                    Keins
                  </Chip>
                  {goals.map((g) => (
                    <Chip key={g.id} active={goalId === g.id} onClick={() => setGoalId(g.id)}>
                      {g.name}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <AccountRow label="Konto" accounts={accounts} value={accountId} onPick={setAccountId} />
        )}

        {debtId && !isTransfer && (
          <p className="mt-3 text-center text-xs text-gold/80">Gehört zu einer Schuld / Forderung (Debts & Claims)</p>
        )}

        {/* Kategorien als Icons – zwei Reihen, seitlich wischbar */}
        {!isTransfer && (
          <div className="no-scrollbar -mx-4 mt-4 grid auto-cols-[70px] grid-flow-col grid-rows-2 gap-x-1 gap-y-3 overflow-x-auto px-3">
            {cats.map((c) => {
              const Icon = iconFor(c.icon)
              const active = c.id === categoryId
              return (
                <button key={c.id} onClick={() => setCategoryId(c.id)} aria-label={c.name} aria-pressed={active} className="press flex w-[70px] shrink-0 flex-col items-center gap-1.5">
                  <span
                    className={`grid h-[52px] w-[52px] place-items-center rounded-full border transition-colors ${
                      active ? 'border-gold bg-gold/15 text-gold' : 'border-line bg-card text-mute'
                    }`}
                  >
                    <Icon size={22} strokeWidth={1.5} />
                  </span>
                  <span className={`w-full truncate text-center text-[11px] ${active ? 'text-gold' : 'text-mute'}`}>{c.name}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Wiederholen + Details */}
        <div className="mt-4 flex items-center gap-2">
          {!editId && lastTx && (
            <button onClick={() => fill(lastTx, false)} className="press flex min-w-0 items-center gap-2 rounded-full border border-line px-3.5 py-2 text-sm text-mute">
              <RotateCcw size={15} className="shrink-0 text-gold" />
              <span className="truncate">
                {euro(lastTx.amount)} · {lastTx.type === 'transfer' ? 'Umbuchung' : lastCat?.name}
              </span>
            </button>
          )}
          <button
            onClick={() => setShowMore(!showMore)}
            className="press ml-auto flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-sm text-mute"
          >
            Details
            <ChevronDown size={16} className={`transition-transform ${showMore ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Aufklappbar: Datum, Notiz, PayPal */}
        {showMore && (
          <div className="animate-rise mt-2 space-y-3 pb-3">
            <div className="flex gap-2">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputClass} flex-1`} aria-label="Datum" />
              {!isTransfer && (
                <button
                  onClick={togglePaypal}
                  className={`press shrink-0 rounded-xl border px-4 text-sm ${paypal ? 'border-gold bg-gold/15 text-gold' : 'border-line text-mute'}`}
                >
                  PayPal
                </button>
              )}
            </div>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz" className={inputClass} />
            {editId && (
              <button onClick={remove} className={`press w-full rounded-xl border py-3 text-sm ${confirmDelete ? 'border-warn bg-warn/15 text-warn' : 'border-warn/30 text-warn/80'}`}>
                {confirmDelete ? 'Wirklich löschen? Nochmal tippen' : 'Buchung löschen'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Eigene große Zahlentastatur + Buchen-Button */}
      <div className="safe-bottom border-t border-line bg-ink px-3 pt-2">
        <div className="grid grid-cols-3 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map((k) => (
            <button key={k} onClick={() => press(k)} className="press num no-blur h-[54px] rounded-2xl text-[28px] text-paper active:bg-card-hi">
              {k}
            </button>
          ))}
          <button
            onClick={() => press('back')}
            onPointerDown={startClear}
            onPointerUp={stopClear}
            onPointerLeave={stopClear}
            className="press grid h-[54px] place-items-center rounded-2xl text-mute active:bg-card-hi"
            aria-label="Löschen"
          >
            <Delete size={24} strokeWidth={1.5} />
          </button>
        </div>
        <button
          onClick={save}
          disabled={!valid}
          className="press mt-2 h-14 w-full rounded-2xl bg-gold text-base font-semibold tracking-[0.2em] text-ink transition-opacity disabled:opacity-25"
        >
          {editId ? 'SPEICHERN' : 'BUCHEN'}
        </button>
      </div>

      {/* Bestätigung nach dem Speichern */}
      {done && (
        <div className="animate-fade fixed inset-0 z-50 grid place-items-center bg-ink/85">
          <div className="animate-pop flex flex-col items-center gap-3">
            <span className="grid h-20 w-20 place-items-center rounded-full border border-gold text-gold">
              {isTransfer ? <ArrowLeftRight size={34} strokeWidth={1.4} /> : <Check size={38} strokeWidth={1.4} />}
            </span>
            <span className="num text-2xl text-gold">{euro(cents)}</span>
            <span className="label">{editId ? 'Gespeichert' : 'Gebucht'}</span>
          </div>
        </div>
      )}
    </div>
  )
}

/** Eine Reihe Konto-Chips mit kleiner Beschriftung links */
function AccountRow({
  label,
  accounts,
  value,
  onPick,
}: {
  label: string
  accounts: { id: string; name: string }[]
  value: string
  onPick: (id: string) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="label w-12 shrink-0">{label}</span>
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {accounts.map((a) => (
          <Chip key={a.id} active={a.id === value} onClick={() => onPick(a.id)}>
            {a.name}
          </Chip>
        ))}
      </div>
    </div>
  )
}
