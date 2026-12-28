// Playora PC Spatial Navigation Rail:
//   - Reserved flex-flow sidebar (`w-[72px]` collapsed / `w-[228px]` expanded)
//   - ZERO overlap with hero, back button, page headings, or poster grids
//   - Explicit toggle button (PanelLeftOpen/Close) + Ctrl+B / Cmd+B shortcut
//   - Instant custom tooltips while collapsed + full keyboard focus rings

import {
  Compass,
  Download,
  Home,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Search,
  Settings,
} from 'lucide-react'
import type { PcTab } from '../types'

interface SidebarProps {
  active: PcTab
  expanded: boolean
  hasDetailOpen: boolean
  activeDownloads: number
  onSelect: (tab: PcTab) => void
  onOpenSearch: () => void
  onToggleExpanded: () => void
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
  expanded,
  hasDetailOpen,
  activeDownloads,
  onSelect,
  onOpenSearch,
  onToggleExpanded,
}: SidebarProps) {
  return (
    <aside
      aria-label="PC navigation"
      data-expanded={expanded ? 'true' : 'false'}
      className={`relative z-30 shrink-0 h-full flex flex-col justify-between py-5 bg-[var(--pc-rail)] border-r border-[var(--pc-border)] transition-[width] duration-200 ${
        expanded ? 'w-[228px]' : 'w-[72px]'
      }`}
      style={{ transitionTimingFunction: 'var(--pc-ease)' }}
    >
      {/* Top brand mark */}
      <button
        type="button"
        onClick={() => onSelect('home')}
        aria-label="Playora Home"
        className="group relative h-11 mx-3 px-2.5 rounded-xl flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <span className="w-8 h-8 rounded-lg bg-white text-[#07080b] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
          <Play className="w-4 h-4 fill-current ml-0.5" />
        </span>
        {expanded && (
          <span className="text-[16px] font-bold tracking-tight text-white whitespace-nowrap truncate">
            Playora
          </span>
        )}
        {!expanded && (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-[62px] top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[var(--pc-surface-raised)] border border-[var(--pc-border-strong)] text-xs font-medium text-white whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-[opacity,transform] duration-150 shadow-xl"
          >
            Playora Home
          </span>
        )}
      </button>

      {/* Primary vertical navigation */}
      <nav aria-label="Primary" className="flex flex-col gap-1.5 my-auto px-3">
        {/* Global Search trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search (Ctrl+K)"
          className="group relative h-11 rounded-xl flex items-center gap-3.5 px-3 text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <Search className="w-[20px] h-[20px] shrink-0 transition-transform duration-150 group-hover:scale-105" />
          {expanded ? (
            <span className="flex items-center justify-between flex-1 min-w-0 whitespace-nowrap">
              <span className="text-[14px] font-medium">Search</span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.08] border border-[var(--pc-border)] text-zinc-300">
                Ctrl K
              </kbd>
            </span>
          ) : (
            <span
              role="tooltip"
              className="pointer-events-none absolute left-[62px] top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[var(--pc-surface-raised)] border border-[var(--pc-border-strong)] text-xs font-medium text-white whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-[opacity,transform] duration-150 shadow-xl flex items-center gap-2"
            >
              <span>Search</span>
              <kbd className="text-[10px] font-mono px-1 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                Ctrl K
              </kbd>
            </span>
          )}
        </button>

        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = !hasDetailOpen && active === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative h-11 rounded-xl flex items-center gap-3.5 px-3 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                isActive
                  ? 'text-white bg-white/[0.09]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-white"
                />
              )}
              <span className="relative flex items-center justify-center shrink-0">
                <Icon
                  className={`w-[20px] h-[20px] transition-transform duration-150 group-hover:scale-105 ${
                    isActive ? 'stroke-[2.2]' : 'stroke-[1.75]'
                  }`}
                />
                {id === 'downloads' && activeDownloads > 0 && !expanded && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-white text-[#07080b] text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {activeDownloads}
                  </span>
                )}
              </span>
              {expanded ? (
                <span className="flex items-center justify-between flex-1 min-w-0 whitespace-nowrap">
                  <span className={`text-[14px] ${isActive ? 'font-semibold text-white' : 'font-medium'}`}>
                    {label}
                  </span>
                  {id === 'downloads' && activeDownloads > 0 && (
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-white/14 text-white tabular-nums">
                      {activeDownloads}
                    </span>
                  )}
                </span>
              ) : (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-[62px] top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[var(--pc-surface-raised)] border border-[var(--pc-border-strong)] text-xs font-medium text-white whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-[opacity,transform] duration-150 shadow-xl"
                >
                  {label}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Footer: expand/collapse rail toggle */}
      <div className="px-3 pt-2 border-t border-[var(--pc-border)]">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse sidebar (Ctrl+B)' : 'Expand sidebar (Ctrl+B)'}
          className="group relative w-full h-10 rounded-xl flex items-center gap-3 px-3 text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          {expanded ? (
            <PanelLeftClose className="w-[18px] h-[18px] shrink-0" />
          ) : (
            <PanelLeftOpen className="w-[18px] h-[18px] shrink-0" />
          )}
          {expanded ? (
            <span className="flex items-center justify-between flex-1 min-w-0 whitespace-nowrap text-xs text-zinc-300">
              <span>Collapse</span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] border border-[var(--pc-border)] text-zinc-400">
                Ctrl B
              </kbd>
            </span>
          ) : (
            <span
              role="tooltip"
              className="pointer-events-none absolute left-[62px] top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[var(--pc-surface-raised)] border border-[var(--pc-border-strong)] text-xs font-medium text-white whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-[opacity,transform] duration-150 shadow-xl flex items-center gap-2"
            >
              <span>Expand sidebar</span>
              <kbd className="text-[10px] font-mono px-1 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                Ctrl B
              </kbd>
            </span>
          )}
        </button>
      </div>
    </aside>
  )
}
