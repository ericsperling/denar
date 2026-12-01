// Debts & Claims (Teil von Accounts):
//   Debts  = Geld, das ich mir geliehen habe (ich schulde)
//   Claims = Geld, das ich verliehen habe (mir wird geschuldet)
// Der Fortschritt kommt aus verknüpften Buchungen (siehe lib/debts.ts).
import { useState, type ReactNode } from 'react'
import { ChevronDown, Plus, Repeat } from 'lucide-react'
import { db, newId } from '../../db/db'
import type { Debt, DebtDirection, Transaction } from '../../db/types'
import {
  AccountChips, Amount, Field, MoneyInput, PrimaryButton, ProgressBar, Segmented, Sheet, ToggleRow, inputClass,
} from '../../components/ui'
import { useAccounts, useDebts, useRecurring, useTransactions } from '../../lib/hooks'
import { debtProgress, repaymentType } from '../../lib/debts'
import { rhythmLabel } from '../../lib/recurring'
import { formatDate, todayISO } from '../../lib/dates'
import { centsToInput, euro, parseEuro } from '../../lib/money'
import { haptic } from '../../lib/haptic'
import { go } from '../../lib/router'

export function DebtsClaims() {
  const debts = useDebts()
  const txs = useTransactions()
  const [open, setOpen] = useState<Debt | null>(null)
  const [creating, setCreating] = useState(false)
  const [showDone, setShowDone] = useState(false)

  const withProgress = debts.map((d) => ({ d, p: debtProgress(d, txs) }))
  const active = withProgress.filter((x) => !x.p.done)
  const done = withProgress.filter((x) => x.p.done)
  const openDebts = active.filter((x) => x.d.direction === 'debt')
  const openClaims = active.filter((x) => x.d.direction === 'claim')
  const sum = (list: typeof active) => list.reduce((s, x) => s + x.p.remaining, 0)

  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="label">Debts & Claims</span>
        <button onClick={() => setCreating(true)} className="press flex items-center gap-1 text-sm text-gold" aria-label="Neue Schuld oder Forderung">
          <Plus size={16} /> Neu
        </button>
      </div>

      {active.length === 0 && (
        <button onClick={() => setCreating(true)} className="press card w-full px-4 py-4 text-left text-sm text-mute">
          Keine offenen Schulden oder Forderungen.
        </button>
      )}

      {openDebts.length > 0 && (
        <Group title="Debts · ich schulde" total={sum(openDebts)} tone="expense">
          {openDebts.map((x) => (
            <DebtRow key={x.d.id} d={x.d} onOpen={() => setOpen(x.d)} />
          ))}
        </Group>
      )}
      {openClaims.length > 0 && (
        <Group title="Claims · mir wird geschuldet" total={sum(openClaims)} tone="income">
          {openClaims.map((x) => (
            <DebtRow key={x.d.id} d={x.d} onOpen={() => setOpen(x.d)} />
          ))}
        </Group>
      )}

      {/* Archiv „Erledigt" */}
      {done.length > 0 && (
        <div className="mt-3">
          <button onClick={() => setShowDone(!showDone)} className="press flex w-full items-center gap-1 px-1 py-1 text-sm text-mute">
            Erledigt ({done.length})
            <ChevronDown size={16} className={`transition-transform ${showDone ? 'rotate-180' : ''}`} />
          </button>
          {showDone && (
            <div className="card mt-1.5 divide-y divide-line overflow-hidden opacity-60">
              {done.map((x) => (
                <DebtRow key={x.d.id} d={x.d} onOpen={() => setOpen(x.d)} />
              ))}
            </div>
          )}
        </div>
      )}

      {open && <DebtSheet debt={debts.find((d) => d.id === open.id) ?? open} onClose={() => setOpen(null)} />}
      {creating && <DebtForm debt={null} onClose={() => setCreating(false)} />}
    </section>
  )
}

function Group({ title, total, tone, children }: { title: string; total: number; tone: 'income' | 'expense'; children: ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-1.5 flex items-baseline justify-between px-1 text-xs text-mute">
        <span>{title}</span>
        <Amount cents={total} tone={tone} className="text-base" />
      </div>
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </div>
  )
}

/** Eine Zeile: Person, Fälligkeit, Fortschritt, offener Rest */
function DebtRow({ d, onOpen }: { d: Debt; onOpen: () => void }) {
  const txs = useTransactions()
  const p = debtProgress(d, txs)
  const overdue = !p.done && !!d.dueDate && d.dueDate < todayISO()
  return (
    <button onClick={onOpen} className="press block w-full px-4 py-3 text-left active:bg-card-hi">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] text-paper">{d.person}</div>
          <div className={`truncate text-xs ${overdue ? 'text-warn' : 'text-mute'}`}>
            {p.done
              ? 'erledigt'
              : d.dueDate
                ? `${overdue ? 'überfällig seit' : 'fällig'} ${formatDate(d.dueDate)}`
                : `seit ${formatDate(d.date)}`}
          </div>
        </div>
        <div className="text-right">
          <Amount cents={p.done ? d.amount : p.remaining} tone={d.direction === 'claim' ? 'income' : 'expense'} className="text-xl" />
          {!p.done && p.paid > 0 && <div className="text-[11px] text-mute">von {euro(d.amount)}</div>}
        </div>
      </div>
      <ProgressBar ratio={p.ratio} className="mt-2" />
    </button>
  )
}

// ── Detail: Fortschritt, Zahlungen, Aktionen ────────────────

function DebtSheet({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const txs = useTransactions()
  const recs = useRecurring()
  const accounts = useAccounts()
  const [mode, setMode] = useState<'detail' | 'pay' | 'edit'>('detail')
  const [confirm, setConfirm] = useState(false)

  const p = debtProgress(debt, txs)
  const isDebt = debt.direction === 'debt'
  const payments = txs
    .filter((t) => t.debtId === debt.id && t.type === repaymentType(debt))
    .sort((a, b) => b.date.localeCompare(a.date))
  const rate = recs.find((r) => r.debtId === debt.id)
  const accName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '?'

  if (mode === 'pay') return <PaySheet debt={debt} remaining={p.remaining} onClose={() => setMode('detail')} />
  if (mode === 'edit') return <DebtForm debt={debt} onClose={() => setMode('detail')} />

  async function toggleSettled() {
    haptic()
    await db.debts.update(debt.id, { settledAt: debt.settledAt ? undefined : Date.now() })
  }

  /** Löschen: verknüpfte Buchungen bleiben erhalten, werden aber zu „Sonstiges" */
  async function remove() {
    if (!confirm) return setConfirm(true)
    await db.transaction('rw', db.debts, db.transactions, db.recurring, async () => {
      const linked = await db.transactions.where('debtId').equals(debt.id).toArray()
      for (const t of linked) {
        const categoryId = t.categoryId ?? (t.type === 'income' ? 'other-in' : 'other-out')
        await db.transactions.put({ ...t, debtId: undefined, categoryId })
      }
      const linkedRecs = await db.recurring.filter((r) => r.debtId === debt.id).toArray()
      for (const r of linkedRecs) await db.recurring.put({ ...r, debtId: undefined, categoryId: r.categoryId ?? 'other-out' })
      await db.debts.delete(debt.id)
    })
    onClose()
  }

  return (
    <Sheet title={isDebt ? `Schuld bei ${debt.person}` : `Forderung an ${debt.person}`} onClose={onClose}>
      <div className="mb-5 text-center">
        <div className="label mb-1">{p.done ? 'Erledigt' : 'Noch offen'}</div>
        <Amount cents={p.done ? debt.amount : p.remaining} tone={isDebt ? 'expense' : 'income'} className="text-[42px] leading-none" />
        <ProgressBar ratio={p.ratio} className="mx-auto mt-4 w-4/5" />
        <div className="mt-2 text-xs text-mute">
          {euro(p.paid)} von {euro(debt.amount)} {isDebt ? 'zurückgezahlt' : 'zurückbekommen'}
        </div>
      </div>

      <div className="card mb-4 divide-y divide-line text-sm">
        <InfoRow label={isDebt ? 'Geliehen am' : 'Verliehen am'} value={formatDate(debt.date)} />
        {debt.dueDate && <InfoRow label="Fällig" value={formatDate(debt.dueDate)} warn={!p.done && debt.dueDate < todayISO()} />}
        {rate && (
          <InfoRow
            label="Rate"
            value={`${euro(rate.amount)} ${rhythmLabel[rate.rhythm]}${rate.paused ? ' (pausiert)' : ''}`}
            onClick={() => go('/vault/recurring', true)}
          />
        )}
        {debt.note && <InfoRow label="Notiz" value={debt.note} />}
      </div>

      {payments.length > 0 && (
        <div className="mb-4">
          <div className="label mb-1.5 px-1">Rückzahlungen</div>
          <div className="card divide-y divide-line text-sm">
            {payments.map((t: Transaction) => (
              <button key={t.id} onClick={() => go(`/cashflow?edit=${t.id}`)} className="press flex w-full items-center justify-between px-4 py-2.5 text-left">
                <span className="flex items-center gap-2 text-mute">
                  {formatDate(t.date)} · {accName(t.accountId)}
                  {t.source === 'recurring' && <Repeat size={12} className="text-gold/70" />}
                </span>
                <Amount cents={t.amount} tone={isDebt ? 'expense' : 'income'} className="text-lg" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {!p.done && (
          <PrimaryButton onClick={() => setMode('pay')}>{isDebt ? 'Rückzahlung buchen' : 'Rückzahlung erhalten'}</PrimaryButton>
        )}
        {!p.done && isDebt && !rate && (
          <PrimaryButton variant="ghost" onClick={() => go(`/vault/recurring?debt=${debt.id}`, true)}>
            Als Rate einrichten
          </PrimaryButton>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <PrimaryButton variant="ghost" onClick={() => setMode('edit')}>
            Bearbeiten
          </PrimaryButton>
          {(debt.settledAt || !p.done) && (
            <PrimaryButton variant="ghost" onClick={toggleSettled}>
              {debt.settledAt ? 'Wieder öffnen' : 'Erledigt'}
            </PrimaryButton>
          )}
        </div>
        <PrimaryButton variant="danger" onClick={remove}>
          {confirm ? 'Sicher? Nochmal tippen' : 'Löschen'}
        </PrimaryButton>
      </div>
      <p className="mt-2 text-center text-[11px] text-faint">Beim Löschen bleiben die Buchungen im Ledger.</p>
    </Sheet>
  )
}

function InfoRow({ label, value, warn, onClick }: { label: string; value: string; warn?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={`flex w-full items-center justify-between px-4 py-2.5 text-left ${onClick ? 'press' : ''}`}>
      <span className="text-mute">{label}</span>
      <span className={warn ? 'text-warn' : onClick ? 'text-gold' : 'text-paper'}>{value}</span>
    </Tag>
  )
}

// ── Rückzahlung buchen ──────────────────────────────────────

function PaySheet({ debt, remaining, onClose }: { debt: Debt; remaining: number; onClose: () => void }) {
  const accounts = useAccounts().filter((a) => !a.archived)
  const defaultAcc = accounts.find((a) => a.isDefault) ?? accounts[0]
  const [amount, setAmount] = useState(centsToInput(remaining))
  const [accountId, setAccountId] = useState('')
  const [date, setDate] = useState(todayISO())
  const cents = parseEuro(amount)
  const acc = accountId || defaultAcc?.id || ''
  const valid = cents !== null && cents > 0 && !!acc

  async function save() {
    if (!valid) return
    haptic()
    await db.transactions.add({
      id: newId(),
      type: repaymentType(debt), // Schuld: Ausgabe (Tilgung) · Forderung: Einnahme
      amount: cents!,
      accountId: acc,
      date,
      createdAt: Date.now(),
      source: 'manual',
      debtId: debt.id,
    })
    onClose()
  }

  return (
    <Sheet title={debt.direction === 'debt' ? `Rückzahlung an ${debt.person}` : `Rückzahlung von ${debt.person}`} onClose={onClose}>
      <Field label={`Betrag (offen: ${euro(remaining)})`}>
        <MoneyInput value={amount} onChange={setAmount} autoFocus />
      </Field>
      <div className="mb-4">
        <span className="label mb-1.5 block">{debt.direction === 'debt' ? 'Von Konto' : 'Auf Konto'}</span>
        <AccountChips accounts={accounts} value={acc} onPick={setAccountId} />
      </div>
      <Field label="Datum">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </Field>
      <PrimaryButton onClick={save} disabled={!valid}>
        Buchen
      </PrimaryButton>
    </Sheet>
  )
}

// ── Neu / Bearbeiten ────────────────────────────────────────

function DebtForm({ debt, onClose }: { debt: Debt | null; onClose: () => void }) {
  const accounts = useAccounts().filter((a) => !a.archived)
  const defaultAcc = accounts.find((a) => a.isDefault) ?? accounts[0]
  const [direction, setDirection] = useState<DebtDirection>(debt?.direction ?? 'debt')
  const [person, setPerson] = useState(debt?.person ?? '')
  const [amount, setAmount] = useState(debt ? centsToInput(debt.amount) : '')
  const [date, setDate] = useState(debt?.date ?? todayISO())
  const [dueDate, setDueDate] = useState(debt?.dueDate ?? '')
  const [note, setNote] = useState(debt?.note ?? '')
  const [book, setBook] = useState(true) // nur bei „Neu": Geldfluss gleich mitbuchen
  const [accountId, setAccountId] = useState('')
  const acc = accountId || defaultAcc?.id || ''

  const cents = parseEuro(amount)
  const valid = person.trim() !== '' && cents !== null && cents > 0 && !!date

  async function save() {
    if (!valid) return
    haptic()
    const data: Debt = {
      id: debt?.id ?? newId(),
      direction,
      person: person.trim(),
      amount: cents!,
      date,
      dueDate: dueDate || undefined,
      note: note.trim() || undefined,
      settledAt: debt?.settledAt,
      createdAt: debt?.createdAt ?? Date.now(),
    }
    await db.transaction('rw', db.debts, db.transactions, async () => {
      await db.debts.put(data)
      if (!debt && book && acc) {
        // Schuld: Geld kommt aufs Konto (Einnahme „Leihe") · Forderung: Geld geht vom Konto (Ausgabe „Verliehen")
        await db.transactions.add({
          id: newId(),
          type: direction === 'debt' ? 'income' : 'expense',
          amount: data.amount,
          accountId: acc,
          categoryId: direction === 'debt' ? 'loan-in' : undefined,
          date,
          createdAt: Date.now(),
          source: 'manual',
          debtId: data.id,
        })
      }
    })
    onClose()
  }

  const isDebt = direction === 'debt'
  return (
    <Sheet title={debt ? 'Bearbeiten' : 'Neu'} onClose={onClose}>
      {!debt && (
        <div className="mb-4">
          <Segmented
            value={direction}
            onChange={setDirection}
            options={[
              { value: 'debt', label: 'Ich habe geliehen' },
              { value: 'claim', label: 'Ich habe verliehen' },
            ]}
          />
        </div>
      )}
      <Field label={isDebt ? 'Bei wem?' : 'An wen?'}>
        <input value={person} onChange={(e) => setPerson(e.target.value)} className={inputClass} placeholder="Name" />
      </Field>
      <Field label="Betrag">
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      <div className="flex gap-3">
        <div className="flex-1">
          <Field label="Datum">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <div className="flex-1">
          <Field label="Fällig (optional)">
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>
      <Field label="Notiz">
        <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder="optional" />
      </Field>

      {!debt && (
        <>
          <ToggleRow label={isDebt ? 'Geld kam auf mein Konto' : 'Geld ging von meinem Konto'} on={book} onChange={setBook} />
          {book && (
            <div className="-mt-1 mb-4">
              <AccountChips accounts={accounts} value={acc} onPick={setAccountId} />
            </div>
          )}
          <p className="mb-4 text-xs leading-relaxed text-faint">
            {book
              ? `Bucht ${isDebt ? 'eine Einnahme „Leihe"' : 'eine Ausgabe „Verliehen"'} – dein Net Worth bleibt gleich, weil die ${isDebt ? 'Schuld' : 'Forderung'} gegengerechnet wird.`
              : 'Aus, wenn das Geld schon in deinem Startsaldo steckt.'}
          </p>
        </>
      )}

      <PrimaryButton onClick={save} disabled={!valid}>
        Speichern
      </PrimaryButton>
    </Sheet>
  )
}
