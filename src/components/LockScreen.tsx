// Sperrbildschirm: 4-stellige PIN über eigene Zahlentastatur.
// Wird auch zum Einrichten benutzt (mode 'setup': PIN zweimal eingeben).
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Delete } from 'lucide-react'
import { setPin, verifyPin } from '../lib/pin'
import { haptic } from '../lib/haptic'
import { db } from '../db/db'

export function LockScreen({
  mode = 'unlock',
  onDone,
  onCancel,
}: {
  mode?: 'unlock' | 'setup'
  onDone: () => void
  onCancel?: () => void
}) {
  const [digits, setDigits] = useState('')
  const [first, setFirst] = useState<string | null>(null) // Setup: erste Eingabe
  const [error, setError] = useState(false)
  const [forgot, setForgot] = useState(0) // „PIN vergessen" – mehrstufige Bestätigung

  const title = mode === 'unlock' ? 'PIN eingeben' : first ? 'PIN wiederholen' : 'Neue PIN festlegen'

  // Prüfen, sobald 4 Ziffern da sind
  useEffect(() => {
    if (digits.length < 4) return
    const pin = digits
    const t = setTimeout(async () => {
      if (mode === 'unlock') {
        if (await verifyPin(pin)) return onDone()
        fail()
      } else if (!first) {
        setFirst(pin)
        setDigits('')
      } else if (pin === first) {
        await setPin(pin)
        onDone()
      } else {
        setFirst(null)
        fail()
      }
    }, 120)
    return () => clearTimeout(t)
  }, [digits]) // nur bei neuer Ziffer prüfen

  function fail() {
    haptic()
    setError(true)
    setDigits('')
    setTimeout(() => setError(false), 500)
  }

  function press(k: string) {
    if (k === 'back') setDigits((d) => d.slice(0, -1))
    else setDigits((d) => (d.length < 4 ? d + k : d))
  }

  // Tastatur am PC
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      if (e.key === 'Backspace') press('back')
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  /** Notausgang: alles löschen (danach Backup importieren) */
  async function resetAll() {
    if (forgot < 2) return setForgot(forgot + 1)
    await db.delete()
    localStorage.clear()
    location.replace(location.pathname)
  }

  // Portal: direkt an <body>, damit nichts aus der Seite darüber liegt
  return createPortal(
    <div className="animate-fade fixed inset-0 z-[60] mx-auto flex max-w-md flex-col bg-ink">
      <div className="safe-top flex flex-1 flex-col items-center justify-center gap-8 px-6">
        <h1 className="font-serif text-[28px] font-semibold tracking-[0.42em] text-gold">DENAR</h1>
        <div className="text-center">
          <div className="label mb-5">{title}</div>
          <div className={`flex justify-center gap-4 ${error ? 'animate-[shake_0.4s]' : ''}`}>
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`h-3.5 w-3.5 rounded-full border transition-colors ${
                  error ? 'border-warn bg-warn' : i < digits.length ? 'border-gold bg-gold' : 'border-line-hi'
                }`}
              />
            ))}
          </div>
          {error && <div className="mt-4 text-xs text-warn">{mode === 'unlock' ? 'Falsche PIN' : 'PINs stimmen nicht überein'}</div>}
        </div>
      </div>

      <div className="safe-bottom px-6">
        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
            <PinKey key={k} onClick={() => press(k)}>
              {k}
            </PinKey>
          ))}
          <div className="grid place-items-center">
            {onCancel && (
              <button onClick={onCancel} className="press text-sm text-mute">
                Abbrechen
              </button>
            )}
          </div>
          <PinKey onClick={() => press('0')}>0</PinKey>
          <button onClick={() => press('back')} className="press grid h-16 place-items-center text-mute" aria-label="Löschen">
            <Delete size={24} strokeWidth={1.5} />
          </button>
        </div>
        {mode === 'unlock' && (
          <button onClick={resetAll} className={`press mx-auto mt-3 block py-2 text-xs ${forgot ? 'text-warn' : 'text-faint'}`}>
            {forgot === 0 && 'PIN vergessen?'}
            {forgot === 1 && 'Dann hilft nur: alle Daten löschen und Backup importieren. Tippen zum Fortfahren'}
            {forgot === 2 && 'Wirklich ALLE Daten löschen? Nochmal tippen'}
          </button>
        )}
      </div>
    </div>
  , document.body)
}

function PinKey({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="press num no-blur mx-auto grid h-16 w-16 place-items-center rounded-full border border-line text-[30px] text-paper active:bg-card-hi"
    >
      {children}
    </button>
  )
}
