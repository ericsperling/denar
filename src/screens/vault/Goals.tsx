// Goals: Sparziele mit Fortschrittsring.
// Fortschritt = „schon gespart" + Umbuchungen aufs Depot-Konto (TR), die dem Ziel zugeordnet sind.
import { useState } from 'react'
import { Check, ChevronDown, Plus, Repeat } from 'lucide-react'
import { db, newId } from '../../db/db'
import type { Goal } from '../../db/types'
import { AccountChips, Amount, Field, MoneyInput, PrimaryButton, Sheet, inputClass } from '../../components/ui'
import { Ring } from '../../components/Ring'
import { useAccounts, useGoals, useTransactions } from '../../lib/hooks'
import { goalProgress } from '../../lib/goals'
import { formatDate, todayISO } from '../../lib/dates'
import { centsToInput, euro, parseEuro } from '../../lib/money'
import { haptic } from '../../lib/haptic'
import { go } from '../../lib/router'

export function Goals() {
  const goals = useGoals()
  const txs = useTransactions()
  const accounts = useAccounts()
  const [open, setOpen] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [showArchive, setShowArchive] = useState(false)

  const list = goals.map((g) => ({ g, p: goalProgress(g, txs, accounts) }))
  const active = list.filter((x) => !x.g.archived && !x.p.reached)
  const reached = list.filter((x) => !x.g.archived && x.p.reached)
  const archived = list.filter((x) => x.g.archived)
  const totalSaved = [...active, ...reached].reduce((s, x) => s + x.p.saved, 0)
  const totalTarget = [...active, ...reached].reduce((s, x) => s + x.g.target, 0)
  const openGoal = goals.find((g) => g.id === open)

  return (
    <div className="space-y-5 pt-2">
      {totalTarget > 0 && (
        <div className="card px-5 py-5 text-center">
          <div className="label mb-1.5">Gespart für Ziele</div>
          <Amount cents={totalSaved} tone="income" className="text-[38px] leading-none" />
          <div className="mt-1.5 text-xs text-mute">von {euro(totalTarget)}</div>
        </div>
      )}

      {goals.length === 0 && (
        <p className="px-6 pt-8 text-center text-sm leading-relaxed text-mute">
          Noch keine Sparziele. Leg eins an und ordne deine Umbuchungen zu Trade Republic dem Ziel zu.
        </p>
      )}

      {active.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {active.map(({ g, p }) => (
            <GoalCard key={g.id} goal={g} p={p} onOpen={() => setOpen(g.id)} />
          ))}
        </div>
      )}

      {reached.length > 0 && (
        <section>
          <div className="label mb-2 px-1">Erreicht</div>
          <div className="grid grid-cols-2 gap-3">
            {reached.map(({ g, p }) => (
              <GoalCard key={g.id} goal={g} p={p} onOpen={() => setOpen(g.id)} />
            ))}
          </div>
        </section>
      )}

      <button onClick={() => setCreating(true)} className="press flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-hi py-3.5 text-sm text-gold">
        <Plus size={17} /> Neues Sparziel
      </button>

      {archived.length > 0 && (
        <div>
          <button onClick={() => setShowArchive(!showArchive)} className="press flex items-center gap-1 px-1 text-sm text-mute">
            Archiv ({archived.length})
            <ChevronDown size={16} className={`transition-transform ${showArchive ? 'rotate-180' : ''}`} />
          </button>
          {showArchive && (
            <div className="card mt-2 divide-y divide-line opacity-60">
              {archived.map(({ g, p }) => (
                <button key={g.id} onClick={() => setOpen(g.id)} className="press flex w-full justify-between px-4 py-3 text-left text-sm">
                  <span className="text-paper">{g.name}</span>
                  <span className="text-mute">
                    {euro(p.saved)} / {euro(g.target)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {openGoal && <GoalSheet goal={openGoal} onClose={() => setOpen(null)} />}
      {creating && <GoalForm goal={null} onClose={() => setCreating(false)} />}
    </div>
  )
}

function GoalCard({ goal, p, onOpen }: { goal: Goal; p: ReturnType<typeof goalProgress>; onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="press card flex flex-col items-center px-3 pt-4 pb-3.5 text-center active:bg-card-hi">
      <Ring ratio={p.ratio} size={92}>
        {p.reached ? (
          <Check size={30} strokeWidth={1.5} className="text-gold" />
        ) : (
          <span className="num text-2xl text-paper">{Math.floor(p.ratio * 100)}%</span>
        )}
      </Ring>
      <div className="mt-2.5 w-full truncate text-[15px] text-paper">{goal.name}</div>
      <div className="num text-base text-gold">{euro(p.saved)}</div>
      <div className="text-[11px] text-mute">von {euro(goal.target)}</div>
      {p.perMonth !== undefined && <div className="mt-1 text-[10px] text-mute">{euro(p.perMonth)} / Monat nötig</div>}
    </button>
  )
}

// ── Detail ──────────────────────────────────────────────────

function GoalSheet({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const txs = useTransactions()
  const accounts = useAccounts()
  const [mode, setMode] = useState<'detail' | 'deposit' | 'edit'>('detail')
  const [confirm, setConfirm] = useState(false)
  const p = goalProgress(goal, txs, accounts)
  const isDepot = (id?: string) => accounts.find((a) => a.id === id)?.kind === 'depot'
  const contributions = txs.filter((t) => t.goalId === goal.id).sort((a, b) => b.date.localeCompare(a.date))

  if (mode === 'deposit') return <DepositSheet goal={goal} remaining={p.remaining} onClose={() => setMode('detail')} />
  if (mode === 'edit') return <GoalForm goal={goal} onClose={() => setMode('detail')} />

  /** Löschen: Umbuchungen bleiben, verlieren nur die Zuordnung */
  async function remove() {
    if (!confirm) return setConfirm(true)
    await db.transaction('rw', db.goals, db.transactions, db.recurring, async () => {
      await db.transactions.where('goalId').equals(goal.id).modify({ goalId: undefined })
      await db.recurring.filter((r) => r.goalId === goal.id).modify({ goalId: undefined })
      await db.goals.delete(goal.id)
    })
    onClose()
  }

  return (
    <Sheet title={goal.name} onClose={onClose}>
      <div className="mb-5 flex flex-col items-center">
        <Ring ratio={p.ratio} size={150} stroke={8}>
          <div>
            <div className="num text-[34px] leading-none text-paper">{Math.floor(p.ratio * 100)}%</div>
            {p.reached && <div className="label mt-1 !text-gold">erreicht</div>}
          </div>
        </Ring>
        <Amount cents={p.saved} tone="income" className="mt-3 text-3xl" />
        <div className="text-xs text-mute">von {euro(goal.target)}</div>
      </div>

      <div className="card mb-4 divide-y divide-line text-sm">
        {!p.reached && <Info label="Noch offen" value={euro(p.remaining)} />}
        {goal.targetDate && <Info label="Zieldatum" value={formatDate(goal.targetDate)} />}
        {p.perMonth !== undefined && <Info label="Pro Monat nötig" value={euro(p.perMonth)} gold />}
        {goal.initialAmount > 0 && <Info label="Schon vorher gespart" value={euro(goal.initialAmount)} />}
      </div>

      {contributions.length > 0 && (
        <div className="mb-4">
          <div className="label mb-1.5 px-1">Einzahlungen</div>
          <div className="card divide-y divide-line text-sm">
            {contributions.map((t) => {
              const out = isDepot(t.accountId) // vom Depot weg = Entnahme
              return (
                <button key={t.id} onClick={() => go(`/cashflow?edit=${t.id}`)} className="press flex w-full items-center justify-between px-4 py-2.5 text-left">
                  <span className="flex items-center gap-2 text-mute">
                    {formatDate(t.date)}
                    {t.source === 'recurring' && <Repeat size={12} className="text-gold/70" />}
                  </span>
                  <Amount cents={out ? -t.amount : t.amount} signed tone={out ? 'expense' : 'income'} className="text-lg" />
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {!goal.archived && <PrimaryButton onClick={() => setMode('deposit')}>Einzahlen</PrimaryButton>}
        <div className="grid grid-cols-2 gap-2.5">
          <PrimaryButton variant="ghost" onClick={() => setMode('edit')}>
            Bearbeiten
          </PrimaryButton>
          <PrimaryButton variant="ghost" onClick={() => db.goals.update(goal.id, { archived: !goal.archived })}>
            {goal.archived ? 'Zurückholen' : 'Archivieren'}
          </PrimaryButton>
        </div>
        <PrimaryButton variant="danger" onClick={remove}>
          {confirm ? 'Sicher? Nochmal tippen' : 'Löschen'}
        </PrimaryButton>
      </div>
      <p className="mt-2 text-center text-[11px] text-faint">Beim Löschen bleiben die Umbuchungen im Ledger.</p>
    </Sheet>
  )
}

function Info({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className="flex justify-between px-4 py-2.5">
      <span className="text-mute">{label}</span>
      <span className={gold ? 'text-gold' : 'text-paper'}>{value}</span>
    </div>
  )
}

// ── Einzahlen = Umbuchung aufs Depot-Konto mit Ziel ────────

function DepositSheet({ goal, remaining, onClose }: { goal: Goal; remaining: number; onClose: () => void }) {
  const accounts = useAccounts().filter((a) => !a.archived)
  const sources = accounts.filter((a) => a.kind !== 'depot')
  const depots = accounts.filter((a) => a.kind === 'depot')
  const [amount, setAmount] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [date, setDate] = useState(todayISO())
  // Standard: vom ersten Konto (VR-Bank) aufs erste Depot (TR)
  const fromId = from || sources[0]?.id || ''
  const toId = to || depots[0]?.id || ''
  const cents = parseEuro(amount)
  const valid = cents !== null && cents > 0 && !!fromId && !!toId

  async function save() {
    if (!valid) return
    haptic()
    await db.transactions.add({
      id: newId(),
      type: 'transfer',
      amount: cents!,
      accountId: fromId,
      toAccountId: toId,
      date,
      createdAt: Date.now(),
      source: 'manual',
      goalId: goal.id,
    })
    onClose()
  }

  if (depots.length === 0) {
    return (
      <Sheet title="Einzahlen" onClose={onClose}>
        <p className="mb-4 text-sm text-mute">Dafür brauchst du ein Konto der Art „Konto + Depot" (Einstellungen).</p>
      </Sheet>
    )
  }

  return (
    <Sheet title={`Einzahlen: ${goal.name}`} onClose={onClose}>
      <Field label={remaining > 0 ? `Betrag (noch offen: ${euro(remaining)})` : 'Betrag'}>
        <MoneyInput value={amount} onChange={setAmount} autoFocus />
      </Field>
      <div className="mb-4">
        <span className="label mb-1.5 block">Von</span>
        <AccountChips accounts={sources} value={fromId} onPick={setFrom} />
      </div>
      {depots.length > 1 && (
        <div className="mb-4">
          <span className="label mb-1.5 block">Nach</span>
          <AccountChips accounts={depots} value={toId} onPick={setTo} />
        </div>
      )}
      <Field label="Datum">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </Field>
      <PrimaryButton onClick={save} disabled={!valid}>
        Umbuchen
      </PrimaryButton>
      <p className="mt-2 text-center text-[11px] text-faint">Wird als Umbuchung {depots.length === 1 ? `zu ${depots[0].name}` : ''} gebucht und zählt im T-Konto als „Sparen".</p>
    </Sheet>
  )
}

// ── Neu / Bearbeiten ────────────────────────────────────────

function GoalForm({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? centsToInput(goal.target) : '')
  const [initial, setInitial] = useState(goal?.initialAmount ? centsToInput(goal.initialAmount) : '')
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '')
  const t = parseEuro(target)
  const i = parseEuro(initial)
  const valid = name.trim() !== '' && t !== null && t > 0 && i !== null && i >= 0

  async function save() {
    if (!valid) return
    haptic()
    await db.goals.put({
      id: goal?.id ?? newId(),
      name: name.trim(),
      target: t!,
      initialAmount: i!,
      targetDate: targetDate || undefined,
      archived: goal?.archived ?? false,
      createdAt: goal?.createdAt ?? Date.now(),
    })
    onClose()
  }

  return (
    <Sheet title={goal ? 'Ziel bearbeiten' : 'Neues Sparziel'} onClose={onClose}>
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="z. B. Notgroschen" />
      </Field>
      <Field label="Zielbetrag">
        <MoneyInput value={target} onChange={setTarget} />
      </Field>
      <Field label="Schon gespart (optional)">
        <MoneyInput value={initial} onChange={setInitial} />
      </Field>
      <Field label="Bis wann? (optional)">
        <div className="flex gap-2">
          <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className={`${inputClass} flex-1`} />
          {targetDate && (
            <button type="button" onClick={() => setTargetDate('')} className="press shrink-0 px-3 text-sm text-mute">
              Leeren
            </button>
          )}
        </div>
      </Field>
      <PrimaryButton onClick={save} disabled={!valid}>
        Speichern
      </PrimaryButton>
    </Sheet>
  )
}
