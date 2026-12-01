// Backup: alle Daten als eine JSON-Datei sichern und wiederherstellen.
// Auf dem iPhone öffnet „Exportieren" das Teilen-Menü → „In Dateien sichern" → iCloud Drive.
import { db } from '../db/db'
import { todayISO } from './dates'
import { setSetting } from './settings'
import { reconcileCategories } from '../db/seed'

/** Tabellen, die gesichert werden */
const TABLES = ['accounts', 'categories', 'transactions', 'recurring', 'debts', 'goals', 'pots', 'settings'] as const

/** Diese Einstellungen gehören zum Gerät (PIN, Datum des letzten Backups) und werden nicht mitgesichert/überschrieben */
const DEVICE_SETTINGS = ['pin', 'lastBackup']

interface BackupFile {
  app: 'denar'
  schema: number
  exportedAt: string
  data: Record<string, unknown[]>
}

async function buildBackup(): Promise<BackupFile> {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) {
    let rows = await db.table(t).toArray()
    if (t === 'settings') rows = rows.filter((r: { key: string }) => !DEVICE_SETTINGS.includes(r.key))
    data[t] = rows
  }
  return { app: 'denar', schema: db.verno, exportedAt: new Date().toISOString(), data }
}

/**
 * Export: Teilen-Menü (iPhone) oder Download (PC).
 * Gibt 'shared' | 'downloaded' | 'cancelled' zurück.
 */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const backup = await buildBackup()
  const json = JSON.stringify(backup, null, 1)
  const name = `denar-backup-${todayISO()}.json`
  const file = new File([json], name, { type: 'application/json' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      await setSetting('lastBackup', Date.now())
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
      // sonst: auf Download ausweichen
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  await setSetting('lastBackup', Date.now())
  return 'downloaded'
}

/** Datei lesen und prüfen. Wirft einen Fehler mit verständlichem Text, wenn es kein DENAR-Backup ist. */
export async function readBackup(file: File): Promise<BackupFile> {
  let parsed: BackupFile
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error('Die Datei ist kein gültiges JSON.')
  }
  if (parsed?.app !== 'denar' || typeof parsed.data !== 'object') throw new Error('Das ist kein DENAR-Backup.')
  if (!Array.isArray(parsed.data.accounts) || !Array.isArray(parsed.data.transactions)) throw new Error('Das Backup ist unvollständig.')
  return parsed
}

/** Ersetzt ALLE aktuellen Daten durch das Backup (die PIN dieses Geräts bleibt). */
export async function restoreBackup(backup: BackupFile) {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      if (!Array.isArray(backup.data[t])) continue // ältere Backups: fehlende Tabellen unverändert lassen
      const rows = backup.data[t] as { key?: string }[]
      if (t === 'settings') {
        // Geräte-Einstellungen (PIN) behalten
        const keep = await db.settings.where('key').anyOf(DEVICE_SETTINGS).toArray()
        await db.settings.clear()
        await db.settings.bulkPut([...rows.filter((r) => !DEVICE_SETTINGS.includes(r.key ?? '')), ...keep] as never[])
      } else {
        await db.table(t).clear()
        await db.table(t).bulkAdd(rows)
      }
    }
    // Kategorien „Nicht erfasst" müssen immer existieren (ältere Backups kennen sie nicht)
    for (const c of reconcileCategories) if (!(await db.categories.get(c.id))) await db.categories.add(c)
  })
}
