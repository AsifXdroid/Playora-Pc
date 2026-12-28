import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CatalogItem } from '../../api/moviebox'
import { PosterArt } from '../../components/PosterArt'
import { providerLabel } from '../types'

interface CommandSearchModalProps {
  open: boolean
  query: string
  onQueryChange: (q: string) => void
  results: CatalogItem[]
  searching: boolean
  error: string | null
  onClose: () => void
  onSelect: (item: CatalogItem) => void
}

export function CommandSearchModal({
  open,
  query,
  onQueryChange,
  results,
  searching,
  error,
  onClose,
  onSelect,
}: CommandSearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [cursor, setCursor] = useState(0)
  const [rendered, setRendered] = useState(open)
  const [phase, setPhase] = useState<'open' | 'closing'>('open')

  useEffect(() => {
    if (open) {
      setRendered(true)
      const raf = window.requestAnimationFrame(() => setPhase('open'))
      return () => window.cancelAnimationFrame(raf)
    }
    if (!rendered) return
    setPhase('closing')
    const closeMs =
      parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--modal-close-dur'),
      ) || 150
    const t = window.setTimeout(() => setRendered(false), closeMs)
    return () => window.clearTimeout(t)
  }, [open, rendered])

  useEffect(() => {
    if (!open) return
    setCursor(0)
    const t = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    setCursor(0)
  }, [results.length])

  useEffect(() => {
    if (!open) return
    itemRefs.current[cursor]?.scrollIntoView({ block: 'nearest' })
  }, [cursor, open])

  if (!rendered) return null

  const stateClass = phase === 'open' ? 'is-open' : 'is-closing'

  return (
    <div
      className={`t-modal-backdrop ${stateClass} fixed inset-0 z-50 bg-black/78 flex items-start justify-center pt-[12vh] px-4`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search titles"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          else if (e.key === 'ArrowDown') {
            e.preventDefault()
            setCursor((c) => Math.min(Math.max(0, results.length - 1), c + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setCursor((c) => Math.max(0, c - 1))
          } else if (e.key === 'Enter' && results[cursor]) {
            e.preventDefault()
            onSelect(results[cursor])
            onClose()
          }
        }}
        className={`t-modal ${stateClass} w-full max-w-2xl rounded-2xl bg-[var(--pc-surface)] border border-[var(--pc-border-strong)] shadow-[0_28px_80px_rgba(0,0,0,0.82)] overflow-hidden flex flex-col max-h-[70vh]`}
      >
        <div className="px-4 h-14 border-b border-[var(--pc-border)] flex items-center gap-3 shrink-0">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search movies, series, anime across all sources…"
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {searching && <span className="text-xs text-zinc-400">Searching…</span>}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="t-press t-press--icon w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-2 space-y-1">
          {error && (
            <p className="px-3 py-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl mx-1">
              {error}
            </p>
          )}
          {!query.trim() ? (
            <p className="py-12 text-center text-xs text-zinc-500">
              Start typing to search across all enabled sources
            </p>
          ) : results.length === 0 && !searching ? (
            <p className="py-12 text-center text-xs text-zinc-500">
              No matches found for “{query}”
            </p>
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.id.provider}:${item.id.value}`}
                ref={(el) => {
                  itemRefs.current[idx] = el
                }}
                type="button"
                onMouseEnter={() => setCursor(idx)}
                onClick={() => {
                  onSelect(item)
                  onClose()
                }}
                className={`w-full p-2 rounded-xl flex items-center gap-3 text-left transition-colors duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  idx === cursor ? 'bg-white/[0.11]' : 'hover:bg-white/[0.05]'
                }`}
              >
                <div className="w-9 aspect-2/3 rounded-lg overflow-hidden shrink-0 border border-[var(--pc-border)]">
                  <PosterArt
                    title={item.title}
                    posterUrl={item.poster_url}
                    showOverlayText={false}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white truncate">{item.title}</p>
                  <p className="text-xs text-zinc-400 capitalize truncate">
                    {item.media_type}
                    {item.year ? ` · ${item.year}` : ''} · {providerLabel(item.id.provider)}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="px-4 h-9 border-t border-[var(--pc-border)] bg-[var(--pc-surface-raised)] flex items-center justify-between text-[11px] text-zinc-500 shrink-0">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          {results.length > 0 && <span className="tabular-nums">{results.length} results</span>}
        </div>
      </div>
    </div>
  )
}
