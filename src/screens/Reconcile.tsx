// Reconcile: echten Kontostand je Konto eintippen, Differenz sehen und als
// „Nicht erfasst" buchen. Danach stimmt DENAR wieder mit der Bank überein.
// Beim Depot-Konto (TR) wird zusätzlich der aktuelle Depotwert aktualisiert.
import { useState } from 'react'
import { Check } from 'lucide-react'
import { db, newId } from '../db/db'
import type { Transaction } from '../db/types'
import { Amount, Header, MoneyInput, PrimaryButton } from '../components/ui'
import { useBalances } from '../lib/hooks'
import { centsToInput, euro, euroSigned, parseEuro } from '../lib/money'
import { todayISO } from '../lib/dates'
import { setSetting } from '../lib/settings'
import { haptic } from '../lib/haptic'
import { goBack } from '../lib/router'
import { showToast } from '../components/Toast'

export function Reconcile() {
  const { accounts, balances } = useBalances()
  const visible = accounts.filter((a) => !a.archived)
  const [actual, setActual] = useState<Record<string, string>>({})
  const [depot, setDepot] = useState<Record<string, string>>({})

  // Differenz je Konto (nur wo etwas eingetippt wurde)
  const diffs = visible.map((a) => {
    const parsed = actual[a.id]?.trim() ? parseEuro(actual[a.id]) : null
    return { a, parsed, diff: parsed === null ? 0 : parsed - (balances[a.id] ?? 0) }
  })
  const invalid = visible.some((a) => actual[a.id]?.trim() && parseEuro(actual[a.id]) === null)

  async function save() {
    if (invalid) return
    haptic()
    const now = Date.now()
    const txs: Transaction[] = diffs
      .filter((d) => d.parsed !== null && d.diff !== 0)
      .map((d) => ({
        id: newId(),
        type: d.diff > 0 ? 'income' : 'expense',
        amount: Math.abs(d.diff),
        accountId: d.a.id,
        categoryId: d.diff > 0 ? 'unrecorded-in' : 'unrecorded-out',
        date: todayISO(),
        note: 'Kontoabgleich',
        createdAt: now,
        source: 'reconcile',
      }))
    await db.transaction('rw', db.transactions, db.accounts, db.settings, async () => {
      if (txs.length) await db.transactions.bulkAdd(txs)
      for (const [id, text] of Object.entries(depot)) {
        const v = parseEuro(text)
        if (text.trim() && v !== null && v >= 0) await db.accounts.update(id, { depotValue: v })
      }
      await setSetting('lastReconcile', now)
    })
    showToast(txs.length ? `${txs.length} Differenz${txs.length > 1 ? 'en' : ''} als „Nicht erfasst" gebucht` : 'Alles stimmt überein')
    goBack('/')
  }

  return (
    <div className="flex h-full flex-col">
      <Header title="RECONCILE" back="/" />
      <main className="animate-rise no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 pb-6">
        <p className="px-1 text-sm leading-relaxed text-mute">
          Tipp den echten Kontostand aus deiner Bank-App ein. Differenzen werden als „Nicht erfasst" gebucht. Leere Felder werden übersprungen.
        </p>
        {diffs.map(({ a, parsed, diff }) => (
          <div key={a.id} className="card space-y-3 px-4 py-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[15px] text-paper">{a.name}</span>
              <span className="text-xs text-mute">
                laut DENAR <Amount cents={balances[a.id] ?? 0} className="text-base" />
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <MoneyInput value={actual[a.id] ?? ''} onChange={(v) => setActual({ ...actual, [a.id]: v })} />
              </div>
              <button
                onClick={() => setActual({ ...actual, [a.id]: ((balances[a.id] ?? 0) < 0 ? '-' : '') + centsToInput(Math.abs(balances[a.id] ?? 0)) })}
                className="press grid h-[52px] w-12 shrink-0 place-items-center rounded-xl border border-line text-gold"
                aria-label="Stimmt"
                title="Stimmt genau"
              >
                <Check size={18} />
              </button>
            </div>
            {parsed !== null && (
              <div className={`text-sm ${diff === 0 ? 'text-gold' : 'text-paper'}`}>
                {diff === 0 ? 'Stimmt genau ✓' : <>Differenz <span className={`num text-base ${diff < 0 ? 'text-warn' : 'text-gold'}`}>{euroSigned(diff)}</span> → wird als „Nicht erfasst" gebucht</>}
              </div>
            )}
            {a.kind === 'depot' && (
              <div>
                <span className="label mb-1.5 block">Depotwert (aktuell {euro(a.depotValue)})</span>
                <MoneyInput value={depot[a.id] ?? ''} onChange={(v) => setDepot({ ...depot, [a.id]: v })} />
              </div>
            )}
          </div>
        ))}
        {invalid && <p className="text-center text-sm text-warn">Bitte nur Zahlen eingeben (z. B. 1.234,56).</p>}
      </main>
      <div className="safe-bottom px-4 pt-2">
        <PrimaryButton onClick={save} disabled={invalid}>
          Abgleich speichern
        </PrimaryButton>
      </div>
    </div>
  )
}
