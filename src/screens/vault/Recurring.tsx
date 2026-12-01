// Recurring: Gehalt, Daueraufträge, Abos und Raten.
// Fällige Termine werden beim Öffnen der App automatisch gebucht (siehe lib/recurring.ts).
import { useEffect, useState } from 'react'
import { ArrowLeftRight, HandCoins, Pause, Plus } from 'lucide-react'
import { db, newId } from '../../db/db'
import type { Recurring as Rec, RecurringKind, Rhythm, TxType } from '../../db/types'
import {
  AccountChips, Amount, Chip, Field, MoneyInput, PrimaryButton, Segmented, Sheet, ToggleRow, inputClass,
} from '../../components/ui'
import { CategoryPicker } from '../../components/CategoryPicker'
import { iconFor } from '../../components/icons'
import { useAccounts, useCategories, useDebts, useGoals, useRecurring, useTransactions } from '../../lib/hooks'
import { isSavingsTransfer } from '../../lib/goals'
import { kindLabel, monthlyAmount, nextDue, rhythmLabel } from '../../lib/recurring'
import { yearlyCost } from '../../lib/reminders'
import { euro } from '../../lib/money'
import { debtProgress } from '../../lib/debts'
import { addDays, formatDate, fromISO, todayISO } from '../../lib/dates'
import { centsToInput, parseEuro } from '../../lib/money'
import { haptic } from '../../lib/haptic'
import { autoBook } from '../../lib/autobook'
import { go } from '../../lib/router'

const groups: { kind: RecurringKind; title: string }[] = [
  { kind: 'salary', title: 'Gehalt' },
  { kind: 'standing', title: 'Daueraufträge' },
  { kind: 'subscription', title: 'Abos' },
  { kind: 'installment', title: 'Raten' },
]

/** „monatlich am 15." / „wöchentlich (Mo)" */
function scheduleText(r: Rec) {
  if (r.rhythm === 'weekly') {
    return `wöchentlich (${fromISO(r.startDate).toLocaleDateString('de-DE', { weekday: 'short' })})`
  }
  // jährlich: mit Monat (aus dem Startdatum), z. B. „jährlich am 10.12."
  if (r.rhythm === 'yearly') return `jährlich am ${r.day}.${r.startDate.slice(5, 7)}.`
  return `${rhythmLabel[r.rhythm]} am ${r.day}.`
}

export function Recurring({ newForDebt }: { newForDebt?: string }) {
  const recs = useRecurring()
  const accounts = useAccounts()
  const categories = useCategories()
  const [editing, setEditing] = useState<Rec | 'new' | null>(null)
  const [presetDebt, setPresetDebt] = useState<string>()

  // Aus Debts & Claims kommend („Als Rate einrichten") → Formular direkt öffnen
  useEffect(() => {
    if (newForDebt) {
      setPresetDebt(newForDebt)
      setEditing('new')
      go('/vault/recurring', true) // Parameter aus der Adresse entfernen
    }
  }, [newForDebt])

  // Umgerechnet auf einen Monat (nur aktive Einträge)
  let monthIn = 0
  let monthOut = 0
  for (const r of recs) {
    if (r.paused) continue
    if (r.type === 'income') monthIn += monthlyAmount(r)
    else monthOut += monthlyAmount(r) // Ausgaben und Umbuchungen (z. B. Sparen) = feste Abflüsse
  }

  const accName = (id?: string) => accounts.find((a) => a.id === id)?.name ?? '?'

  return (
    <div className="space-y-5 pt-2">
      <div className="card grid grid-cols-2 divide-x divide-line py-4">
        <div className="px-4 text-center">
          <div className="label mb-1">Fix rein / Monat</div>
          <Amount cents={monthIn} tone="income" className="text-2xl" />
        </div>
        <div className="px-4 text-center">
          <div className="label mb-1">Fix raus / Monat</div>
          <Amount cents={monthOut} tone="expense" className="text-2xl" />
        </div>
      </div>

      {recs.length === 0 && (
        <p className="px-6 py-6 text-center text-sm leading-relaxed text-mute">
          Noch nichts angelegt. Trag Gehalt, Daueraufträge, Abos und Raten ein – DENAR bucht sie dann automatisch.
        </p>
      )}

      {groups.map((g) => {
        const items = recs.filter((r) => r.kind === g.kind).sort((a, b) => a.day - b.day)
        if (items.length === 0) return null
        return (
          <section key={g.kind}>
            <div className="mb-1.5 flex items-baseline justify-between px-1">
              <span className="label">{g.title}</span>
              {/* Abo-Check: was kosten mich alle aktiven Abos im Jahr? */}
              {g.kind === 'subscription' && (
                <span className="text-xs text-mute">
                  <span className="num text-sm text-paper">{euro(items.filter((r) => !r.paused).reduce((s, r) => s + yearlyCost(r), 0))}</span> pro Jahr
                </span>
              )}
            </div>
            <div className="card divide-y divide-line overflow-hidden">
              {items.map((r) => {
                const cat = categories.find((c) => c.id === r.categoryId)
                const Icon = r.type === 'transfer' ? ArrowLeftRight : r.debtId && !cat ? HandCoins : iconFor(cat?.icon)
                const next = nextDue(r)
                const where = r.type === 'transfer' ? `${accName(r.accountId)} → ${accName(r.toAccountId)}` : accName(r.accountId)
                return (
                  <button
                    key={r.id}
                    onClick={() => setEditing(r)}
                    className={`press flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-card-hi ${r.paused ? 'opacity-45' : ''}`}
                  >
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line ${r.type === 'income' ? 'text-gold' : 'text-mute'}`}>
                      {r.paused ? <Pause size={17} strokeWidth={1.5} /> : <Icon size={18} strokeWidth={1.5} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] text-paper">{r.name}</div>
                      <div className="truncate text-xs text-mute">
                        {scheduleText(r)} · {where}
                        {r.kind === 'subscription' && r.rhythm !== 'yearly' && ` · ${euro(yearlyCost(r))}/Jahr`}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <Amount
                        cents={r.type === 'expense' ? -r.amount : r.amount}
                        signed={r.type !== 'transfer'}
                        tone={r.type === 'income' ? 'income' : r.type === 'transfer' ? 'muted' : 'expense'}
                        className="text-xl"
                      />
                      <div className="text-[11px] text-mute">
                        {r.paused ? 'Pausiert' : next ? `nächste ${formatDate(next, true)}` : 'beendet'}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}

      <button
        onClick={() => {
          setPresetDebt(undefined)
          setEditing('new')
        }}
        className="press flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-hi py-3.5 text-sm text-gold"
      >
        <Plus size={17} /> Neu anlegen
      </button>

      {editing && (
        <RecurringSheet
          rec={editing === 'new' ? null : editing}
          presetDebt={presetDebt}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

// ── Formular ─────────────────────────────────────────────────

/** Typ, Kategorie und Konto, die zu einer Art passen */
function kindDefaults(kind: RecurringKind): { type: TxType; categoryId?: string } {
  if (kind === 'salary') return { type: 'income', categoryId: 'salary' }
  if (kind === 'subscription') return { type: 'expense', categoryId: 'subscriptions' }
  return { type: 'expense' }
}

function RecurringSheet({ rec, presetDebt, onClose }: { rec: Rec | null; presetDebt?: string; onClose: () => void }) {
  const accounts = useAccounts().filter((a) => !a.archived)
  const categories = useCategories()
  const debts = useDebts()
  const txs = useTransactions()
  const allGoals = useGoals()
  const presetDebtObj = debts.find((d) => d.id === presetDebt)

  const startKind: RecurringKind = rec?.kind ?? (presetDebt ? 'installment' : 'subscription')
  const [kind, setKind] = useState<RecurringKind>(startKind)
  const [name, setName] = useState(rec?.name ?? (presetDebtObj ? `Rate ${presetDebtObj.person}` : ''))
  const [amount, setAmount] = useState(rec ? centsToInput(rec.amount) : '')
  const [type, setType] = useState<TxType>(rec?.type ?? kindDefaults(startKind).type)
  const [accountId, setAccountId] = useState(rec?.accountId ?? '')
  const [toAccountId, setToAccountId] = useState(rec?.toAccountId ?? '')
  const [categoryId, setCategoryId] = useState<string | undefined>(rec ? rec.categoryId : kindDefaults(startKind).categoryId)
  const [debtId, setDebtId] = useState<string | undefined>(rec?.debtId ?? presetDebt)
  const [rhythm, setRhythm] = useState<Rhythm>(rec?.rhythm ?? 'monthly')
  const [day, setDay] = useState(String(rec?.day ?? fromISO(todayISO()).getDate()))
  const [startDate, setStartDate] = useState(rec?.startDate ?? todayISO())
  const [endDate, setEndDate] = useState(rec?.endDate ?? '')
  const [paused, setPaused] = useState(rec?.paused ?? false)
  const [goalId, setGoalId] = useState<string | undefined>(rec?.goalId)
  const [confirm, setConfirm] = useState(false)

  // Konten erst setzen, wenn sie geladen sind
  const defaultAcc = accounts.find((a) => a.isDefault) ?? accounts[0]
  useEffect(() => {
    if (!accountId && accounts.length) {
      // Gehalt/Daueraufträge typischerweise VR-Bank (erstes Konto), Abos über das Standardkonto
      setAccountId(startKind === 'subscription' ? defaultAcc.id : accounts[0].id)
      setToAccountId(accounts.find((a) => a.id !== accounts[0].id)?.id ?? '')
    }
  }, [accounts.length]) // nur beim Laden der Konten

  // Name „Rate <Person>" vorschlagen, sobald die Schuld geladen ist
  useEffect(() => {
    if (presetDebtObj && !name) setName(`Rate ${presetDebtObj.person}`)
  }, [presetDebtObj?.id]) // nur wenn die Schuld geladen ist

  function changeKind(k: RecurringKind) {
    setKind(k)
    const d = kindDefaults(k)
    setType(d.type)
    if (d.categoryId) setCategoryId(d.categoryId)
    if (k !== 'installment') setDebtId(undefined)
    // Gehalt/Daueraufträge/Raten → VR-Bank (erstes Konto), Abos → Standardkonto (Revolut)
    if (!rec && accounts.length) setAccountId(k === 'subscription' ? defaultAcc.id : accounts[0].id)
  }

  // Bei Typwechsel muss die Kategorie zur Art (Einnahme/Ausgabe) passen
  function changeType(t: TxType) {
    setType(t)
    const cat = categories.find((c) => c.id === categoryId)
    if (!cat || t === 'transfer' || cat.kind !== t) setCategoryId(undefined)
  }

  const cents = parseEuro(amount)
  const dayNum = parseInt(day, 10)
  const isTransfer = type === 'transfer'
  // Sparplan zu TR → kann einem Sparziel zählen
  const goals = allGoals.filter((g) => !g.archived || g.id === goalId)
  const canGoal = isTransfer && !!accountId && !!toAccountId && isSavingsTransfer(accountId, toAccountId, accounts) && goals.length > 0
  const valid =
    name.trim() !== '' &&
    cents !== null &&
    cents > 0 &&
    !!accountId &&
    (isTransfer ? !!toAccountId && toAccountId !== accountId : !!categoryId || !!debtId) &&
    (rhythm === 'weekly' || (dayNum >= 1 && dayNum <= 31)) &&
    !!startDate &&
    (!endDate || endDate >= startDate)

  async function save() {
    if (!valid) return
    haptic()
    const data: Rec = {
      id: rec?.id ?? newId(),
      name: name.trim(),
      kind,
      type,
      amount: cents!,
      accountId,
      toAccountId: isTransfer ? toAccountId : undefined,
      categoryId: isTransfer ? undefined : categoryId,
      rhythm,
      day: rhythm === 'weekly' ? fromISO(startDate).getDate() : dayNum,
      startDate,
      endDate: endDate || undefined,
      paused,
      lastBookedDate: rec?.lastBookedDate,
      debtId: kind === 'installment' ? debtId : undefined,
      goalId: canGoal ? goalId : undefined,
      createdAt: rec?.createdAt ?? Date.now(),
    }
    // Wieder aktiviert: die Pausenzeit wird NICHT nachgebucht
    if (rec?.paused && !paused) {
      const yesterday = addDays(todayISO(), -1)
      if (!data.lastBookedDate || data.lastBookedDate < yesterday) data.lastBookedDate = yesterday
    }
    await db.recurring.put(data)
    onClose()
    autoBook() // ist heute (oder rückwirkend) schon etwas fällig?
  }

  async function remove() {
    if (!rec) return
    if (!confirm) return setConfirm(true)
    await db.recurring.delete(rec.id)
    onClose()
  }

  const kindCats = categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'))
  const openDebts = debts.filter((d) => d.direction === 'debt' && (!debtProgress(d, txs).done || d.id === debtId))

  return (
    <Sheet title={rec ? 'Bearbeiten' : 'Neu: wiederkehrend'} onClose={onClose}>
      <div className="mb-4">
        <Segmented
          value={kind}
          onChange={changeKind}
          options={(['salary', 'standing', 'subscription', 'installment'] as RecurringKind[]).map((k) => ({ value: k, label: kindLabel[k] }))}
        />
      </div>

      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder={kind === 'subscription' ? 'z. B. Spotify' : kind === 'salary' ? 'z. B. Gehalt' : 'z. B. Miete'} />
      </Field>
      <Field label="Betrag">
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>

      {kind === 'standing' && (
        <div className="mb-4">
          <Segmented
            value={type}
            onChange={changeType}
            options={[
              { value: 'expense', label: 'Ausgabe' },
              { value: 'transfer', label: 'Umbuchung' },
              { value: 'income', label: 'Einnahme' },
            ]}
          />
        </div>
      )}

      <div className="mb-4">
        <span className="label mb-1.5 block">{isTransfer ? 'Von Konto' : 'Konto'}</span>
        <AccountChips accounts={accounts} value={accountId} onPick={setAccountId} />
      </div>
      {isTransfer && (
        <div className="mb-4">
          <span className="label mb-1.5 block">Nach Konto</span>
          <AccountChips accounts={accounts} value={toAccountId} onPick={setToAccountId} />
        </div>
      )}
      {canGoal && (
        <div className="mb-4">
          <span className="label mb-1.5 block">Für Sparziel</span>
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

      {kind === 'installment' && (
        <div className="mb-4">
          <span className="label mb-1.5 block">Zahlt Schuld ab</span>
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            <Chip active={!debtId} onClick={() => setDebtId(undefined)}>
              Keine
            </Chip>
            {openDebts.map((d) => (
              <Chip key={d.id} active={debtId === d.id} onClick={() => setDebtId(d.id)}>
                {d.person}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {!isTransfer && (
        <div className="mb-4">
          <span className="label mb-1.5 block">Kategorie{debtId ? ' (optional)' : ''}</span>
          <CategoryPicker categories={kindCats} value={categoryId} onPick={(id) => setCategoryId(id === categoryId && debtId ? undefined : id)} />
        </div>
      )}

      <div className="mb-4">
        <span className="label mb-1.5 block">Rhythmus</span>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {(Object.keys(rhythmLabel) as Rhythm[]).map((r) => (
            <Chip key={r} active={rhythm === r} onClick={() => setRhythm(r)}>
              {rhythmLabel[r]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex gap-3">
        {rhythm !== 'weekly' && (
          <Field label="Tag">
            <input
              inputMode="numeric"
              value={day}
              onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))}
              className={`${inputClass} w-20 text-center`}
            />
          </Field>
        )}
        <div className="flex-1">
          <Field label={rhythm === 'weekly' ? 'Start (= Wochentag)' : 'Start'}>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>
      <Field label="Ende (optional)">
        <div className="flex gap-2">
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={`${inputClass} flex-1`} />
          {endDate && (
            <button type="button" onClick={() => setEndDate('')} className="press shrink-0 px-3 text-sm text-mute">
              Kein Ende
            </button>
          )}
        </div>
      </Field>

      {rec && <ToggleRow label="Pausiert" on={paused} onChange={setPaused} />}

      <p className="mb-4 text-xs leading-relaxed text-faint">
        Fällige Termine ab dem Start werden beim Öffnen automatisch gebucht – verpasste werden nachgeholt, nichts doppelt.
        {rhythm !== 'weekly' && ' Gibt es den Tag im Monat nicht (z. B. 31.), wird am Monatsletzten gebucht.'}
      </p>

      <div className="space-y-2.5">
        <PrimaryButton onClick={save} disabled={!valid}>
          Speichern
        </PrimaryButton>
        {rec && (
          <PrimaryButton onClick={remove} variant="danger">
            {confirm ? 'Sicher? Nochmal tippen' : 'Löschen'}
          </PrimaryButton>
        )}
      </div>
      {rec && <p className="mt-2 text-center text-[11px] text-faint">Bereits gebuchte Buchungen bleiben im Ledger.</p>}
    </Sheet>
  )
}
