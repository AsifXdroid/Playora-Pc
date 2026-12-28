import { Play } from 'lucide-react'
import { memo } from 'react'
import type { CatalogItem } from '../../api/moviebox'
import { PosterArt } from '../../components/PosterArt'

interface PcPosterCardProps {
  item: CatalogItem
  onOpen: (item: CatalogItem) => void
  onPrefetch?: (item: CatalogItem) => void
  onCancelPrefetch?: () => void
}

export const PcPosterCard = memo(function PcPosterCard({
  item,
  onOpen,
  onPrefetch,
  onCancelPrefetch,
}: PcPosterCardProps) {
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      onMouseEnter={() => onPrefetch?.(item)}
      onMouseLeave={() => onCancelPrefetch?.()}
      className="t-press group relative aspect-2/3 w-full rounded-2xl overflow-hidden text-left bg-[var(--pc-surface)] border border-[var(--pc-border)] hover:border-white/25 transition-[transform,border-color] hover:-translate-y-1 shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      style={{
        transitionDuration: 'var(--duration-fast)',
        transitionTimingFunction: 'var(--ease-smooth-out)',
      }}
    >
      <PosterArt
        title={item.title}
        posterUrl={item.poster_url}
        showOverlayText={false}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#07080b] via-[#07080b]/30 to-transparent opacity-90" />
      {/* Subtle hover play glyph */}
      <div
        className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/25"
        style={{
          transitionDuration: 'var(--duration-quick)',
          transitionTimingFunction: 'var(--ease-smooth-out)',
        }}
      >
        <span
          className="w-11 h-11 rounded-full bg-white text-[#07080b] flex items-center justify-center shadow-xl scale-95 group-hover:scale-100 transition-transform"
          style={{
            transitionDuration: 'var(--duration-fast)',
            transitionTimingFunction: 'var(--ease-smooth-out)',
          }}
        >
          <Play className="w-4 h-4 fill-current ml-0.5" />
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-3">
        <p className="text-[13px] font-semibold text-white leading-tight line-clamp-2">
          {item.title}
        </p>
        <p className="text-[11px] text-zinc-400 mt-0.5 capitalize truncate">
          {item.media_type}
          {item.year ? ` · ${item.year}` : ''}
        </p>
      </div>
    </button>
  )
})
