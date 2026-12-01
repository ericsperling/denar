// Privatsphäre-Modus: Tippen auf einen großen Betrag macht ALLE Beträge
// verschwommen (z. B. wenn jemand mitschaut). Nochmal tippen = wieder sichtbar.
// Gemerkt in localStorage, damit die App auch verschwommen wieder startet.
import { useSyncExternalStore } from 'react'
import { haptic } from './haptic'

const KEY = 'denar-privacy'
const listeners = new Set<() => void>()

function apply(on: boolean) {
  document.documentElement.classList.toggle('privacy', on)
}

export function isPrivate(): boolean {
  return localStorage.getItem(KEY) === '1'
}

/** beim Start einmal aufrufen */
export function initPrivacy() {
  apply(isPrivate())
}

export function togglePrivacy() {
  haptic()
  const on = !isPrivate()
  localStorage.setItem(KEY, on ? '1' : '0')
  apply(on)
  listeners.forEach((l) => l())
}

export function usePrivacy(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    isPrivate,
  )
}
