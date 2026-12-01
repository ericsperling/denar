// Einstellungen: Konten frei bearbeiten (Name, Zweck, Art, Startsaldo,
// Standardkonto, Reihenfolge, archivieren/löschen) + Sicherheit & Daten.
import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Star } from 'lucide-react'
import { db, newId } from '../db/db'
import type { Account, AccountKind } from '../db/types'
import { Amount, Field, Header, PrimaryButton, Segmented, Sheet, inputClass } from '../components/ui'
import { useAccounts } from '../lib/hooks'
import { centsToInput, parseEuro } from '../lib/money'
import { haptic } from '../lib/haptic'
import { SecurityData } from './SecurityData'

export function Settings() {
  const accounts = useAccounts()
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const active = accounts.filter((a) => !a.archived)
  const archived = accounts.filter((a) => a.archived)

  /** Konto in der Liste nach oben/unten schieben (tauscht die order-Werte) */
  async function move(a: Account, dir: -1 | 1) {
    const i = active.indexOf(a)
    const other = active[i + dir]
    if (!other) return
    await db.transaction('rw', db.accounts, async () => {
      await db.accounts.update(a.id, { order: other.order })
      await db.accounts.update(other.id, { order: a.order })
    })
  }

  return (
    <div className="flex h-full flex-col">
      <Header title="EINSTELLUNGEN" back="/" />
      <main className="animate-rise no-scrollbar flex-1 overflow-y-auto px-4 pb-8">
        <div className="label mb-2 px-1 pt-2">Konten</div>
        <div className="card divide-y divide-line overflow-hidden">
          {active.map((a, i) => (
            <div key={a.id} className="flex items-center">
              <button onClick={() => setEditing(a)} className="press flex min-w-0 flex-1 items-center gap-2 px-4 py-3.5 text-left active:bg-card-hi">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[15px] text-paper">
                    {a.name}
                    {a.isDefault && <Star size={13} className="fill-gold text-gold" aria-label="Standardkonto" />}
                  </div>
                  <div className="truncate text-xs text-mute">
                    Startsaldo <Amount cents={a.startBalance} className="text-sm" />
                    {a.kind === 'depot' && ' · mit Depot'}
                  </div>
                </div>
              </button>
              <button onClick={() => move(a, -1)} disabled={i === 0} className="press grid h-12 w-10 place-items-center text-mute disabled:opacity-20" aria-label="Nach oben">
                <ArrowUp size={17} />
              </button>
              <button onClick={() => move(a, 1)} disabled={i === active.length - 1} className="press grid h-12 w-10 place-items-center text-mute disabled:opacity-20" aria-label="Nach unten">
                <ArrowDown size={17} />
              </button>
            </div>
          ))}
        </div>
        <button onClick={() => setEditing('new')} className="press mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-hi py-3.5 text-sm text-gold">
          <Plus size={17} /> Konto hinzufügen
        </button>

        {archived.length > 0 && (
          <>
            <div className="label mb-2 mt-6 px-1">Archiviert</div>
            <div className="card divide-y divide-line overflow-hidden">
              {archived.map((a) => (
                <div key={a.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="text-mute">{a.name}</span>
                  <button onClick={() => db.accounts.update(a.id, { archived: false })} className="press text-gold">
                    Wiederherstellen
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <SecurityData />

        <p className="mt-8 px-1 text-xs leading-relaxed text-faint">
          Startsaldo = Kontostand an dem Tag, ab dem du in DENAR buchst. Der aktuelle Saldo ergibt sich daraus plus alle
          Buchungen. Alle Daten bleiben nur auf diesem Gerät.
        </p>
        <p className="mt-2 px-1 text-xs text-faint">DENAR · 1.0</p>
      </main>

      {editing && (
        <AccountSheet account={editing === 'new' ? null : editing} all={accounts} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

/** Konto anlegen oder bearbeiten */
function AccountSheet({ account, all, onClose }: { account: Account | null; all: Account[]; onClose: () => void }) {
  const [name, setName] = useState(account?.name ?? '')
  const [purpose, setPurpose] = useState(account?.purpose ?? '')
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? 'bank')
  const [start, setStart] = useState(account?.startBalance ? centsToInput(Math.abs(account.startBalance)) : '')
  const [negative, setNegative] = useState((account?.startBalance ?? 0) < 0)
  const [isDefault, setIsDefault] = useState(account?.isDefault ?? false)
  const [confirm, setConfirm] = useState(false)

  const parsed = parseEuro(start)
  const valid = name.trim() !== '' && parsed !== null

  async function save() {
    if (!valid) return
    haptic()
    const startBalance = (negative ? -1 : 1) * Math.abs(parsed!)
    const data: Account = {
      id: account?.id ?? newId(),
      name: name.trim(),
      purpose: purpose.trim(),
      kind,
      startBalance,
      depotValue: account?.depotValue ?? 0,
      isDefault,
      order: account?.order ?? Math.max(-1, ...all.map((a) => a.order)) + 1,
      archived: account?.archived ?? false,
    }
    await db.transaction('rw', db.accounts, async () => {
      // Es gibt genau ein Standardkonto
      if (isDefault) await db.accounts.toCollection().modify({ isDefault: false })
      await db.accounts.put(data)
    })
    onClose()
  }

  /** Löschen, wenn noch keine Buchungen existieren – sonst nur archivieren (Buchungen bleiben erhalten) */
  async function removeOrArchive() {
    if (!account) return
    if (!confirm) return setConfirm(true)
    const used =
      (await db.transactions.where('accountId').equals(account.id).count()) +
      (await db.transactions.where('toAccountId').equals(account.id).count())
    await db.transaction('rw', db.accounts, async () => {
      if (used > 0) await db.accounts.update(account.id, { archived: true, isDefault: false })
      else await db.accounts.delete(account.id)
      // Standardkonto weg? → erstes übriges Konto wird Standard
      if (account.isDefault) {
        const next = all.find((a) => a.id !== account.id && !a.archived)
        if (next) await db.accounts.update(next.id, { isDefault: true })
      }
    })
    onClose()
  }

  return (
    <Sheet title={account ? 'Konto bearbeiten' : 'Neues Konto'} onClose={onClose}>
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="z. B. Sparkasse" />
      </Field>
      <Field label="Zweck">
        <input value={purpose} onChange={(e) => setPurpose(e.target.value)} className={inputClass} placeholder="z. B. Alltag" />
      </Field>
      <div className="mb-4">
        <span className="label mb-1.5 block">Art</span>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'bank', label: 'Konto' },
            { value: 'depot', label: 'Konto + Depot' },
          ]}
        />
      </div>
      <Field label="Startsaldo in €">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setNegative(!negative)}
            className={`press w-14 shrink-0 rounded-xl border text-xl ${negative ? 'border-warn/50 text-warn' : 'border-line text-mute'}`}
            aria-label="Vorzeichen umschalten"
          >
            {negative ? '−' : '+'}
          </button>
          <input inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} className={`${inputClass} num text-xl`} placeholder="0,00" />
        </div>
      </Field>
      <button
        type="button"
        onClick={() => setIsDefault(!isDefault)}
        className={`press mb-5 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-sm ${isDefault ? 'border-line-hi text-gold' : 'border-line text-mute'}`}
      >
        Standardkonto für CASHFLOW
        <Star size={17} className={isDefault ? 'fill-gold' : ''} />
      </button>

      <div className="space-y-2.5">
        <PrimaryButton onClick={save} disabled={!valid}>
          Speichern
        </PrimaryButton>
        {account && (
          <PrimaryButton onClick={removeOrArchive} variant="danger">
            {confirm ? 'Sicher? Nochmal tippen' : 'Konto entfernen'}
          </PrimaryButton>
        )}
      </div>
      {account && <p className="mt-2 text-center text-[11px] text-faint">Konten mit Buchungen werden nur archiviert.</p>}
    </Sheet>
  )
}
