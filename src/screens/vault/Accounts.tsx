// Accounts: Net Worth, alle Konten mit Saldo, darunter Debts & Claims.
import { useState } from 'react'
import { ChevronRight, Pencil } from 'lucide-react'
import { db } from '../../db/db'
import type { Account } from '../../db/types'
import { Amount, Field, PrimaryButton, Sheet, inputClass } from '../../components/ui'
import { useBalances } from '../../lib/hooks'
import { centsToInput, parseEuro } from '../../lib/money'
import { go } from '../../lib/router'
import { haptic } from '../../lib/haptic'
import { euro } from '../../lib/money'
import { DebtsClaims } from './DebtsClaims'

export function Accounts() {
  const { accounts, balances, netWorth, accountsTotal, openDebt, openClaim } = useBalances()
  const [depotEdit, setDepotEdit] = useState<Account | null>(null)
  const visible = accounts.filter((a) => !a.archived)

  return (
    <div className="space-y-6 pt-2">
      <div className="card px-5 py-6 text-center">
        <div className="label mb-2">Net Worth</div>
        <Amount cents={netWorth} tone={netWorth < 0 ? 'auto' : 'plain'} className="text-[44px] leading-none" />
        {/* Zusammensetzung, sobald Schulden/Forderungen existieren */}
        {(openDebt > 0 || openClaim > 0) && (
          <div className="mt-3 text-xs text-mute">
            Konten {euro(accountsTotal)}
            {openDebt > 0 && ` · Schulden −${euro(openDebt)}`}
            {openClaim > 0 && ` · Forderungen +${euro(openClaim)}`}
          </div>
        )}
      </div>

      <section>
        <div className="label mb-2 px-1">Konten</div>
        <div className="space-y-2.5">
          {visible.map((a) => {
            const bal = balances[a.id] ?? 0
            const isDepot = a.kind === 'depot'
            return (
              <div key={a.id} className="card overflow-hidden">
                {/* Tippen öffnet das Ledger, gefiltert auf dieses Konto */}
                <button onClick={() => go(`/vault/ledger?account=${a.id}`)} className="press flex w-full items-center gap-3 px-4 py-4 text-left active:bg-card-hi">
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] text-paper">{a.name}</div>
                    <div className="truncate text-xs text-mute">{a.purpose}</div>
                  </div>
                  <Amount
                    cents={isDepot ? bal + a.depotValue : bal}
                    tone={bal < 0 && !isDepot ? 'auto' : 'plain'}
                    className="text-2xl"
                  />
                  <ChevronRight size={18} className="text-faint" />
                </button>
                {isDepot && (
                  <div className="grid grid-cols-2 divide-x divide-line border-t border-line text-sm">
                    <div className="px-4 py-2.5">
                      <div className="text-[11px] text-mute">Guthaben</div>
                      <Amount cents={bal} tone={bal < 0 ? 'auto' : 'plain'} className="text-lg" />
                    </div>
                    <button onClick={() => setDepotEdit(a)} className="press flex items-center justify-between px-4 py-2.5 text-left active:bg-card-hi">
                      <div>
                        <div className="text-[11px] text-mute">Depotwert</div>
                        <Amount cents={a.depotValue} className="text-lg" />
                      </div>
                      <Pencil size={15} className="text-gold/70" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <DebtsClaims />

      {depotEdit && <DepotSheet account={depotEdit} onClose={() => setDepotEdit(null)} />}
    </div>
  )
}

/** Depotwert manuell eintragen (Trade Republic) */
function DepotSheet({ account, onClose }: { account: Account; onClose: () => void }) {
  const [text, setText] = useState(account.depotValue ? centsToInput(account.depotValue) : '')
  const value = parseEuro(text)

  async function save() {
    if (value === null || value < 0) return
    haptic()
    await db.accounts.update(account.id, { depotValue: value })
    onClose()
  }

  return (
    <Sheet title={`Depotwert ${account.name}`} onClose={onClose}>
      <Field label="Aktueller Depotwert in €">
        <input
          autoFocus
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          placeholder="0,00"
          className={`${inputClass} num text-2xl`}
        />
      </Field>
      <PrimaryButton onClick={save} disabled={value === null || value < 0}>
        Speichern
      </PrimaryButton>
    </Sheet>
  )
}
