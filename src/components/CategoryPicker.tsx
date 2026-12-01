// Kategorie-Auswahl als Icon-Reihe (seitlich wischbar). Für Formulare in Sheets.
import type { Category } from '../db/types'
import { iconFor } from './icons'

export function CategoryPicker({
  categories,
  value,
  onPick,
}: {
  categories: Category[]
  value?: string
  onPick: (id: string) => void
}) {
  return (
    <div className="no-scrollbar -mx-5 flex gap-1 overflow-x-auto px-4">
      {categories.map((c) => {
        const Icon = iconFor(c.icon)
        const active = c.id === value
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onPick(c.id)}
            aria-label={c.name}
            aria-pressed={active}
            className="press flex w-[66px] shrink-0 flex-col items-center gap-1"
          >
            <span
              className={`grid h-11 w-11 place-items-center rounded-full border ${
                active ? 'border-gold bg-gold/15 text-gold' : 'border-line bg-ink text-mute'
              }`}
            >
              <Icon size={19} strokeWidth={1.5} />
            </span>
            <span className={`w-full truncate text-center text-[10px] ${active ? 'text-gold' : 'text-mute'}`}>{c.name}</span>
          </button>
        )
      })}
    </div>
  )
}
