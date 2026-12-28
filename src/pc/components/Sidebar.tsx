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
      {/* Smooth ambient dark scrim that fades across the hero when hovering the rail */}
      <div
        aria-hidden="true"
        className={`fixed inset-y-0 left-0 z-30 pointer-events-none transition-opacity duration-300 ease-out ${
          expanded ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          width: '320px',
          background:
            'linear-gradient(90deg, rgba(7,8,11,0.96) 0%, rgba(7,8,11,0.88) 48%, rgba(7,8,11,0.45) 76%, rgba(7,8,11,0) 100%)',
        }}
      />

      {/* Constant subtle edge vignette so icons always read cleanly over bright hero art */}
      <div
        aria-hidden="true"
        className="fixed inset-y-0 left-0 z-30 pointer-events-none w-[96px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,8,11,0.82) 0%, rgba(7,8,11,0.42) 55%, rgba(7,8,11,0) 100%)',
        }}
      />

      <aside
        aria-label="PC navigation"
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setExpanded(false)
          }
        }}
        className={`fixed inset-y-0 left-0 z-40 flex flex-col justify-between py-6 transition-[width] duration-250 ease-out ${
          expanded ? 'w-[228px]' : 'w-[72px]'
        }`}
      >
        {/* Top brand mark */}
        <button
          type="button"
          onClick={() => onSelect('home')}
          className="h-11 px-5 flex items-center gap-3.5 text-left group focus:outline-none"
          title="Playora Home"
        >
          <span className="w-8 h-8 rounded-lg bg-white text-[#07080b] flex items-center justify-center shrink-0 shadow-[0_6px_20px_rgba(255,255,255,0.22)] transition-transform duration-200 group-hover:scale-105">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
          <span
            className={`text-[17px] font-bold tracking-tight text-white whitespace-nowrap transition-all duration-200 ${
              expanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
            }`}
          >
            Playora
          </span>
        </button>

        {/* Centered Hotstar-style vertical icon navigation */}
        <nav className="flex flex-col gap-2.5 my-auto px-3">
          {/* Search trigger first (like Hotstar PC rail) */}
          <button
            type="button"
            onClick={() => {
              setExpanded(false)
              onOpenSearch()
            }}
            title={expanded ? undefined : 'Search (Ctrl+K)'}
            className="group relative h-11 rounded-xl flex items-center gap-4 px-3.5 text-zinc-400 hover:text-white transition-colors focus:outline-none"
          >
            <Search className="w-[21px] h-[21px] shrink-0 transition-transform duration-200 group-hover:scale-110" />
            <span
              className={`flex items-center justify-between flex-1 min-w-0 whitespace-nowrap transition-all duration-200 ${
                expanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
              }`}
            >
              <span className="text-[15px] font-medium">Search</span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">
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
                title={expanded ? undefined : label}
                className={`group relative h-11 rounded-xl flex items-center gap-4 px-3.5 transition-colors focus:outline-none ${
                  isActive
                    ? 'text-white'
                    : 'text-zinc-400/90 hover:text-white'
                }`}
              >
                {/* Crisp left active glow bar */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.75)]"
                  />
                )}
                <span className="relative flex items-center justify-center shrink-0">
                  <Icon
                    className={`w-[21px] h-[21px] transition-transform duration-200 group-hover:scale-110 ${
                      isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'
                    }`}
                  />
                  {id === 'downloads' && activeDownloads > 0 && !expanded && (
                    <span className="absolute -top-1 -right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-white text-[#07080b] text-[9px] font-bold flex items-center justify-center">
                      {activeDownloads}
                    </span>
                  )}
                </span>
                <span
                  className={`flex items-center justify-between flex-1 min-w-0 whitespace-nowrap transition-all duration-200 ${
                    expanded ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
                  }`}
                >
                  <span className={`text-[15px] ${isActive ? 'font-semibold text-white' : 'font-medium'}`}>
                    {label}
                  </span>
                  {id === 'downloads' && activeDownloads > 0 && (
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-white/15 text-white">
                      {activeDownloads}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </nav>

        {/* Bottom subtle engine badge */}
        <div
          className={`px-6 text-[11px] text-zinc-500 whitespace-nowrap transition-opacity duration-200 ${
            expanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          Playora PC · mpv
        </div>
      </aside>
    </>
  )
}
