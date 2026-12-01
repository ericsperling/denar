// Monthly Close: erscheint beim ersten Öffnen in einem neuen Monat.
// Kurze Zusammenfassung des Vormonats + Entscheidung, was mit dem Rest passiert:
//   • als Übertrag behalten (zählt im neuen Monat als „Übertrag Vormonat")
//   • sparen: Umbuchung aufs Depot-Konto (TR), optional einem Sparziel zugeordnet
import { useState } from 'react'
import { db, newId } from '../db/db'
import { AccountChips, Amount, Chip, MoneyInput, PrimaryButton, Sheet } from './ui'
import { useAccounts, useCategories, useDebts, useGoals, useTransactions } from '../lib/hooks'
import { monthFlows, tAccount } from '../lib/monthly'
import { monthLabel, shiftMonth, todayISO } from '../lib/dates'
import { centsToInput, euro, parseEuro } from '../lib/money'
import { setSetting } from '../lib/settings'
import { haptic } from '../lib/haptic'

/** Veränderung in Prozent als Text, z. B. „+12 %" */
function change(now: number, before: number): string | null {
  if (before === 0) return null
  const p = Math.round(((now - before) / before) * 100)
  return `${p > 0 ? '+' : p < 0 ? '−' : '±'}${Math.abs(p)} %`
}

export function MonthlyClose({ month, onLater }: { month: string; onLater: () => void }) {
  const txs = useTransactions()
  const accounts = useAccounts()
  const debts = useDebts()
  const categories = useCategories()
  const goals = useGoals().filter((g) => !g.archived)
  const ctx = { accounts, debts }

  const t = tAccount(txs, month, ctx)
  const before = monthFlows(txs, shiftMonth(month, -1), ctx)
  const f = t.flows
  const income = f.salary + f.otherIn
  const incomeBefore = before.salary + before.otherIn
  const [topCat, topAmount] = Object.entries(f.expensesByCat).sort((a, b) => b[1] - a[1])[0] ?? []

  const sources = accounts.filter((a) => !a.archived && a.kind !== 'depot')
  const depot = accounts.find((a) => !a.archived && a.kind === 'depot')
  const [choice, setChoice] = useState<'carry' | 'save'>('carry')
  const [amount, setAmount] = useState(t.rest > 0 ? centsToInput(t.rest) : '')
  const [from, setFrom] = useState('')
  const [goalId, setGoalId] = useState<string>()
  const fromId = from || sources[0]?.id || ''
  const cents = parseEuro(amount)
  const canSave = t.rest > 0 && !!depot
  const valid = choice === 'carry' || (cents !== null && cents > 0 && !!fromId)

  async function finish() {
    if (!valid) return
    haptic()
    if (choice === 'save' && depot) {
      // Sparen passiert im neuen Monat → mindert dort den Rest, der Übertrag bleibt korrekt
      await db.transactions.add({
        id: newId(),
        type: 'transfer',
        amount: cents!,
        accountId: fromId,
        toAccountId: depot.id,
        date: todayISO(),
        note: `Rest ${monthLabel(month)}`,
        createdAt: Date.now(),
        source: 'manual',
        goalId,
      })
    }
    await setSetting('lastClosedMonth', month)
  }

  return (
    <Sheet title={`Abschluss ${monthLabel(month)}`} onClose={onLater}>
      <div className="mb-5 text-center">
        <div className="label mb-1">{t.rest >= 0 ? 'Rest' : 'Fehlbetrag'}</div>
        <Amount cents={Math.abs(t.rest)} tone={t.rest >= 0 ? 'income' : 'auto'} className={`text-[44px] leading-none ${t.rest < 0 ? '!text-warn' : ''}`} />
      </div>

      <div className="card mb-5 divide-y divide-line text-sm">
        <Row label="Einnahmen" value={euro(income)} delta={change(income, incomeBefore)} />
        <Row label="Ausgaben" value={euro(f.expenses)} delta={change(f.expenses, before.expenses)} worseIfUp />
        {topCat && (
          <Row label="Größte Kategorie" value={`${categories.find((c) => c.id === topCat)?.name ?? 'Sonstiges'} · ${euro(topAmount)}`} />
        )}
        {f.savings > 0 && <Row label="Gespart" value={euro(f.savings)} />}
      </div>

      {t.rest > 0 ? (
        <>
          <div className="label mb-2 px-1">Was passiert mit dem Rest?</div>
          <div className="mb-4 grid grid-cols-2 gap-2.5">
            <Option active={choice === 'carry'} onClick={() => setChoice('carry')} title="Übertrag" sub="bleibt für den neuen Monat" />
            <Option
              active={choice === 'save'}
              onClick={() => canSave && setChoice('save')}
              title={depot ? `Sparen (${depot.name})` : 'Sparen'}
              sub={canSave ? (goals.length ? 'optional fürs Sparziel' : 'als Umbuchung') : 'kein Depot-Konto'}
              disabled={!canSave}
            />
          </div>
          {choice === 'save' && (
            <div className="animate-rise mb-4 space-y-3">
              <MoneyInput value={amount} onChange={setAmount} />
              <div>
                <span className="label mb-1.5 block">Von</span>
                <AccountChips accounts={sources} value={fromId} onPick={setFrom} />
              </div>
              {goals.length > 0 && (
                <div>
                  <span className="label mb-1.5 block">Sparziel</span>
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
          )}
        </>
      ) : (
        <p className="mb-4 text-center text-sm text-mute">
          {t.rest < 0 ? 'Der Fehlbetrag wird als „Fehlbetrag Vormonat" in den neuen Monat übernommen.' : 'Genau aufgegangen.'}
        </p>
      )}

      <PrimaryButton onClick={finish} disabled={!valid}>
        Monat abschließen
      </PrimaryButton>
      <button onClick={onLater} className="press mt-2 w-full py-2 text-sm text-mute">
        Später
      </button>
    </Sheet>
  )
}

function Row({ label, value, delta, worseIfUp }: { label: string; value: string; delta?: string | null; worseIfUp?: boolean }) {
  // Ausgaben gestiegen = Rot (Warnung), Einnahmen gestiegen = Gold
  const up = delta?.startsWith('+')
  const color = !delta || delta.startsWith('±') ? 'text-mute' : up === !!worseIfUp ? 'text-warn' : 'text-gold'
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <span className="text-mute">{label}</span>
      <span className="truncate text-right text-paper">
        <span className="num text-base">{value}</span>
        {delta && <span className={`ml-2 text-xs ${color}`}>{delta}</span>}
      </span>
    </div>
  )
}

function Option({ active, onClick, title, sub, disabled }: { active: boolean; onClick: () => void; title: string; sub: string; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`press rounded-2xl border px-3 py-3 text-left disabled:opacity-35 ${active ? 'border-gold bg-gold/10' : 'border-line'}`}
    >
      <div className={`text-sm ${active ? 'text-gold' : 'text-paper'}`}>{title}</div>
      <div className="text-[11px] text-mute">{sub}</div>
    </button>
  )
}
