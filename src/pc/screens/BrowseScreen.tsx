import { RotateCw } from 'lucide-react'
import type { CatalogItem } from '../../api/moviebox'
import { HairlineEmpty } from '../components/HairlineEmpty'
import { PcPosterCard } from '../components/PcPosterCard'
import type { BrowseFilter } from '../types'

interface BrowseScreenProps {
  items: CatalogItem[]
  filter: BrowseFilter
  onFilterChange: (next: BrowseFilter) => void
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  notice: string | null
  onRefresh: () => void
  onLoadMore: () => void
  onOpenItem: (item: CatalogItem) => void
  onPrefetchItem: (item: CatalogItem) => void
  onCancelPrefetch: () => void
}

const FILTERS: { id: BrowseFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
  { id: 'anime', label: 'Anime' },
]

export function BrowseScreen({
  items,
  filter,
  onFilterChange,
  loading,
  loadingMore,
  hasMore,
  notice,
  onRefresh,
  onLoadMore,
  onOpenItem,
  onPrefetchItem,
  onCancelPrefetch,
}: BrowseScreenProps) {
  return (
    <div className="pc-page-enter min-h-full bg-[var(--pc-canvas)] px-6 lg:px-10 py-7 space-y-6">
      <div className="min-h-[42px] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="pc-page-title">Browse</h1>
          <span className="text-xs text-zinc-500 tabular-nums">{items.length} titles</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-[var(--pc-surface)] border border-[var(--pc-border)] p-1 rounded-full flex items-center gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onFilterChange(f.id)}
                className={`h-8 px-4 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  filter === f.id
                    ? 'bg-white text-[#0a0908]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Refresh"
            aria-label="Refresh catalog"
            className="w-9 h-9 rounded-full bg-[var(--pc-surface)] hover:bg-[var(--pc-surface-hover)] border border-[var(--pc-border)] flex items-center justify-center text-zinc-300 hover:text-white disabled:opacity-40 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && items.length === 0 && (
        <div className="p-4 rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] text-sm text-zinc-400">
          {notice}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="relative aspect-2/3 overflow-hidden rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)]"><div className="poster-shimmer absolute inset-0" /></div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <HairlineEmpty
          title="Nothing under this filter yet"
          body="The catalog may still be loading from your sources. Refresh once, or try All."
          actionLabel="Refresh catalog"
          onAction={onRefresh}
        />
      ) : (
        <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {items.map((item) => (
            <PcPosterCard
              key={`${item.id.provider}:${item.id.value}`}
              item={item}
              onOpen={onOpenItem}
              onPrefetch={onPrefetchItem}
              onCancelPrefetch={onCancelPrefetch}
            />
          ))}
        </div>
      )}

      {hasMore && items.length > 0 && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="h-10 px-7 rounded-full bg-[var(--pc-surface-raised)] hover:bg-[var(--pc-surface-hover)] border border-[var(--pc-border-strong)] text-xs font-medium text-zinc-200 disabled:opacity-50 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}
