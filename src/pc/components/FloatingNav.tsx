// Playora PC floating navigation — no sidebar, content owns the full screen.
//   - Centre bottom pill: Home · Library · Settings (icons only, white capsule
//     on the selected one) + a separate search circle on its right
//   - Fake glass only (translucent fill + thin border + highlight, no live blur)
//   - Fades away while scrolling; mouse to the bottom edge, scrolling up, or
//     keyboard focus brings it back. Reduced-motion: no slide, instant fade.

import { Home, Library, Search, Settings } from 'lucide-react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { PcTab } from '../types'

interface FloatingNavProps {
  active: PcTab
  hasDetailOpen: boolean
  activeDownloads: number
  scrollRef: RefObject<HTMLDivElement | null>
  onSelect: (tab: PcTab) => void
  onOpenSearch: () => void
}

const NAV_ITEMS: { id: PcTab; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'library', label: 'Library', Icon: Library },
  { id: 'settings', label: 'Settings', Icon: Settings },
]

export function FloatingNav({
  active,
  hasDetailOpen,
  activeDownloads,
  scrollRef,
  onSelect,
  onOpenSearch,
}: FloatingNavProps) {
  const [visible, setVisible] = useState(true)
  const [focused, setFocused] = useState(false)
  const lastScrollTop = useRef(0)

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const onScroll = () => {
      const top = scroller.scrollTop
      const delta = top - lastScrollTop.current
      if (top < 80 || delta < -6) setVisible(true)
      else if (delta > 6 && top > 160) setVisible(false)
      lastScrollTop.current = top
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [scrollRef])

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (e.clientY > window.innerHeight - 96) setVisible(true)
    }
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    return () => window.removeEventListener('mousemove', onMouseMove)
  }, [])

  const shown = visible || focused

  return (
    <div
      className={`fixed inset-x-0 bottom-5 z-40 flex items-end justify-center gap-2.5 pointer-events-none transition-[opacity,transform] duration-300 motion-reduce:transition-none ${
        shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      }`}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <nav
        aria-label="Primary"
        aria-hidden={!shown}
        className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/12 bg-[#141110]/88 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_44px_rgba(0,0,0,0.55)]"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = !hasDetailOpen && active === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-label={label}
              title={label}
              aria-current={isActive ? 'page' : undefined}
              className={`t-press relative flex h-11 w-14 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                isActive
                  ? 'bg-white text-[#0a0908]'
                  : 'text-zinc-400 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.2]' : 'stroke-[1.75]'}`} />
              {id === 'library' && activeDownloads > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--pc-accent)] px-1 text-[9px] font-bold tabular-nums text-white">
                  {activeDownloads}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search (Ctrl+K)"
        title="Search (Ctrl+K)"
        className="t-press pointer-events-auto flex h-[52px] w-[52px] items-center justify-center rounded-full border border-white/12 bg-[#141110]/88 text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_44px_rgba(0,0,0,0.55)] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <Search className="h-5 w-5" />
      </button>
    </div>
  )
}
