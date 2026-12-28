import {
  Compass,
  Download,
  Home,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
} from 'lucide-react'
import type { PcTab } from '../types'

interface SidebarProps {
  active: PcTab
  collapsed: boolean
  activeDownloads: number
  onSelect: (tab: PcTab) => void
  onToggleCollapse: () => void
  onOpenSearch: () => void
}

const NAV_ITEMS: { id: PcTab; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'browse', label: 'Browse', Icon: Compass },
  { id: 'library', label: 'Library', Icon: Library },
  { id: 'downloads', label: 'Downloads', Icon: Download },
  { id: 'settings', label: 'Settings', Icon: Settings },
]

export function Sidebar({
  active,
  collapsed,
  activeDownloads,
  onSelect,
  onToggleCollapse,
  onOpenSearch,
}: SidebarProps) {
  return (
    <aside
      className={`shrink-0 h-full bg-[#0a0c11] border-r border-white/[0.07] flex flex-col transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[68px]' : 'w-[224px]'
      }`}
    >
      {/* Brand + collapse toggle */}
      <div className="h-14 px-3.5 flex items-center justify-between gap-2 shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-white shrink-0" />
            <span className="text-[16px] font-bold tracking-tight text-white truncate">
              Playora
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0 ${
            collapsed ? 'mx-auto' : ''
          }`}
        >
          {collapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Ctrl+K Search trigger */}
      <div className="px-2.5 pb-3">
        <button
          type="button"
          onClick={onOpenSearch}
          title="Search (Ctrl+K)"
          className={`w-full h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] flex items-center text-zinc-400 hover:text-white transition-colors ${
            collapsed ? 'justify-center px-0' : 'justify-between px-3'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="text-xs truncate">Search…</span>}
          </span>
          {!collapsed && (
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-400">
              Ctrl K
            </kbd>
          )}
        </button>
      </div>

      {/* Primary navigation */}
      <nav aria-label="PC navigation" className="px-2.5 space-y-1 flex-1">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = active === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              title={collapsed ? label : undefined}
              className={`w-full h-10 rounded-xl flex items-center gap-3 transition-colors ${
                collapsed ? 'justify-center px-0' : 'px-3'
              } ${
                isActive
                  ? 'bg-white text-[#07080b] font-semibold'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {!collapsed && (
                <span className="text-sm flex-1 text-left truncate">{label}</span>
              )}
              {!collapsed && id === 'downloads' && activeDownloads > 0 && (
                <span
                  className={`text-[11px] font-mono px-1.5 py-0.5 rounded-full ${
                    isActive
                      ? 'bg-[#07080b]/15 text-[#07080b]'
                      : 'bg-white/12 text-white'
                  }`}
                >
                  {activeDownloads}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Subtle footer */}
      {!collapsed && (
        <div className="px-4 py-3 border-t border-white/[0.06] text-[11px] text-zinc-500">
          Playora PC · mpv engine
        </div>
      )}
    </aside>
  )
}
