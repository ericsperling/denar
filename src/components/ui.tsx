// Wiederverwendbare Bausteine der Oberfläche.
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, X } from 'lucide-react'
import { euro, euroSigned } from '../lib/money'
import { goBack } from '../lib/router'

/** Betrag in Serifenschrift. tone: income = Gold, expense = gebrochenes Weiß, warn = Rot */
export function Amount({
  cents,
  signed = false,
  tone = 'plain',
  className = '',
}: {
  cents: number
  signed?: boolean
  tone?: 'plain' | 'income' | 'expense' | 'muted' | 'auto'
  className?: string
}) {
  // auto: positiv = Gold, negativ = Rot (Warnung)
  const color =
    tone === 'income' ? 'text-gold'
    : tone === 'expense' ? 'text-paper'
    : tone === 'muted' ? 'text-mute'
    : tone === 'auto' ? (cents < 0 ? 'text-warn' : 'text-gold')
    : ''
  return <span className={`num ${color} ${className}`}>{signed ? euroSigned(cents) : euro(cents)}</span>
}

/** Kopfzeile mit Zurück-Pfeil, Titel und optionalem Element rechts */
export function Header({ title, back = '/', right }: { title: string; back?: string | false; right?: ReactNode }) {
  return (
    <header className="safe-top flex items-center gap-2 px-3 pb-2">
      <div className="w-11">
        {back !== false && (
          <button
            onClick={() => goBack(back)}
            className="press grid h-11 w-11 place-items-center rounded-full text-gold"
            aria-label="Zurück"
          >
            <ChevronLeft size={26} strokeWidth={1.6} />
          </button>
        )}
      </div>
      <h1 className="flex-1 text-center font-serif text-xl font-semibold tracking-[0.22em] text-gold">{title}</h1>
      <div className="flex w-11 justify-end">{right}</div>
    </header>
  )
}

/** Umschalter wie bei iOS (z. B. Ausgabe | Einnahme | Umbuchung) */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex rounded-full border border-line bg-card p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`press flex-1 rounded-full py-2 text-sm transition-colors ${
            value === o.value ? 'bg-card-hi text-gold shadow-[inset_0_0_0_1px_var(--color-line-hi)]' : 'text-mute'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Kleiner Auswahl-Knopf (Konto, Filter …) */
export function Chip({
  active,
  onClick,
  children,
  className = '',
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      onClick={onClick}
      className={`press shrink-0 rounded-full border px-3.5 py-2 text-sm whitespace-nowrap ${
        active ? 'border-line-hi bg-card-hi text-gold' : 'border-line text-mute'
      } ${className}`}
    >
      {children}
    </button>
  )
}

/** Blatt, das von unten hereinfährt (für Bearbeiten-Dialoge) */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  // Escape schließt (praktisch am PC)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  // Portal: direkt an <body> – unabhängig von Animationen/Scrollbereichen der Seite
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <div className="animate-fade absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="animate-sheet safe-bottom relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-line bg-card px-5 pt-3">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-faint" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-gold">{title}</h2>
          <button onClick={onClose} className="press grid h-10 w-10 place-items-center text-mute" aria-label="Schließen">
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Beschriftetes Eingabefeld */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="label mb-1.5 block">{label}</span>
      {children}
    </label>
  )
}

export const inputClass =
  'w-full rounded-xl border border-line bg-ink px-3.5 py-3 text-paper outline-none placeholder:text-faint focus:border-line-hi'

/** Großer Haupt-Knopf (unten auf dem Bildschirm) */
export function PrimaryButton({
  children,
  onClick,
  disabled,
  variant = 'gold',
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  variant?: 'gold' | 'ghost' | 'danger'
}) {
  const style =
    variant === 'gold' ? 'bg-gold text-ink font-semibold'
    : variant === 'danger' ? 'border border-warn/40 text-warn'
    : 'border border-line text-paper'
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`press h-14 w-full rounded-2xl text-base tracking-wide disabled:opacity-30 ${style}`}
    >
      {children}
    </button>
  )
}

/** Konto-Auswahl als Chips */
export function AccountChips({
  accounts,
  value,
  onPick,
}: {
  accounts: { id: string; name: string }[]
  value: string
  onPick: (id: string) => void
}) {
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto">
      {accounts.map((a) => (
        <Chip key={a.id} active={a.id === value} onClick={() => onPick(a.id)}>
          {a.name}
        </Chip>
      ))}
    </div>
  )
}

/** Eingabefeld für Euro-Beträge (Text → mit parseEuro() in Cent umwandeln) */
export function MoneyInput({
  value,
  onChange,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  autoFocus?: boolean
}) {
  return (
    <div className="relative">
      <input
        autoFocus={autoFocus}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0,00"
        className={`${inputClass} num pr-10 text-2xl`}
      />
      <span className="num pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xl text-mute">€</span>
    </div>
  )
}

/** Dünner goldener Fortschrittsbalken (ratio 0…1) */
export function ProgressBar({ ratio, className = '' }: { ratio: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-card-hi ${className}`}>
      <div
        className="h-full rounded-full bg-gradient-to-r from-gold-deep to-gold transition-[width] duration-700 ease-out"
        style={{ width: `${Math.round(ratio * 100)}%` }}
      />
    </div>
  )
}

/** Ein/Aus-Zeile (z. B. „Pausiert") */
export function ToggleRow({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className="press mb-4 flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-left text-sm text-paper"
    >
      {label}
      <span className={`relative h-6 w-10 rounded-full transition-colors ${on ? 'bg-gold' : 'bg-card-hi'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-paper transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}
