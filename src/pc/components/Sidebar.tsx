// Hotstar / JioHotstar PC-style Navigation Rail:
//   - Slim 72px icon rail flush against the left edge (content bleeds behind it!)
//   - Hover / focus smoothly expands an overlay gradient drawer with zero layout shift
//   - Clean vertical icon stack: Search (Ctrl+K), Home, Browse, Library, Downloads, Settings

import {
  Compass,
  Download,
  Home,
  Library,
  Play,
  Search,
  Settings,
} from 'lucide-react'
import { useState } from 'react'
import type { PcTab } from '../types'

interface SidebarProps {
  active: PcTab
  hasDetailOpen: boolean
  activeDownloads: number
  onSelect: (tab: PcTab) => void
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
  hasDetailOpen,
  activeDownloads,
  onSelect,
  onOpenSearch,
}: SidebarProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      {/* Ambient dark scrim fading smoothly when hovering the rail */}
      <div
        aria-hidden="true"
        className={`fixed inset-y-0 left-0 z-30 pointer-events-none transition-opacity duration-200 ease-out ${
          expanded ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          width: '280px',
          background:
            'linear-gradient(90deg, rgba(7,8,11,0.92) 0%, rgba(7,8,11,0.68) 55%, rgba(7,8,11,0) 100%)',
        }}
      />

      {/* Subtle constant edge vignette so icons read cleanly over bright hero art */}
      <div
        aria-hidden="true"
        className="fixed inset-y-0 left-0 z-30 pointer-events-none w-[84px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,8,11,0.82) 0%, rgba(7,8,11,0.34) 60%, rgba(7,8,11,0) 100%)',
        }}
      />

      <aside
        aria-label="PC navigation"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setExpanded(false)
            ;(document.activeElement as HTMLElement | null)?.blur?.()
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setExpanded(false)
          }
        }}
        className={`fixed inset-y-0 left-0 z-40 flex flex-col justify-between py-6 transition-[width,background-color,border-color] duration-200 ${
          expanded
            ? 'w-[224px] bg-[var(--pc-rail)] border-r border-[var(--pc-border)] shadow-[20px_0_50px_rgba(0,0,0,0.55)]'
            : 'w-[72px] bg-transparent border-r border-transparent'
        }`}
        style={{ transitionTimingFunction: 'var(--pc-ease)' }}
      >
        {/* Top brand mark */}
        <button
          type="button"
          onClick={() => onSelect('home')}
          className="h-11 mx-3 px-2.5 flex items-center gap-3.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-xl"
          aria-label="Playora Home"
        >
          <span className="w-8 h-8 rounded-lg bg-white text-[#07080b] flex items-center justify-center shrink-0 shadow-[0_4px_16px_rgba(255,255,255,0.18)] transition-transform duration-150 group-hover:scale-105">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
          <span
            className={`text-[16px] font-bold tracking-tight text-white whitespace-nowrap transition-[opacity,transform] duration-150 ${
              expanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-1.5 pointer-events-none'
            }`}
          >
            Playora
          </span>
        </button>

        {/* Centered vertical icon navigation */}
        <nav className="flex flex-col gap-1.5 my-auto px-3">
          {/* Search trigger first */}
          <button
            type="button"
            onClick={() => {
              setExpanded(false)
              onOpenSearch()
            }}
            aria-label="Search (Ctrl+K)"
            className="group relative h-11 rounded-xl flex items-center gap-3.5 px-3 text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <Search className="w-[20px] h-[20px] shrink-0 transition-transform duration-150 group-hover:scale-105" />
            <span
              className={`flex items-center justify-between flex-1 min-w-0 whitespace-nowrap transition-[opacity,transform] duration-150 ${
                expanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-1.5 pointer-events-none'
              }`}
            >
              <span className="text-[14px] font-medium">Search</span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/[0.08] text-zinc-300">
                Ctrl K
              </kbd>
            </span>
          </button>

          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = !hasDetailOpen && active === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setExpanded(false)
                  onSelect(id)
                }}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative h-11 rounded-xl flex items-center gap-3.5 px-3 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  isActive
                    ? 'text-white bg-white/[0.08]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {/* Crisp left active indicator bar */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-white"
                  />
                )}
                <span className="relative flex items-center justify-center shrink-0">
                  <Icon
                    className={`w-[20px] h-[20px] transition-transform duration-150 group-hover:scale-105 ${
                      isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'
                    }`}
                  />
                  {id === 'downloads' && activeDownloads > 0 && !expanded && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-white text-[#07080b] text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {activeDownloads}
                    </span>
                  )}
                </span>
                <span
                  className={`flex items-center justify-between flex-1 min-w-0 whitespace-nowrap transition-[opacity,transform] duration-150 ${
                    expanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-1.5 pointer-events-none'
                  }`}
                >
                  <span className={`text-[14px] ${isActive ? 'font-semibold text-white' : 'font-medium'}`}>
                    {label}
                  </span>
                  {id === 'downloads' && activeDownloads > 0 && (
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-white/14 text-white tabular-nums">
                      {activeDownloads}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </nav>

        {/* Bottom subtle engine label */}
        <div
          className={`px-6 text-[11px] text-zinc-400/80 whitespace-nowrap transition-opacity duration-150 ${
            expanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          Playora PC · v1.2.0
        </div>
      </aside>
    </>
  )
}
