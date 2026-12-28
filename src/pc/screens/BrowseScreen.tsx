import { RotateCw } from 'lucide-react'
import type { CatalogItem } from '../../api/moviebox'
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
    <div className="min-h-full bg-[#07080b] pl-[88px] pr-8 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-white">Browse</h1>
          <span className="text-xs text-zinc-500">{items.length} titles</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-[#11131a] border border-white/[0.08] p-1 rounded-full flex items-center gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onFilterChange(f.id)}
                className={`h-8 px-4 rounded-full text-xs font-medium transition-colors ${
                  filter === f.id
                    ? 'bg-white text-[#07080b]'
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
            className="w-9 h-9 rounded-full bg-[#11131a] border border-white/[0.08] flex items-center justify-center text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && items.length === 0 && (
        <div className="p-4 rounded-2xl bg-[#11131a] border border-white/[0.08] text-sm text-zinc-400">
          {notice}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-2/3 rounded-2xl bg-[#11131a] border border-white/[0.05]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="py-24 text-center text-sm text-zinc-500">
          No titles match this filter yet.
        </div>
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
            className="h-10 px-7 rounded-full bg-[#12141c] hover:bg-[#1a1d28] border border-white/10 text-xs font-medium text-zinc-200 disabled:opacity-50"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}
