// Mini-Router über den URL-Hash (#/vault/ledger?account=vr).
// Bewusst ohne Bibliothek – es gibt nur eine Handvoll Seiten.
import { useEffect, useState } from 'react'

export interface Route {
  /** Pfadteile, z. B. ['vault', 'ledger'] */
  parts: string[]
  params: URLSearchParams
}

function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(query) }
}

export function useRoute(): Route {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const onChange = () => setHash(location.hash)
    addEventListener('hashchange', onChange)
    return () => removeEventListener('hashchange', onChange)
  }, [])
  return parse(hash)
}

// Zählt, wie viele Schritte wir innerhalb der App „tief" sind. So weiß goBack(),
// ob history.back() sicher in der App bleibt (wichtig für die Home-Bildschirm-App,
// die keinen Zurück-Knopf hat).
let depth = 0

/** Zu einer Seite wechseln, z. B. go('/cashflow'). replace = ersetzt den Verlaufseintrag. */
export function go(path: string, replace = false) {
  if (replace) {
    location.replace('#' + path)
  } else {
    depth++
    location.hash = path
  }
}

/** Eine Seite zurück – oder zur Fallback-Seite, wenn wir direkt eingestiegen sind. */
export function goBack(fallback = '/') {
  if (depth > 0) {
    depth--
    history.back()
  } else {
    go(fallback, true)
  }
}
