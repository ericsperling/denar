// Einstellungen im Schlüssel-Wert-Speicher (Tabelle „settings").
// Bekannte Schlüssel:
//   pin              – { salt, hash } der PIN-Sperre
//   lastReconcile    – Zeitstempel des letzten Kontoabgleichs
//   lastBackup       – Zeitstempel des letzten Backups
//   lastClosedMonth  – 'YYYY-MM' des zuletzt abgeschlossenen Monats (Monthly Close)
//   dismissedRenewals – { [recurringId]: 'YYYY-MM-DD' } weggeklickte Abo-Erinnerungen
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return row === undefined ? fallback : (row.value as T)
}

export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value })
}

/** Live-Wert einer Einstellung. undefined = noch nicht geladen. */
export function useSetting<T>(key: string, fallback: T): T | undefined {
  return useLiveQuery(async () => {
    const row = await db.settings.get(key)
    return row === undefined ? fallback : (row.value as T)
  }, [key])
}
