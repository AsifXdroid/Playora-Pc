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
  const [cursor, setCursor] = useState(0)

  useEffect(() => {
    if (!open) return
    setCursor(0)
    const t = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    setCursor(0)
  }, [results.length])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          else if (e.key === 'ArrowDown') {
            e.preventDefault()
            setCursor((c) => Math.min(results.length - 1, c + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setCursor((c) => Math.max(0, c - 1))
          } else if (e.key === 'Enter' && results[cursor]) {
            e.preventDefault()
            onSelect(results[cursor])
            onClose()
          }
        }}
        className="w-full max-w-2xl rounded-2xl bg-[#101219] border border-white/14 shadow-[0_32px_90px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col max-h-[70vh]"
      >
        <div className="px-4 h-14 border-b border-white/[0.08] flex items-center gap-3 shrink-0">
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
            className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-2 space-y-1">
          {error && (
            <p className="px-3 py-2 text-xs text-rose-300">{error}</p>
          )}
          {!query.trim() ? (
            <p className="py-10 text-center text-xs text-zinc-500">
              Type a title · Use ↑ ↓ and Enter to open · Esc to close
            </p>
          ) : results.length === 0 && !searching ? (
            <p className="py-10 text-center text-xs text-zinc-500">
              No matches found for “{query}”
            </p>
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.id.provider}:${item.id.value}`}
                type="button"
                onMouseEnter={() => setCursor(idx)}
                onClick={() => {
                  onSelect(item)
                  onClose()
                }}
                className={`w-full p-2 rounded-xl flex items-center gap-3 text-left transition-colors ${
                  idx === cursor ? 'bg-white/12' : 'hover:bg-white/[0.06]'
                }`}
              >
                <div className="w-9 aspect-2/3 rounded-lg overflow-hidden shrink-0 border border-white/10">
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
      </div>
    </div>
  )
}
