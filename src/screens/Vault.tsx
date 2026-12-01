// VAULT: alles zum Nachschauen, mit unterer Navigation (5 Bereiche).
import { BookOpen, Landmark, Repeat, Scale, Target, type LucideIcon } from 'lucide-react'
import { Header } from '../components/ui'
import { go } from '../lib/router'
import { Accounts } from './vault/Accounts'
import { Ledger } from './vault/Ledger'
import { Balance } from './vault/Balance'
import { Goals } from './vault/Goals'
import { Recurring } from './vault/Recurring'

export type VaultTab = 'accounts' | 'recurring' | 'ledger' | 'balance' | 'goals'

const tabs: { id: VaultTab; label: string; icon: LucideIcon }[] = [
  { id: 'accounts', label: 'Accounts', icon: Landmark },
  { id: 'recurring', label: 'Recurring', icon: Repeat },
  { id: 'ledger', label: 'Ledger', icon: BookOpen },
  { id: 'balance', label: 'Balance', icon: Scale },
  { id: 'goals', label: 'Goals', icon: Target },
]

export function Vault({ tab, params }: { tab: VaultTab; params: URLSearchParams }) {
  return (
    <div className="flex h-full flex-col">
      <Header title="VAULT" back="/" />

      <main key={tab} className="animate-rise no-scrollbar flex-1 overflow-y-auto px-4 pb-6">
        {tab === 'accounts' && <Accounts />}
        {tab === 'ledger' && <Ledger initialAccount={params.get('account') ?? ''} />}
        {tab === 'recurring' && <Recurring newForDebt={params.get('debt') ?? undefined} />}
        {tab === 'balance' && <Balance />}
        {tab === 'goals' && <Goals />}
      </main>

      {/* untere Navigation. replace=true: Tab-Wechsel landen nicht im Zurück-Verlauf */}
      <nav className="safe-bottom grid grid-cols-5 border-t border-line bg-ink pt-1.5">
        {tabs.map((t) => {
          const active = t.id === tab
          return (
            <button
              key={t.id}
              onClick={() => go('/vault/' + t.id, true)}
              className={`press flex flex-col items-center gap-1 py-1.5 ${active ? 'text-gold' : 'text-faint'}`}
            >
              <t.icon size={22} strokeWidth={active ? 1.8 : 1.4} />
              <span className="text-[10px] tracking-wider">{t.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
