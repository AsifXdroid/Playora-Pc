import { Check, Play, Plus } from 'lucide-react'
import type { CatalogItem, UiHistoryItem } from '../../api/moviebox'
import { PosterArt } from '../../components/PosterArt'
import { PcPosterCard } from '../components/PcPosterCard'

interface HomeScreenProps {
  featured: CatalogItem[]
  loading: boolean
  history: UiHistoryItem[]
  isHeroSaved: boolean
  onToggleHeroSave: (item: CatalogItem) => void
  onOpenItem: (item: CatalogItem) => void
  onPrefetchItem: (item: CatalogItem) => void
  onCancelPrefetch: () => void
  onResumeHistory: (h: UiHistoryItem) => void
}

export function HomeScreen({
  featured,
  loading,
  history,
  isHeroSaved,
  onToggleHeroSave,
  onOpenItem,
  onPrefetchItem,
  onCancelPrefetch,
  onResumeHistory,
}: HomeScreenProps) {
  const hero = featured[0] ?? null
  const trending = featured.slice(1, 13)
  const discover = featured.slice(13, 37)

  return (
    <div className="min-h-full bg-[#07080b] pb-12">
      {/* Wide Cinematic Hero Banner */}
      <section className="relative w-full h-[52vh] min-h-[340px] max-h-[520px] overflow-hidden bg-[#0c0e14]">
        {hero?.poster_url && (
          <img
            src={hero.poster_url}
            alt={hero.title}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#07080b] via-[#07080b]/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07080b] via-[#07080b]/25 to-transparent" />

        <div className="absolute left-8 right-8 bottom-10 max-w-xl space-y-3">
          {hero ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-300">
                Featured · {hero.media_type}
                {hero.year ? ` · ${hero.year}` : ''}
              </p>
              <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-white uppercase leading-[1.03] line-clamp-2">
                {hero.title}
              </h1>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenItem(hero)}
                  className="h-11 px-7 rounded-full bg-white text-[#07080b] text-sm font-semibold flex items-center gap-2 hover:bg-zinc-200 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Watch Now
                </button>
                <button
                  type="button"
                  onClick={() => onToggleHeroSave(hero)}
                  className="h-11 px-5 rounded-full bg-white/10 hover:bg-white/18 border border-white/20 text-white text-sm font-medium flex items-center gap-2 transition-colors"
                >
                  {isHeroSaved ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Save
                    </>
                  )}
                </button>
              </div>
            </>
          ) : loading ? (
            <div className="space-y-3">
              <div className="h-10 w-80 rounded-lg bg-white/10" />
              <div className="h-11 w-36 rounded-full bg-white/10" />
            </div>
          ) : (
            <div className="space-y-1">
              <h1 className="text-3xl font-bold text-white">Playora PC</h1>
              <p className="text-sm text-zinc-400">
                Press Ctrl+K to search or open Browse to load titles.
              </p>
            </div>
          )}
        </div>
      </section>

      <div className="px-8 space-y-8 -mt-2 relative z-10">
        {/* Continue Watching 16:9 Rail */}
        {history.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-white tracking-tight">
              Continue Watching
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {history.slice(0, 4).map((h) => (
                <button
                  key={`${h.provider}:${h.subject_id}:${h.season}:${h.episode}`}
                  type="button"
                  onClick={() => onResumeHistory(h)}
                  className="group relative aspect-video rounded-2xl overflow-hidden bg-[#12141b] border border-white/[0.08] hover:border-white/25 text-left transition-all"
                >
                  <PosterArt title={h.title} posterUrl={h.cover_url} showOverlayText={false} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                  <div className="absolute inset-x-3.5 bottom-4">
                    <p className="text-sm font-medium text-white truncate">{h.title}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      {h.season > 0 && h.episode > 0 ? `S${h.season} E${h.episode} · ` : ''}
                      {h.formatted_progress}
                    </p>
                  </div>
                  <div className="absolute inset-x-3.5 bottom-2 h-1 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-white rounded-full"
                      style={{ width: `${Math.min(100, Math.max(4, h.percent))}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Trending Grid */}
        {trending.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-white tracking-tight">Trending Now</h2>
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {trending.map((item) => (
                <PcPosterCard
                  key={`${item.id.provider}:${item.id.value}`}
                  item={item}
                  onOpen={onOpenItem}
                  onPrefetch={onPrefetchItem}
                  onCancelPrefetch={onCancelPrefetch}
                />
              ))}
            </div>
          </section>
        )}

        {/* Discover Grid */}
        {discover.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-white tracking-tight">More to Watch</h2>
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {discover.map((item) => (
                <PcPosterCard
                  key={`${item.id.provider}:${item.id.value}`}
                  item={item}
                  onOpen={onOpenItem}
                  onPrefetch={onPrefetchItem}
                  onCancelPrefetch={onCancelPrefetch}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
