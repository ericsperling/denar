// PIN-Sperre (4 Stellen).
//
// Wichtig zu wissen: Das ist ein Sichtschutz, keine Verschlüsselung. Die Daten
// liegen weiterhin lesbar in der Browser-Datenbank. Die PIN selbst wird nicht im
// Klartext gespeichert, sondern nur ein Prüfwert (Salt + Hash).
//
// Bewusst ein einfacher Hash (FNV-1a, viele Runden) statt crypto.subtle:
// crypto.subtle gibt es nur über https/localhost – übers WLAN (http://192.168…)
// würde man sich sonst aussperren.
import { getSetting, setSetting } from './settings'
import { db } from '../db/db'

interface StoredPin {
  salt: string
  hash: string
}

function fnv1a(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

function hashPin(pin: string, salt: string): string {
  let h = `${salt}:${pin}`
  for (let i = 0; i < 5000; i++) h = fnv1a(h + i).toString(16) + h.slice(0, 24)
  return h.slice(0, 32)
}

export async function hasPin(): Promise<boolean> {
  return (await getSetting<StoredPin | null>('pin', null)) !== null
}

export async function setPin(pin: string) {
  const salt = Math.random().toString(36).slice(2, 12)
  await setSetting('pin', { salt, hash: hashPin(pin, salt) } satisfies StoredPin)
}

export async function verifyPin(pin: string): Promise<boolean> {
  const stored = await getSetting<StoredPin | null>('pin', null)
  if (!stored) return true
  return hashPin(pin, stored.salt) === stored.hash
}

export async function removePin() {
  await db.settings.delete('pin')
}
