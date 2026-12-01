// Oberste Komponente: wählt anhand des URL-Hashs die Seite aus.
//   #/                 → Startbildschirm
//   #/cashflow         → Schnellbuchung   (?edit=<id> = Buchung bearbeiten)
//   #/vault/<tab>      → VAULT (accounts | recurring | ledger | balance | goals)
//   #/settings         → Einstellungen
//   #/reconcile        → Kontostände abgleichen
import { useEffect, useRef, useState } from 'react'
import { useRoute } from './lib/router'
import { autoBook } from './lib/autobook'
import { hasPin } from './lib/pin'
import { initPrivacy } from './lib/privacy'
import { Toast } from './components/Toast'
import { LockScreen } from './components/LockScreen'
import { Home } from './screens/Home'
import { Cashflow } from './screens/Cashflow'
import { Vault, type VaultTab } from './screens/Vault'
import { Settings } from './screens/Settings'
import { Reconcile } from './screens/Reconcile'

initPrivacy()

/** Nach so langer Zeit im Hintergrund wird wieder nach der PIN gefragt */
const RELOCK_AFTER_MS = 30_000

export function App() {
  const { parts, params } = useRoute()
  const [page, sub] = parts
  // null = wird noch geprüft (dann nichts anzeigen, damit keine Beträge aufblitzen)
  const [locked, setLocked] = useState<boolean | null>(null)
  const hiddenAt = useRef(0)

  useEffect(() => {
    hasPin().then(setLocked)
    // Fällige Daueraufträge/Abos/Gehalt buchen: beim Öffnen …
    autoBook()
    const onVisibility = async () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
        return
      }
      // … und wenn die App aus dem Hintergrund zurückkommt (z. B. am nächsten Tag)
      autoBook()
      if (Date.now() - hiddenAt.current > RELOCK_AFTER_MS && (await hasPin())) setLocked(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  if (locked === null) return <div className="h-dvh bg-ink" />
  if (locked) return <LockScreen onDone={() => setLocked(false)} />

  let screen
  if (page === 'cashflow') {
    const edit = params.get('edit') ?? undefined
    // key: neue Buchung vs. Bearbeiten sind getrennte Formulare
    screen = <Cashflow key={edit ?? 'new'} editId={edit} />
  } else if (page === 'vault') {
    screen = <Vault tab={(sub as VaultTab) || 'accounts'} params={params} />
  } else if (page === 'settings') {
    screen = <Settings />
  } else if (page === 'reconcile') {
    screen = <Reconcile />
  } else {
    screen = <Home />
  }

  // Auf dem iPhone füllt die App den Bildschirm; am PC wird sie als schmale Spalte zentriert.
  return (
    <div className="mx-auto h-dvh max-w-md overflow-hidden">
      {screen}
      <Toast />
    </div>
  )
}
