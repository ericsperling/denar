// Einstellungen → Sicherheit & Daten: PIN-Sperre, Kontoabgleich, Backup.
import { useRef, useState, type ChangeEvent } from 'react'
import { ChevronRight, DatabaseBackup, FileUp, Lock, Scale } from 'lucide-react'
import { LockScreen } from '../components/LockScreen'
import { PrimaryButton, Sheet } from '../components/ui'
import { showToast } from '../components/Toast'
import { removePin } from '../lib/pin'
import { exportBackup, readBackup, restoreBackup } from '../lib/backup'
import { useSetting } from '../lib/settings'
import { autoBook } from '../lib/autobook'
import { go } from '../lib/router'
import { haptic } from '../lib/haptic'

type PinFlow = null | 'setup' | 'verify-change' | 'verify-remove'

const fmtDate = (ts: number | null | undefined) => (ts ? new Date(ts).toLocaleDateString('de-DE') : 'noch nie')

export function SecurityData() {
  const pin = useSetting<unknown>('pin', null)
  const lastReconcile = useSetting<number | null>('lastReconcile', null)
  const lastBackup = useSetting<number | null>('lastBackup', null)
  const [flow, setFlow] = useState<PinFlow>(null)
  const [pending, setPending] = useState<Awaited<ReturnType<typeof readBackup>> | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const hasPin = !!pin

  async function onExport() {
    const res = await exportBackup()
    if (res !== 'cancelled') showToast(res === 'shared' ? 'Backup gesichert' : 'Backup heruntergeladen')
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // dieselbe Datei nochmal wählbar
    if (!file) return
    try {
      setPending(await readBackup(file))
    } catch (err) {
      showToast((err as Error).message)
    }
  }

  return (
    <>
      <div className="label mb-2 mt-7 px-1">Sicherheit</div>
      <div className="card divide-y divide-line overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Lock size={18} strokeWidth={1.5} className="shrink-0 text-gold" />
          <div className="flex-1 text-[15px] text-paper">
            PIN-Sperre
            <div className="text-xs text-mute">{hasPin ? 'an – beim Öffnen und nach 30 s im Hintergrund' : 'aus'}</div>
          </div>
        </div>
        {hasPin ? (
          <div className="grid grid-cols-2 divide-x divide-line text-sm">
            <button onClick={() => setFlow('verify-change')} className="press py-3 text-gold">
              PIN ändern
            </button>
            <button onClick={() => setFlow('verify-remove')} className="press py-3 text-warn/80">
              PIN entfernen
            </button>
          </div>
        ) : (
          <button onClick={() => setFlow('setup')} className="press w-full py-3 text-sm text-gold">
            PIN einrichten
          </button>
        )}
      </div>

      <div className="label mb-2 mt-7 px-1">Daten</div>
      <div className="card divide-y divide-line overflow-hidden">
        <NavRow icon={Scale} title="Kontostände abgleichen" sub={`zuletzt: ${fmtDate(lastReconcile)}`} onClick={() => go('/reconcile')} />
        <NavRow icon={DatabaseBackup} title="Backup exportieren" sub={`letztes: ${fmtDate(lastBackup)} · iPhone: „In Dateien sichern" → iCloud Drive`} onClick={onExport} />
        <NavRow icon={FileUp} title="Backup importieren" sub="ersetzt alle Daten auf diesem Gerät" onClick={() => fileRef.current?.click()} />
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />

      {flow === 'setup' && (
        <LockScreen
          mode="setup"
          onCancel={() => setFlow(null)}
          onDone={() => {
            setFlow(null)
            showToast('PIN gespeichert')
          }}
        />
      )}
      {(flow === 'verify-change' || flow === 'verify-remove') && (
        <LockScreen
          onCancel={() => setFlow(null)}
          onDone={async () => {
            if (flow === 'verify-change') return setFlow('setup')
            await removePin()
            setFlow(null)
            showToast('PIN entfernt')
          }}
        />
      )}
      {pending && <RestoreSheet backup={pending} onClose={() => setPending(null)} />}
    </>
  )
}

function NavRow({ icon: Icon, title, sub, onClick }: { icon: typeof Lock; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="press flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-card-hi">
      <Icon size={18} strokeWidth={1.5} className="shrink-0 text-gold" />
      <div className="min-w-0 flex-1 text-[15px] text-paper">
        {title}
        <div className="truncate text-xs text-mute">{sub}</div>
      </div>
      <ChevronRight size={18} className="text-faint" />
    </button>
  )
}

/** Vor dem Wiederherstellen: zeigen, was drin ist, und doppelt bestätigen lassen */
function RestoreSheet({ backup, onClose }: { backup: Awaited<ReturnType<typeof readBackup>>; onClose: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const count = (t: string) => (Array.isArray(backup.data[t]) ? backup.data[t].length : 0)

  async function restore() {
    if (!confirm) return setConfirm(true)
    haptic()
    await restoreBackup(backup)
    onClose()
    showToast('Backup wiederhergestellt')
    autoBook()
  }

  return (
    <Sheet title="Backup wiederherstellen" onClose={onClose}>
      <div className="card mb-4 divide-y divide-line text-sm">
        <Info label="Erstellt" value={new Date(backup.exportedAt).toLocaleString('de-DE')} />
        <Info label="Buchungen" value={String(count('transactions'))} />
        <Info label="Konten" value={String(count('accounts'))} />
        <Info label="Recurring · Schulden · Ziele" value={`${count('recurring')} · ${count('debts')} · ${count('goals')}`} />
      </div>
      <p className="mb-4 text-sm leading-relaxed text-warn/90">Alle aktuellen Daten auf diesem Gerät werden durch das Backup ersetzt. Die PIN bleibt.</p>
      <PrimaryButton onClick={restore} variant={confirm ? 'danger' : 'gold'}>
        {confirm ? 'Sicher? Nochmal tippen' : 'Wiederherstellen'}
      </PrimaryButton>
    </Sheet>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between px-4 py-2.5">
      <span className="text-mute">{label}</span>
      <span className="text-paper">{value}</span>
    </div>
  )
}
