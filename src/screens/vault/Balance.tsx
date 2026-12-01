// Balance: Monatsbilanz als T-Konto + Finanzaufteilung (Töpfe, Soll vs. Ist).
import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { db, newId } from '../../db/db'
import type { Category, Pot } from '../../db/types'
import { Amount, PrimaryButton, Sheet, inputClass } from '../../components/ui'
import { useAccounts, useCategories, useDebts, usePots, useTransactions } from '../../lib/hooks'
import { potReport, tAccount, type TLine } from '../../lib/monthly'
import { monthKey, monthLabel, shiftMonth } from '../../lib/dates'
import { euro } from '../../lib/money'
import { haptic } from '../../lib/haptic'

// gewählten Monat merken, solange die App offen ist
const memory = { month: monthKey(new Date()) }

export function Balance() {
  const txs = useTransactions()
  const accounts = useAccounts()
  const debts = useDebts()
  const categories = useCategories()
  const pots = usePots()
  const [month, setMonth] = useState(memory.month)
  memory.month = month
  const [editPots, setEditPots] = useState(false)

  const t = tAccount(txs, month, { accounts, debts })
  const pr = potReport(t.flows, pots)
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'Sonstiges'

  return (
    <div className="space-y-5 pt-1">
      <div className="flex items-center justify-between">
        <button onClick={() => setMonth(shiftMonth(month, -1))} className="press grid h-10 w-10 place-items-center text-gold" aria-label="Vormonat">
          <ChevronLeft size={22} strokeWidth={1.5} />
        </button>
        <span className="font-serif text-xl font-semibold text-paper">{monthLabel(month)}</span>
        <button onClick={() => setMonth(shiftMonth(month, 1))} className="press grid h-10 w-10 place-items-center text-gold" aria-label="Nächster Monat">
          <ChevronRight size={22} strokeWidth={1.5} />
        </button>
      </div>

      {/* ── T-Konto ───────────────────────────────── */}
      <div className="card overflow-hidden">
        <div className="grid grid-cols-2 border-b border-gold/40">
          <div className="label px-3 py-2.5 text-center !text-gold">Soll</div>
          <div className="label border-l border-gold/40 px-3 py-2.5 text-center !text-gold">Haben</div>
        </div>
        <div className="grid grid-cols-2">
          <Side lines={t.soll} catName={catName} />
          <div className="border-l border-gold/40">
            <Side lines={t.haben} catName={catName} />
          </div>
        </div>
        {/* Summe – doppelt unterstrichen wie in der Buchhaltung */}
        <div className="grid grid-cols-2 border-t border-gold/40">
          <SumCell total={t.total} />
          <div className="border-l border-gold/40">
            <SumCell total={t.total} />
          </div>
        </div>
      </div>

      <p className="-mt-2 px-1 text-center text-xs text-mute">
        {t.rest >= 0 ? (
          <>
            Rest <span className="text-gold">{euro(t.rest)}</span> geht als Übertrag in den {monthLabel(shiftMonth(month, 1)).split(' ')[0]}.
          </>
        ) : (
          <>
            Fehlbetrag <span className="text-warn">{euro(-t.rest)}</span> – mehr ausgegeben als reingekommen.
          </>
        )}
      </p>

      {/* ── Finanzaufteilung ──────────────────────── */}
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="label">Finanzaufteilung</span>
          <button onClick={() => setEditPots(true)} className="press text-sm text-gold">
            Bearbeiten
          </button>
        </div>
        <div className="card space-y-4 px-4 py-4">
          <div className="flex items-baseline justify-between text-xs text-mute">
            <span>Basis: Einkommen</span>
            <Amount cents={pr.income} tone="income" className="text-lg" />
          </div>
          {pr.income === 0 && <p className="text-sm text-mute">Noch keine Einnahmen in diesem Monat – Soll-Werte folgen mit dem Gehalt.</p>}
          {pr.results.map((r) => {
            const over = r.actual > r.target
            // Sparen: mehr ist gut (Gold) · andere Töpfe: drüber ist eine Warnung (Rot)
            const color = r.pot.includeSavings ? (over ? 'text-gold' : 'text-paper') : over && pr.income > 0 ? 'text-warn' : 'text-paper'
            const scale = Math.max(r.target, r.actual, 1)
            return (
              <div key={r.pot.id}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[15px] text-paper">{r.pot.name}</span>
                  <span className={`num text-lg ${color}`}>
                    {euro(r.actual)} <span className="text-sm text-mute">· {Math.round(r.actualPercent)} %</span>
                  </span>
                </div>
                {/* Balken: Ist gefüllt, Soll als feine Markierung */}
                <div className="relative mt-1.5 h-2 rounded-full bg-card-hi">
                  <div
                    className={`h-full rounded-full transition-[width] duration-700 ${over && !r.pot.includeSavings && pr.income > 0 ? 'bg-warn/70' : 'bg-gradient-to-r from-gold-deep to-gold'}`}
                    style={{ width: `${(r.actual / scale) * 100}%` }}
                  />
                  {r.target > 0 && <div className="absolute -top-1 h-4 w-px bg-paper/70" style={{ left: `${(r.target / scale) * 100}%` }} />}
                </div>
                <div className="mt-1 text-[11px] text-mute">
                  Soll {euro(r.target)} ({r.pot.percent} %)
                  {pr.income > 0 && (over ? ` · ${euro(r.actual - r.target)} drüber` : ` · ${euro(r.target - r.actual)} übrig`)}
                </div>
              </div>
            )
          })}
          {pr.unassigned > 0 && (
            <div className="flex justify-between border-t border-line pt-3 text-xs text-mute">
              <span>Ohne Topf (Kategorie nicht zugeordnet)</span>
              <span>{euro(pr.unassigned)}</span>
            </div>
          )}
        </div>
      </section>

      {editPots && <PotsSheet pots={pots} categories={categories.filter((c) => c.kind === 'expense')} onClose={() => setEditPots(false)} />}
    </div>
  )
}

/** Eine Seite des T-Kontos */
function Side({ lines, catName }: { lines: TLine[]; catName: (id: string) => string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="divide-y divide-line">
      {lines.map((l) => {
        const color = l.tone === 'gold' ? 'text-gold' : l.tone === 'warn' ? 'text-warn' : l.amount === 0 ? 'text-faint' : 'text-paper'
        const expandable = !!l.children?.length
        return (
          <div key={l.key}>
            <button
              disabled={!expandable}
              onClick={() => setOpen(!open)}
              className={`flex w-full flex-col items-start px-3 py-2 text-left ${expandable ? 'press' : 'cursor-default'}`}
            >
              <span className={`flex items-center gap-0.5 text-[11px] ${l.tone ? color : 'text-mute'}`}>
                {l.label}
                {expandable && <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />}
              </span>
              <span className={`num text-lg leading-tight ${color}`}>{euro(l.amount)}</span>
            </button>
            {expandable && open && (
              <div className="animate-rise space-y-1 bg-ink/50 px-3 py-2">
                {l.children!.map((c) => (
                  <div key={c.key} className="flex justify-between gap-1 text-[11px]">
                    <span className="truncate text-mute">{catName(c.key)}</span>
                    <span className="num shrink-0 text-[13px] text-paper">{euro(c.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function SumCell({ total }: { total: number }) {
  return (
    <div className="px-3 py-2">
      <span className="block text-[11px] text-mute">Summe</span>
      <span className="num inline-block border-b-[3px] border-double border-gold/50 text-lg leading-tight text-paper">{euro(total)}</span>
    </div>
  )
}

// ── Töpfe bearbeiten ────────────────────────────────────────

function PotsSheet({ pots, categories, onClose }: { pots: Pot[]; categories: Category[]; onClose: () => void }) {
  const [list, setList] = useState<Pot[]>(() => pots.map((p) => ({ ...p, categoryIds: [...p.categoryIds] })))
  const [openId, setOpenId] = useState<string | null>(null)
  const sum = list.reduce((s, p) => s + (Number.isFinite(p.percent) ? p.percent : 0), 0)

  const update = (id: string, patch: Partial<Pot>) => setList((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)))

  /** Kategorie diesem Topf geben (und aus allen anderen entfernen) – nochmal tippen = entfernen */
  function toggleCat(potId: string, catId: string) {
    setList((l) =>
      l.map((p) => {
        const has = p.categoryIds.includes(catId)
        if (p.id === potId) return { ...p, categoryIds: has ? p.categoryIds.filter((c) => c !== catId) : [...p.categoryIds, catId] }
        return { ...p, categoryIds: p.categoryIds.filter((c) => c !== catId) }
      }),
    )
  }

  async function save() {
    if (sum !== 100) return
    haptic()
    await db.transaction('rw', db.pots, async () => {
      await db.pots.clear()
      await db.pots.bulkAdd(list.map((p, i) => ({ ...p, name: p.name.trim() || 'Topf', order: i })))
    })
    onClose()
  }

  return (
    <Sheet title="Finanzaufteilung" onClose={onClose}>
      <div className="space-y-3">
        {list.map((p) => (
          <div key={p.id} className="rounded-2xl border border-line">
            <div className="flex items-center gap-2 p-2">
              <input value={p.name} onChange={(e) => update(p.id, { name: e.target.value })} className={`${inputClass} flex-1 py-2`} aria-label="Name des Topfs" />
              <div className="relative w-20 shrink-0">
                <input
                  inputMode="numeric"
                  value={Number.isFinite(p.percent) ? String(p.percent) : ''}
                  onChange={(e) => update(p.id, { percent: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) })}
                  className={`${inputClass} py-2 pr-7 text-right`}
                  aria-label="Prozent"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-mute">%</span>
              </div>
              <button onClick={() => setList((l) => l.filter((x) => x.id !== p.id))} className="press grid h-10 w-9 shrink-0 place-items-center text-mute" aria-label="Topf löschen">
                <Trash2 size={16} />
              </button>
            </div>
            <button onClick={() => setOpenId(openId === p.id ? null : p.id)} className="press flex w-full items-center justify-between border-t border-line px-3 py-2 text-xs text-mute">
              {p.categoryIds.length} Kategorien{p.includeRepayments ? ' + Tilgung' : ''}
              {p.includeSavings ? ' + Sparen' : ''}
              <ChevronDown size={14} className={`transition-transform ${openId === p.id ? 'rotate-180' : ''}`} />
            </button>
            {openId === p.id && (
              <div className="flex flex-wrap gap-1.5 border-t border-line p-3">
                {categories.map((c) => (
                  <MiniChip key={c.id} on={p.categoryIds.includes(c.id)} onClick={() => toggleCat(p.id, c.id)}>
                    {c.name}
                  </MiniChip>
                ))}
                <MiniChip on={p.includeRepayments} onClick={() => update(p.id, { includeRepayments: !p.includeRepayments })}>
                  Tilgung
                </MiniChip>
                <MiniChip on={p.includeSavings} onClick={() => update(p.id, { includeSavings: !p.includeSavings })}>
                  Sparen (Depot)
                </MiniChip>
              </div>
            )}
          </div>
        ))}
      </div>

      <button
        onClick={() =>
          setList((l) => [...l, { id: newId(), name: 'Neuer Topf', percent: 0, categoryIds: [], includeRepayments: false, includeSavings: false, order: l.length }])
        }
        className="press mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-hi py-3 text-sm text-gold"
      >
        <Plus size={16} /> Topf hinzufügen
      </button>

      <p className={`my-4 text-center text-sm ${sum === 100 ? 'text-gold' : 'text-warn'}`}>
        Summe {sum} %{sum !== 100 && ' – muss 100 % ergeben'}
      </p>
      <PrimaryButton onClick={save} disabled={sum !== 100}>
        Speichern
      </PrimaryButton>
    </Sheet>
  )
}

function MiniChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className={`press rounded-full border px-2.5 py-1 text-xs ${on ? 'border-line-hi bg-card-hi text-gold' : 'border-line text-faint'}`}>
      {children}
    </button>
  )
}
