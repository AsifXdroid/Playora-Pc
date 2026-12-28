// PC HomeScreen — Hotstar / Apple TV+ inspired full-bleed widescreen home:
//   - Hero artwork bleeds edge-to-edge underneath the slim Hotstar icon rail
//   - Smart hero carousel skips [CAM]/[TS] entries, strips bracket noise, and uses
//     a layered ambient blur + right-anchored sharp artwork for portrait posters
//   - Deduplicates Continue Watching rows by normalized title (keeping highest progress)

import { Check, ChevronRight, Heart, Play, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { CatalogItem, UiHistoryItem } from '../../api/moviebox'
import { PosterArt } from '../../components/PosterArt'
import { extractPosterTint, getCachedPosterTint } from '../../utils/posterTint'
import { PcPosterCard } from '../components/PcPosterCard'
import { BrowseScreen } from './BrowseScreen'
import type { BrowseFilter } from '../types'
import { cleanDisplayTitle, isCamReleaseTitle, normalizeTitleKey } from '../types'

interface HomeScreenProps {
  featured: CatalogItem[]
  anime: CatalogItem[]
  loading: boolean
  history: UiHistoryItem[]
  savedIds: Set<string>
  onToggleHeroSave: (item: CatalogItem) => void
  onOpenItem: (item: CatalogItem) => void
  onPrefetchItem: (item: CatalogItem) => void
  onCancelPrefetch: () => void
  onResumeHistory: (h: UiHistoryItem) => void
  onOpenSaved: () => void
  browseItems: CatalogItem[]
  browseFilter: BrowseFilter
  onBrowseFilterChange: (next: BrowseFilter) => void
  browseLoadingMore: boolean
  browseHasMore: boolean
  browseNotice: string | null
  onBrowseRefresh: () => void
  onBrowseLoadMore: () => void
}

export function HomeScreen({
  featured,
  anime,
  loading,
  history,
  savedIds,
  onToggleHeroSave,
  onOpenItem,
  onPrefetchItem,
  onCancelPrefetch,
  onResumeHistory,
  onOpenSaved,
  browseItems,
  browseFilter,
  onBrowseFilterChange,
  browseLoadingMore,
  browseHasMore,
  browseNotice,
  onBrowseRefresh,
  onBrowseLoadMore,
}: HomeScreenProps) {
  // Prefer crisp non-CAM items with posters for the hero carousel
  const heroSlides = useMemo(() => {
    const withPoster = featured.filter((i) => Boolean(i.poster_url))
    const clean = withPoster.filter((i) => !isCamReleaseTitle(i.title))
    const pool = clean.length >= 3 ? clean : withPoster
    return pool.slice(0, 5)
  }, [featured])

  const [heroIndex, setHeroIndex] = useState(0)
  const [heroHovered, setHeroHovered] = useState(false)

  useEffect(() => {
    if (heroSlides.length <= 1 || heroHovered) return
    const timer = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % heroSlides.length)
    }, 8500)
    return () => window.clearInterval(timer)
  }, [heroSlides.length, heroHovered])

  const safeHeroIndex = heroSlides.length > 0 ? heroIndex % heroSlides.length : 0
  const hero = heroSlides[safeHeroIndex] ?? featured[0] ?? null
  const heroClean = useMemo(
    () => (hero ? cleanDisplayTitle(hero.title) : null),
    [hero],
  )
  const isHeroSaved = Boolean(hero && savedIds.has(hero.id.value))

  const [heroTint, setHeroTint] = useState(() =>
    getCachedPosterTint(hero?.poster_url ?? null, hero?.title ?? ''),
  )
  useEffect(() => {
    if (!hero) return
    let alive = true
    setHeroTint(getCachedPosterTint(hero.poster_url, hero.title))
    void extractPosterTint(hero.poster_url, hero.title).then((rgb) => {
      if (alive) setHeroTint(rgb)
    })
    return () => {
      alive = false
    }
  }, [hero])

  // Deduplicate Continue Watching by normalized title, keeping the entry with the most progress
  const dedupedHistory = useMemo(() => {
    const byKey = new Map<string, UiHistoryItem>()
    for (const h of history) {
      const key = normalizeTitleKey(h.title) || `${h.provider}:${h.subject_id}`
      const existing = byKey.get(key)
      if (!existing) {
        byKey.set(key, h)
      } else if (
        (h.progress_seconds ?? 0) > (existing.progress_seconds ?? 0) ||
        h.percent > existing.percent
      ) {
        byKey.set(key, h)
      }
    }
    return Array.from(byKey.values()).slice(0, 4)
  }, [history])

  const heroIds = useMemo(() => new Set(hero ? [hero.id.value] : []), [hero])
  const trending = useMemo(
    () => featured.filter((i) => !heroIds.has(i.id.value)).slice(0, 12),
    [featured, heroIds],
  )
  const moviesRow = useMemo(
    () => featured.filter((i) => i.media_type === 'movie' && !heroIds.has(i.id.value)).slice(0, 12),
    [featured, heroIds],
  )
  const seriesRow = useMemo(
    () => featured.filter((i) => i.media_type === 'series' && !heroIds.has(i.id.value)).slice(0, 12),
    [featured, heroIds],
  )
  const animeRow = useMemo(() => anime.slice(0, 12), [anime])

  return (
    <div className="pc-page-enter min-h-full bg-[var(--pc-canvas)] pb-28">
      {/* Full-screen hero stage — no sidebar, artwork edge to edge */}
      <section
        onMouseEnter={() => setHeroHovered(true)}
        onMouseLeave={() => setHeroHovered(false)}
        className="relative w-full h-[92dvh] min-h-[520px] overflow-hidden bg-[var(--pc-stage)]"
      >
        {/* Saved heart — floating top-right, Home only */}
        <button
          type="button"
          onClick={onOpenSaved}
          aria-label="Saved titles"
          title="Saved"
          className="t-press absolute right-6 top-6 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-[#141110]/70 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#241c19] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <Heart className="h-5 w-5" />
        </button>

        {/* Ambient full-bleed color wash from active poster */}
        {hero?.poster_url && (
          <img
            key={`amb-${hero.id.value}`}
            src={hero.poster_url}
            alt=""
            aria-hidden="true"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center scale-110 opacity-25 transition-opacity duration-500"
          />
        )}

        {/* Sharp right-side artwork smoothly feathered into the dark left stage */}
        {hero?.poster_url && (
          <div
            className="absolute inset-y-0 right-0 w-[72%] lg:w-[62%] pointer-events-none"
            style={{
              WebkitMaskImage:
                'linear-gradient(to left, rgba(0,0,0,1) 50%, rgba(0,0,0,0.45) 78%, rgba(0,0,0,0) 100%)',
              maskImage:
                'linear-gradient(to left, rgba(0,0,0,1) 50%, rgba(0,0,0,0.45) 78%, rgba(0,0,0,0) 100%)',
            }}
          >
            <img
              key={`art-${hero.id.value}`}
              src={hero.poster_url}
              alt={hero.title}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-[50%_18%] transition-opacity duration-500"
            />
          </div>
        )}

        {/* Multi-stop cinema scrims for editorial contrast */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(90deg, #0a0908 0%, rgba(7,8,11,0.9) 32%, rgba(7,8,11,0.36) 58%, rgba(${heroTint}, 0.08) 100%)`,
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,8,11,0.35) 0%, rgba(7,8,11,0) 28%, rgba(7,8,11,0.55) 78%, #0a0908 100%)',
          }}
        />

        {/* Hero Typography & Actions */}
        <div className="absolute inset-x-6 lg:inset-x-8 bottom-12 flex items-end justify-between gap-6">
          <div className="max-w-xl space-y-3.5">
            {hero && heroClean ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-zinc-300/90">
                  <span className="flex items-center gap-2"><span className="h-[3px] w-6 rounded-full bg-[var(--pc-accent)]" />Featured</span>
                  <span className="text-zinc-500">·</span>
                  <span>{hero.media_type}</span>
                  {hero.year && (
                    <>
                      <span className="text-zinc-500">·</span>
                      <span className="tabular-nums">{hero.year}</span>
                    </>
                  )}
                  {heroClean.tags.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded bg-white/12 text-[11px] text-zinc-100"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <h1 className="pc-display text-[clamp(2.4rem,4.8vw,4rem)] text-white leading-[1.02] line-clamp-2 drop-shadow-[0_6px_28px_rgba(0,0,0,0.6)]">
                  {heroClean.title}
                </h1>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenItem(hero)}
                    className="h-12 px-8 rounded-lg bg-white text-[#0a0908] text-sm font-semibold flex items-center gap-2.5 hover:bg-zinc-200 active:scale-[0.98] transition-[background-color,transform] duration-150 shadow-[0_10px_30px_rgba(0,0,0,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Open title
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleHeroSave(hero)}
                    className="h-12 px-5 rounded-lg bg-[#171210]/90 hover:bg-[#241c19] border border-[var(--pc-border-strong)] text-white text-sm font-medium flex items-center gap-2 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    title={isHeroSaved ? 'Remove from Library' : 'Add to Library'}
                  >
                    {isHeroSaved ? (
                      <>
                        <Check className="w-4 h-4 text-white" />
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
                <div className="h-12 w-80 rounded-xl bg-white/10" />
                <div className="h-12 w-40 rounded-xl bg-white/10" />
              </div>
            ) : (
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-[12px] font-medium text-zinc-400"><span className="h-[3px] w-6 rounded-full bg-[var(--pc-accent)]" />Your cinema, on this PC</p>
                <h1 className="pc-display text-[clamp(2.2rem,3.8vw,3.25rem)] text-white leading-[1.04]">
                  Playora PC
                </h1>
                <p className="text-sm text-zinc-400 max-w-md">
                  Press <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] border border-[var(--pc-border)] font-mono text-xs text-zinc-200">Ctrl+K</kbd> to search, or scroll down to browse everything.
                </p>
              </div>
            )}
          </div>

          {/* Hotstar-style thumbnail/dot carousel switcher */}
          {heroSlides.length > 1 && (
            <div className="hidden sm:flex items-center gap-2 pb-1">
              {heroSlides.map((slide, idx) => {
                const active = idx === safeHeroIndex
                return (
                  <button
                    key={`${slide.id.provider}:${slide.id.value}`}
                    type="button"
                    onClick={() => setHeroIndex(idx)}
                    aria-label={`Show featured title ${cleanDisplayTitle(slide.title).title}`}
                    title={cleanDisplayTitle(slide.title).title}
                    className={`relative rounded-lg overflow-hidden transition-all duration-300 ${
                      active
                        ? 'w-16 h-10 ring-2 ring-white opacity-100 scale-105'
                        : 'w-12 h-8 opacity-50 hover:opacity-85'
                    }`}
                  >
                    {slide.poster_url ? (
                      <img
                        src={slide.poster_url}
                        alt=""
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="block w-full h-full bg-white/20" />
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </section>

      <div className="px-6 lg:px-10 space-y-10 mt-7 relative z-10">
        {/* Continue Watching 16:9 Rail (deduplicated) */}
        {dedupedHistory.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="pc-section-title">
              Continue watching
              <ChevronRight className="w-4 h-4 text-zinc-500" />
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {dedupedHistory.map((h) => {
                const cleaned = cleanDisplayTitle(h.title)
                return (
                  <button
                    key={`${h.provider}:${h.subject_id}:${h.season}:${h.episode}`}
                    type="button"
                    onClick={() => onResumeHistory(h)}
                    className="group relative aspect-video rounded-xl overflow-hidden bg-[var(--pc-surface)] border border-[var(--pc-border)] hover:border-white/30 text-left transition-[transform,border-color] duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  >
                    <PosterArt title={h.title} posterUrl={h.cover_url} showOverlayText={false} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/30 to-transparent" />
                    <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#0b0d13]/88 border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                      <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
                    </div>
                    <div className="absolute inset-x-3.5 bottom-4">
                      <p className="text-sm font-medium text-white truncate">{cleaned.title}</p>
                      <p className="text-xs text-zinc-400 truncate">
                        {h.season > 0 && h.episode > 0 ? `S${h.season} E${h.episode} · ` : ''}
                        {h.formatted_progress}
                      </p>
                    </div>
                    <div className="absolute inset-x-3.5 bottom-2 h-[3px] rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full bg-[var(--pc-accent)] rounded-full"
                        style={{ width: `${Math.min(100, Math.max(4, h.percent))}%` }}
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* Trending Grid */}
        {trending.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="pc-section-title">Trending now</h2>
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

        {/* Movies Row (matching v1.2.0 classifications) */}
        {moviesRow.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="pc-section-title">Movies</h2>
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {moviesRow.map((item) => (
                <PcPosterCard
                  key={`mv-${item.id.provider}:${item.id.value}`}
                  item={item}
                  onOpen={onOpenItem}
                  onPrefetch={onPrefetchItem}
                  onCancelPrefetch={onCancelPrefetch}
                />
              ))}
            </div>
          </section>
        )}

        {/* Series Row (matching v1.2.0 classifications) */}
        {seriesRow.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="pc-section-title">Series</h2>
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {seriesRow.map((item) => (
                <PcPosterCard
                  key={`sr-${item.id.provider}:${item.id.value}`}
                  item={item}
                  onOpen={onOpenItem}
                  onPrefetch={onPrefetchItem}
                  onCancelPrefetch={onCancelPrefetch}
                />
              ))}
            </div>
          </section>
        )}

        {/* Anime Row (matching v1.2.0 classifications) */}
        {animeRow.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="pc-section-title">Anime</h2>
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {animeRow.map((item) => (
                <PcPosterCard
                  key={`an-${item.id.provider}:${item.id.value}`}
                  item={item}
                  onOpen={onOpenItem}
                  onPrefetch={onPrefetchItem}
                  onCancelPrefetch={onCancelPrefetch}
                />
              ))}
            </div>
          </section>
        )}

        {/* Everything else — the old Browse tab, folded into Home:
            All/Movies/Series/Anime filters, refresh, full grid, load more */}
        <BrowseScreen
          items={browseItems}
          filter={browseFilter}
          onFilterChange={onBrowseFilterChange}
          loading={loading}
          loadingMore={browseLoadingMore}
          hasMore={browseHasMore}
          notice={browseNotice}
          onRefresh={onBrowseRefresh}
          onLoadMore={onBrowseLoadMore}
          onOpenItem={onOpenItem}
          onPrefetchItem={onPrefetchItem}
          onCancelPrefetch={onCancelPrefetch}
        />
      </div>
    </div>
  )
}
