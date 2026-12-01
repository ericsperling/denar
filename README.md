# DENAR

Persönliche Finanz-App (PWA) fürs iPhone. Daten bleiben lokal im Browser (IndexedDB).

## Starten (am PC)

```powershell
cd C:\Users\eric-\Desktop\Claude\denar
npm.cmd run dev
```

Dann im Browser: http://localhost:5180
Aufs iPhone (gleiches WLAN): die „Network"-Adresse aus der Konsole öffnen, z. B. http://192.168.x.x:5180

## Veröffentlichen (GitHub Pages)

Jeder Push auf `main` baut die App und veröffentlicht sie automatisch
(`.github/workflows/deploy.yml`). Einmalig im Repo: **Settings → Pages → Source: GitHub Actions**.

```powershell
cd C:\Users\eric-\Desktop\Claude\denar
git add -A
git commit -m "Beschreibung der Änderung"
git push
```

Die App ist dann unter `https://<github-name>.github.io/denar/` erreichbar.
Auf dem iPhone in Safari öffnen → Teilen → **Zum Home-Bildschirm**.
Nach dem ersten Öffnen funktioniert sie auch offline; neue Versionen werden beim nächsten Start still übernommen.

**Daten:** Sie liegen pro Adresse im Browser. Was du unter `localhost` eingegeben hast,
ist nicht automatisch auf der GitHub-Adresse – dafür Backup exportieren und dort importieren.

App-Icons neu erzeugen (nur wenn sich das Design ändert): `python scripts/make-icons.py`

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/db/` | Datenmodell (`types.ts`), Datenbank (`db.ts`), Startdaten (`seed.ts`) |
| `src/lib/` | Geld, Datum, Salden, Router, Haptik, Live-Abfragen, Recurring/Auto-Buchung (`recurring.ts`), Schulden (`debts.ts`), Monatsbilanz/Töpfe (`monthly.ts`), Sparziele (`goals.ts`), Daily Allowance, Erinnerungen, PIN, Backup, Privatsphäre |
| `src/components/` | UI-Bausteine (`ui.tsx`), Kategorie-Icons (`icons.ts`) |
| `src/screens/` | Startbildschirm, CASHFLOW, VAULT, Einstellungen (+ Sicherheit & Daten), Reconcile |
| `src/screens/vault/` | Accounts (+ Debts & Claims), Recurring, Ledger, Balance, Goals |

Beträge sind überall **Cent als Integer**. Kontostände werden nicht gespeichert,
sondern aus Startsaldo + Buchungen berechnet (`src/lib/balances.ts`).

## Stand

- [x] Phase 1 – Setup, Datenmodell, Design, Startbildschirm, CASHFLOW, Accounts, Ledger
- [x] Phase 2 – Recurring inkl. Auto-Buchung, Debts & Claims
- [x] Phase 3 – Balance (T-Konto), Finanzaufteilung, Goals
- [x] Phase 4 – Daily Allowance, PIN, Privatsphäre, Monthly Close, Reconcile, Backup, Abo-Check
- [x] Phase 5 – PWA (Home-Bildschirm, offline) + Deployment (GitHub Pages)
