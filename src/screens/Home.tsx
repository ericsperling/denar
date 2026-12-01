// Startbildschirm: DENAR, Net Worth, Daily Allowance, Erinnerungen, zwei große Buttons.
// Tippen auf einen Betrag schaltet die Privatsphäre (alle Beträge verschwommen) um.
import { useState } from 'react'
import { BellRing, CalendarClock, DatabaseBackup, Eye, EyeOff, Plus, Scale, Settings as Gear, Vault as VaultIcon, X } from 'lucide-react'
import { Amount } from '../components/ui'
import { MonthlyClose } from '../components/MonthlyClose'
import { useBalances, useRecurring } from '../lib/hooks'
import { monthTotals } from '../lib/balances'
import { monthKey, monthName, shiftMonth } from '../lib/dates'
import { dailyAllowance } from '../lib/allowance'
import { buildReminders, type Reminder } from '../lib/reminders'
import { setSetting, useSetting } from '../lib/settings'
import { togglePrivacy, usePrivacy } from '../lib/privacy'
import { euro } from '../lib/money'
import { go } from '../lib/router'

const reminderIcon = { debt: BellRing, renewal: CalendarClock, reconcile: Scale, backup: DatabaseBackup }

export function Home() {
  const { accounts, txs, debts, netWorth } = useBalances()
  const recs = useRecurring()
  const privacy = usePrivacy()
  const lastReconcile = useSetting<number | null>('lastReconcile', null)
  const lastBackup = useSetting<number | null>('lastBackup', null)
  const dismissed = useSetting<Record<string, string>>('dismissedRenewals', {})
  const lastClosed = useSetting<string | null>('lastClosedMonth', null)
  const [closeLater, setCloseLater] = useState(false)

  const month = monthKey(new Date())
  const { income, expense } = monthTotals(txs, month)
  const allowance = dailyAllowance(txs, { accounts, debts }, recs)

  // Hinweis für den Anfang: noch keine Startsalden eingetragen
  const needsSetup = accounts.length > 0 && txs.length === 0 && accounts.every((a) => a.startBalance === 0)

  const reminders =
    lastReconcile === undefined || lastBackup === undefined || dismissed === undefined
      ? []
      : buildReminders({ debts, txs, recs, lastReconcile, lastBackup, dismissedRenewals: dismissed })

  // Monthly Close: Vormonat noch nicht abgeschlossen und es gab dort Buchungen
  const prevMonth = shiftMonth(month, -1)
  const showClose =
    !closeLater && lastClosed !== undefined && (lastClosed ?? '') < prevMonth && txs.some((t) => t.date.startsWith(prevMonth))

  async function dismiss(r: Reminder) {
    if (!r.dismiss || !dismissed) return
    await setSetting('dismissedRenewals', { ...dismissed, [r.dismiss.recurringId]: r.dismiss.date })
  }

  return (
    <div className="flex h-full flex-col">
      <header className="safe-top flex items-center justify-between px-4">
        <button onClick={togglePrivacy} className="press grid h-11 w-11 place-items-center rounded-full text-mute" aria-label="Beträge verbergen">
          {privacy ? <EyeOff size={20} strokeWidth={1.5} /> : <Eye size={20} strokeWidth={1.5} />}
        </button>
        <h1 className="font-serif text-[28px] font-semibold tracking-[0.42em] text-gold">DENAR</h1>
        <button onClick={() => go('/settings')} className="press grid h-11 w-11 place-items-center rounded-full text-mute" aria-label="Einstellungen">
          <Gear size={21} strokeWidth={1.5} />
        </button>
      </header>

      <main className="animate-rise no-scrollbar flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-4">
        <div className="my-auto space-y-6">
          {/* Net Worth – Tippen = Privatsphäre */}
          <button onClick={togglePrivacy} className="block w-full text-center">
            <div className="label mb-2">Net Worth</div>
            <Amount cents={netWorth} tone={netWorth < 0 ? 'auto' : 'plain'} className="text-[52px] leading-none" />
          </button>

          <div className="mx-auto h-px w-16 bg-gold/40" />

          {/* Daily Allowance */}
          <button onClick={togglePrivacy} className="card block w-full px-5 py-4 text-center">
            <div className="label mb-1">Daily Allowance</div>
            <div>
              <Amount cents={allowance.perDay} tone={allowance.available > 0 ? 'income' : 'auto'} className="text-[34px] leading-tight" />
              <span className="ml-1 text-sm text-mute">/ Tag</span>
            </div>
            <div className={`mt-1 text-xs ${allowance.available < 0 ? 'text-warn' : 'text-mute'}`}>
              {allowance.available < 0 ? 'überzogen um ' : 'noch '}
              <span className="num text-sm">{euro(Math.abs(allowance.available))}</span> für {allowance.daysLeft}{' '}
              {allowance.daysLeft === 1 ? 'Tag' : 'Tage'}
              {allowance.upcoming > 0 && (
                <>
                  {' '}
                  · <span className="num text-sm">{euro(allowance.upcoming)}</span> Fixes noch offen
                </>
              )}
            </div>
          </button>

          <div className="flex justify-center gap-5 text-xs text-mute">
            <span>
              {monthName(month)} rein <Amount cents={income} tone="income" className="text-sm" />
            </span>
            <span>
              raus <Amount cents={expense} tone="expense" className="text-sm" />
            </span>
          </div>

          {reminders.length > 0 && (
            <div className="space-y-2">
              {reminders.slice(0, 3).map((r) => {
                const Icon = reminderIcon[r.kind]
                return (
                  <div key={r.id} className={`card flex items-center ${r.warn ? 'border-warn/40' : ''}`}>
                    <button onClick={() => go(r.path)} className="press flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left text-sm">
                      <Icon size={18} strokeWidth={1.5} className={`shrink-0 ${r.warn ? 'text-warn' : 'text-gold'}`} />
                      <span className="min-w-0 flex-1 text-paper">
                        {r.text}
                        <span className={`block truncate text-xs ${r.warn ? 'text-warn' : 'text-mute'}`}>{r.sub}</span>
                      </span>
                    </button>
                    {r.dismiss && (
                      <button onClick={() => dismiss(r)} className="press grid h-12 w-11 shrink-0 place-items-center text-faint" aria-label="Ausblenden">
                        <X size={16} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {needsSetup && (
            <button onClick={() => go('/settings')} className="press block w-full text-center text-sm text-mute underline decoration-line-hi underline-offset-4">
              Zuerst Startsalden deiner Konten eintragen →
            </button>
          )}
        </div>
      </main>

      {/* Wichtige Buttons unten – mit dem Daumen erreichbar */}
      <footer className="safe-bottom grid grid-cols-2 gap-3 px-4 pt-2">
        <button onClick={() => go('/cashflow')} className="press flex h-32 flex-col items-center justify-center gap-3 rounded-3xl bg-gold text-ink">
          <Plus size={30} strokeWidth={1.6} />
          <span className="text-sm font-semibold tracking-[0.28em]">CASHFLOW</span>
        </button>
        <button onClick={() => go('/vault/accounts')} className="press card flex h-32 flex-col items-center justify-center gap-3 rounded-3xl text-gold">
          <VaultIcon size={30} strokeWidth={1.4} />
          <span className="text-sm font-semibold tracking-[0.28em]">VAULT</span>
        </button>
      </footer>

      {showClose && <MonthlyClose month={prevMonth} onLater={() => setCloseLater(true)} />}
    </div>
  )
}
