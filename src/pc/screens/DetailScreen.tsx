// PC DetailScreen — Apple TV+ inspired full-bleed cinematic info page:
//   - Edge-to-edge full-screen backdrop stage, no sidebar
//     (ambient blurred color wash + sharp right-anchored poster feathered cleanly!)
//   - Floating title, clean tags, metadata chips, tagline, description, cast/director,
//     and commanding Play / Watchlist (+ -> ✓ morph) / External mpv / Download row
//   - Below the fold: cinematic Episodes shelf (16:9 cards + season underline tabs +
//     batch download) and clean Sources / Subtitles / Provider Switcher section

import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Heart,
  Play,
  RotateCw,
  Star,
  Subtitles,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  type CatalogItem,
  type Episode,
  type MediaDetails,
  type Release,
  type StreamsResponse,
  type SubtitleOption,
  type SwitchCandidate,
} from '../../api/moviebox'
import { extractPosterTint, getCachedPosterTint } from '../../utils/posterTint'
import { SourceFolding, type ProviderGroup } from '../components/SourceFolding'
import { bestRelease as pickBest, isDownloadableRelease, withoutPreviews } from '../smartPick'
import { cleanDisplayTitle, isSeriesMedia, providerLabel } from '../types'

interface DetailScreenProps {
  item: CatalogItem
  details: MediaDetails | null
  detailsLoading: boolean
  isFavorited: boolean
  selectedSeason: number
  selectedEpisode: number
  streams: StreamsResponse | null
  streamsLoading: boolean
  streamsError: string | null
  switchNote: string | null
  alternatives: SwitchCandidate[]
  alternativesLoading: boolean
  selectedSubtitleUrl: string | null
  onSelectEpisode: (season: number, episode: number) => void
  onToggleFavorite: () => void
  onBack: () => void
  onReloadStreams: () => void
  onPlay: (release?: Release, playerOverride?: string) => void
  onDownload: (release: Release, season: number, episode: number) => void
  onBatchDownload: (episodes: Episode[], preferredProvider: string, preferredQuality: string) => Promise<void>
  onSwitchCandidate: (cand: SwitchCandidate) => void
  onSelectSubtitle: (url: string | null) => void
}

export function DetailScreen({
  item,
  details,
  detailsLoading,
  isFavorited,
  selectedSeason,
  selectedEpisode,
  streams,
  streamsLoading,
  streamsError,
  switchNote,
  alternatives,
  alternativesLoading,
  selectedSubtitleUrl,
  onSelectEpisode,
  onToggleFavorite,
  onBack,
  onReloadStreams,
  onPlay,
  onDownload,
  onBatchDownload,
  onSwitchCandidate,
  onSelectSubtitle,
}: DetailScreenProps) {
  const rawTitle = details?.title ?? item.title
  const { title: displayTitle, tags: titleTags } = useMemo(
    () => cleanDisplayTitle(rawTitle),
    [rawTitle],
  )
  const poster = details?.poster_url ?? item.poster_url
  const year = details?.year ?? item.year
  const mediaType = details?.media_type ?? item.media_type
  const isSeries = isSeriesMedia(details, item)

  const [heroTint, setHeroTint] = useState(() => getCachedPosterTint(poster, rawTitle))
  const [batchMode, setBatchMode] = useState(false)
  const [batchSelected, setBatchSelected] = useState<Set<number>>(new Set())
  const [batchQuality, setBatchQuality] = useState('1080p')
  const [batchBusy, setBatchBusy] = useState(false)
  const sourcesRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let alive = true
    setHeroTint(getCachedPosterTint(poster, rawTitle))
    void extractPosterTint(poster, rawTitle).then((rgb) => {
      if (alive) setHeroTint(rgb)
    })
    return () => {
      alive = false
    }
  }, [poster, rawTitle])

  useEffect(() => {
    setBatchMode(false)
    setBatchSelected(new Set())
  }, [selectedSeason, item.id.value])

  const seasons = details?.seasons ?? []
  const currentSeasonObj = useMemo(
    () => seasons.find((s) => s.number === selectedSeason) ?? seasons[0] ?? null,
    [seasons, selectedSeason],
  )
  const episodes = currentSeasonObj?.episodes ?? []
  const releases = useMemo(() => withoutPreviews(streams?.releases ?? []), [streams])
  const subtitles: SubtitleOption[] = streams?.subtitles ?? []

  // Cross-provider Smart Folding groups (ported verbatim from Playora v1.2.0)
  const providerGroups: ProviderGroup[] = useMemo(() => {
    const serving = streams?.served_by
    const all = ['moviebox', 'fourkhdhub', 'dramachi', 'addons'] as const
    return all.map((provider) => {
      if (provider === serving) {
        return {
          provider,
          releases,
          state:
            streamsLoading && releases.length === 0
              ? 'checking'
              : releases.length > 0
                ? 'found'
                : 'none',
        } as ProviderGroup
      }
      const alt = alternatives.find((a) => a.provider === provider)
      const altReleases = alt ? withoutPreviews(alt.releases) : []
      return {
        provider,
        releases: altReleases,
        state: altReleases.length > 0 ? 'found' : alternativesLoading ? 'checking' : 'none',
      } as ProviderGroup
    })
  }, [streams?.served_by, releases, streamsLoading, alternatives, alternativesLoading])

  const allCleanReleases = useMemo(
    () => providerGroups.flatMap((g) => g.releases),
    [providerGroups],
  )
  const bestRelease = useMemo(
    () =>
      pickBest(allCleanReleases, {
        hasCaptions: subtitles.length > 0,
      }) ?? undefined,
    [allCleanReleases, subtitles.length],
  )
  const bestDownloadRelease = useMemo(
    () =>
      pickBest(allCleanReleases.filter(isDownloadableRelease), {
        forDownload: true,
        hasCaptions: subtitles.length > 0,
      }) ?? undefined,
    [allCleanReleases, subtitles.length],
  )

  const metaItems = useMemo(() => {
    const out: string[] = []
    out.push(mediaType === 'movie' ? 'Movie' : mediaType === 'anime' ? 'Anime' : 'Series')
    if (year) out.push(year)
    if (details?.duration) out.push(details.duration)
    if (details?.prints) {
      const print = details.prints.split(',')[0].trim()
      if (print && print.length <= 20) out.push(print)
    }
    return out
  }, [details, mediaType, year])

  const qualityTags = useMemo(() => {
    const set = new Set<string>(titleTags)
    if (details?.audios) {
      for (const a of details.audios.split(/[,/]/)) {
        const clean = a.trim()
        if (clean && clean.length <= 16) set.add(clean)
      }
    }
    return Array.from(set).slice(0, 4)
  }, [details?.audios, titleTags])

  const toggleBatchEp = (epNum: number) => {
    setBatchSelected((prev) => {
      const next = new Set(prev)
      if (next.has(epNum)) next.delete(epNum)
      else next.add(epNum)
      return next
    })
  }

  const runBatch = async () => {
    if (batchBusy || batchSelected.size === 0) return
    const eps = episodes.filter((e) => batchSelected.has(e.number))
    if (!eps.length) return
    setBatchBusy(true)
    try {
      await onBatchDownload(eps, streams?.served_by ?? item.id.provider, batchQuality)
      setBatchMode(false)
      setBatchSelected(new Set())
    } finally {
      setBatchBusy(false)
    }
  }

  return (
    <div className="relative min-h-full bg-[#0a0908] pb-16">
      {/* ── Apple TV+ Full-Bleed Cinema Hero Stage ────────────────────────── */}
      <section className="relative w-full min-h-[70vh] lg:min-h-[76vh] flex flex-col justify-between overflow-hidden bg-[#090b10]">
        {/* Ambient blurred zoomed poster filling 100% of widescreen stage */}
        {poster ? (
          <>
            <img
              src={poster}
              alt=""
              aria-hidden="true"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center scale-110 opacity-30"
            />
            {/* Sharp hero artwork anchored cleanly on the right & feathered left (Apple TV+ style) */}
            <div
              className="absolute inset-y-0 right-0 w-[78%] md:w-[66%] lg:w-[60%] pointer-events-none"
              style={{
                WebkitMaskImage:
                  'linear-gradient(to left, rgba(0,0,0,1) 48%, rgba(0,0,0,0.55) 74%, rgba(0,0,0,0) 100%)',
                maskImage:
                  'linear-gradient(to left, rgba(0,0,0,1) 48%, rgba(0,0,0,0.55) 74%, rgba(0,0,0,0) 100%)',
              }}
            >
              <img
                src={poster}
                alt={displayTitle}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-[50%_18%]"
              />
            </div>
          </>
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 80% 70% at 75% 30%, rgba(${heroTint}, 0.42) 0%, #0a0908 75%)`,
            }}
          />
        )}

        {/* Multi-stop atmospheric scrims for effortless text contrast */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(90deg, rgba(7,8,11,0.97) 0%, rgba(7,8,11,0.84) 34%, rgba(7,8,11,0.34) 60%, rgba(${heroTint}, 0.06) 100%)`,
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,8,11,0.48) 0%, rgba(7,8,11,0) 24%, rgba(7,8,11,0.48) 72%, #0a0908 100%)',
          }}
        />

        {/* Subtle tint floor wash */}
        <div
          className="absolute inset-x-0 bottom-0 h-44 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, transparent 0%, rgba(${heroTint}, 0.08) 50%, #0a0908 100%)`,
          }}
        />

        {/* Top floating controls: bare back left, Download + Favourite right */}
        <div className="relative z-10 flex items-start justify-between px-6 lg:px-8 pt-6">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            title="Back"
            className="t-press flex h-10 w-10 items-center justify-center text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] transition-transform duration-150 hover:-translate-x-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-lg"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2.5">
            {bestDownloadRelease && (
              <button
                type="button"
                onClick={() =>
                  onDownload(
                    bestDownloadRelease,
                    isSeries ? selectedSeason : 0,
                    isSeries ? selectedEpisode : 0,
                  )
                }
                aria-label="Download"
                title="Download"
                className="t-press flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-[#141110]/70 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#241c19] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <Download className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorited ? 'Remove from Saved' : 'Save to Saved'}
              title={isFavorited ? 'Saved' : 'Save'}
              className="t-press flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-[#141110]/70 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#241c19] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Heart className={`h-5 w-5 ${isFavorited ? 'fill-[var(--pc-accent)] text-[var(--pc-accent)]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Bottom-left Editorial Title + Metadata + Action Block */}
        <div className="relative z-10 px-6 lg:px-8 pb-12 pt-20 max-w-4xl space-y-5">
          {/* Eyebrow metadata */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-medium text-zinc-200/90">
            {metaItems.map((m, i) => (
              <span key={m} className="flex items-center gap-2.5">
                {i > 0 && <span className="w-1 h-1 rounded-full bg-zinc-400/70" />}
                <span>{m}</span>
              </span>
            ))}
            {details?.imdb_rating && (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/25 text-amber-200 font-semibold tabular-nums">
                <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                {details.imdb_rating}
              </span>
            )}
            {details?.genres?.slice(0, 3).map((g) => (
              <span
                key={g}
                className="px-2 py-0.5 rounded-md bg-white/[0.08] border border-white/10 text-[11px] text-zinc-200"
              >
                {g}
              </span>
            ))}
          </div>

          {/* Commanding Display Title */}
          <div className="space-y-2">
            <h1 className="pc-display text-[clamp(2.2rem,4.2vw,3.75rem)] text-white leading-[1.03] drop-shadow-[0_8px_32px_rgba(0,0,0,0.65)]">
              {displayTitle}
            </h1>
            {details?.tagline && (
              <p className="text-sm md:text-base italic text-zinc-300/85">
                “{details.tagline}”
              </p>
            )}
          </div>

          {/* Audio / print quality badges */}
          {qualityTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {qualityTags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded border border-white/20 bg-white/[0.06] text-[11px] font-medium text-zinc-200"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Synopsis */}
          {detailsLoading && !details ? (
            <div className="space-y-2 max-w-2xl">
              <div className="h-4 w-full rounded bg-white/10" />
              <div className="h-4 w-3/4 rounded bg-white/10" />
            </div>
          ) : (
            details?.description && (
              <p className="text-sm md:text-[15px] text-zinc-200/90 leading-relaxed max-w-2xl line-clamp-3 drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">
                {details.description}
              </p>
            )
          )}

          {/* Command Action Row */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onPlay(bestRelease, 'builtin')}
              disabled={streamsLoading && !bestRelease}
              className="h-12 px-8 rounded-lg bg-white text-[#0a0908] text-sm font-semibold flex items-center gap-2.5 hover:bg-zinc-200 active:scale-[0.98] transition-[background-color,transform] duration-150 disabled:opacity-60 shadow-[0_12px_32px_rgba(0,0,0,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <Play className="w-4 h-4 fill-current" />
              {streamsLoading && !bestRelease
                ? 'Finding stream…'
                : isSeries
                  ? `Play S${selectedSeason} E${selectedEpisode}`
                  : 'Play'}
            </button>

            <button
              type="button"
              onClick={() => onPlay(bestRelease, 'mpv')}
              title="Open in external mpv"
              className="h-12 px-4 rounded-lg bg-[#171210]/90 hover:bg-[#241c19] border border-[var(--pc-border-strong)] text-xs font-medium text-white flex items-center gap-2 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              External mpv
            </button>

            <button
              type="button"
              onClick={() => sourcesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="h-12 px-4 rounded-lg bg-[#14100e]/85 hover:bg-[#201915] border border-[var(--pc-border)] text-xs font-medium text-zinc-200 flex items-center gap-2 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {streamsLoading ? (
                <RotateCw className="w-3.5 h-3.5 animate-spin text-zinc-300" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-300" />
              )}
              <span>
                {streamsLoading
                  ? 'Searching sources…'
                  : `${allCleanReleases.length} source${allCleanReleases.length === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>

          {/* Subtle cast/director credits line */}
          {(details?.stars || details?.director) && (
            <div className="pt-1 text-xs text-zinc-400 flex flex-wrap gap-x-6 gap-y-1">
              {details.director && (
                <span>
                  <span className="text-zinc-500">Director </span>
                  <span className="text-zinc-200">{details.director}</span>
                </span>
              )}
              {details.stars && (
                <span className="line-clamp-1 max-w-2xl">
                  <span className="text-zinc-500">Starring </span>
                  <span className="text-zinc-200">{details.stars}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ── Below-the-Fold Content Shelves ────────────────────────────────── */}
      <div className="px-6 lg:px-8 space-y-12 pt-6 pb-28">
        {/* Episodes Shelf (for Series & Anime) */}
        {isSeries && seasons.length > 0 && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
                {seasons.map((s) => {
                  const active = s.number === (currentSeasonObj?.number ?? selectedSeason)
                  return (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => onSelectEpisode(s.number, s.episodes[0]?.number ?? 1)}
                      className={`pb-3.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                        active
                          ? 'text-white border-[var(--pc-accent)]'
                          : 'text-zinc-500 border-transparent hover:text-zinc-200'
                      }`}
                    >
                      Season {s.number}
                      <span className="ml-1.5 text-xs font-normal text-zinc-500">
                        {s.episodes.length}
                      </span>
                    </button>
                  )
                })}
              </div>

              {episodes.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setBatchMode((m) => !m)
                    setBatchSelected(new Set())
                  }}
                  className="pb-3 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  {batchMode ? 'Cancel batch' : 'Batch download'}
                </button>
              )}
            </div>

            {batchMode && (
              <div className="p-3.5 rounded-xl bg-white/[0.05] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-400 mr-1">Quality</span>
                  {['480p', '720p', '1080p'].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setBatchQuality(q)}
                      className={`px-3 py-1 rounded-full transition-colors ${
                        batchQuality === q
                          ? 'bg-white text-[#0a0908] font-semibold'
                          : 'bg-white/[0.08] text-zinc-300 hover:text-white'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={batchBusy || batchSelected.size === 0}
                  onClick={() => void runBatch()}
                  className="px-5 py-1.5 rounded-full bg-white text-[#0a0908] font-semibold disabled:opacity-40"
                >
                  {batchBusy ? 'Queueing…' : `Download ${batchSelected.size} selected`}
                </button>
              </div>
            )}

            {/* Cinematic 16:9 Episode Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {episodes.map((ep) => {
                const active = ep.season === selectedSeason && ep.number === selectedEpisode
                const ticked = batchSelected.has(ep.number)
                return (
                  <button
                    key={`${ep.season}-${ep.number}`}
                    type="button"
                    onClick={() => {
                      if (batchMode) toggleBatchEp(ep.number)
                      else onSelectEpisode(ep.season, ep.number)
                    }}
                    className="group text-left space-y-2.5 rounded-xl transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  >
                    <div
                      className={`relative aspect-video rounded-xl overflow-hidden bg-[var(--pc-surface)] border transition-colors ${
                        active && !batchMode
                          ? 'border-white/70 ring-1 ring-white/30'
                          : ticked
                            ? 'border-white/80'
                            : 'border-[var(--pc-border)] group-hover:border-white/30'
                      }`}
                    >
                      {poster ? (
                        <img
                          src={poster}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center opacity-75 group-hover:opacity-95 group-hover:scale-105 transition-[transform,opacity] duration-300"
                        />
                      ) : (
                        <div
                          className="w-full h-full"
                          style={{
                            background: `linear-gradient(135deg, rgba(${heroTint}, 0.35), #0f121a)`,
                          }}
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                      <span className="absolute left-3 bottom-2.5 text-xs font-mono font-semibold text-white/95 bg-[#0b0d13]/88 px-2 py-0.5 rounded-md border border-[var(--pc-border)]">
                        E{ep.number}
                      </span>

                      {batchMode ? (
                        <span
                          className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-full border flex items-center justify-center ${
                            ticked
                              ? 'bg-white border-white text-[#0a0908]'
                              : 'bg-black/45 border-white/40'
                          }`}
                        >
                          {ticked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      ) : (
                        <span
                          className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                            active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <span className="w-10 h-10 rounded-full bg-white/90 text-[#0a0908] flex items-center justify-center shadow-lg">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="px-0.5 space-y-0.5">
                      <p
                        className={`text-sm font-medium truncate ${
                          active && !batchMode ? 'text-white' : 'text-zinc-200 group-hover:text-white'
                        }`}
                      >
                        {ep.number}. {ep.title || `Episode ${ep.number}`}
                      </p>
                      {ep.overview && (
                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                          {ep.overview}
                        </p>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* Sources, Subtitles & Provider Switcher */}
        <section ref={sourcesRef} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-3.5">
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="pc-section-title">Sources</h2>
              <span className="text-xs text-zinc-400">
                {switchNote
                  ? switchNote
                  : streamsLoading
                    ? 'Searching providers…'
                    : `${releases.length} found · ${providerLabel(streams?.served_by ?? item.id.provider)}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Subtitles selector pill */}
              {subtitles.length > 0 && (
                <div className="flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/[0.06] border border-white/10">
                  <Subtitles className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                  <select
                    value={selectedSubtitleUrl ?? ''}
                    onChange={(e) => onSelectSubtitle(e.target.value || null)}
                    className="bg-transparent text-xs text-white focus:outline-none max-w-[160px]"
                  >
                    <option value="" className="bg-[#11131a]">
                      Subs: Off
                    </option>
                    {subtitles.map((s) => (
                      <option key={s.url} value={s.url} className="bg-[#11131a]">
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={onReloadStreams}
                disabled={streamsLoading}
                className="h-9 px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200 flex items-center gap-1.5 transition-colors"
              >
                <RotateCw className={`w-3.5 h-3.5 ${streamsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* Provider switcher pills */}
          {(alternativesLoading || alternatives.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-zinc-500 mr-1">
                Providers {alternativesLoading ? '· checking…' : ''}
              </span>
              {streams && (
                <span className="h-8 px-3.5 rounded-full bg-white text-[#0a0908] text-xs font-semibold flex items-center">
                  {providerLabel(streams.served_by)} ({releases.length})
                </span>
              )}
              {alternatives.map((cand) => (
                <button
                  key={`${cand.provider}-${cand.details.id.value}`}
                  type="button"
                  onClick={() => onSwitchCandidate(cand)}
                  className="h-8 px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-xs text-zinc-200 transition-colors"
                >
                  {providerLabel(cand.provider)} ({cand.releases.length})
                </button>
              ))}
            </div>
          )}

          {streamsError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-200">
              {streamsError}
            </div>
          )}

          {allCleanReleases.length === 0 && !streamsLoading && !alternativesLoading ? (
            <div className="py-10 text-center text-sm text-zinc-500 border border-dashed border-white/10 rounded-xl">
              No streams found on this source yet. Try switching providers above or click Refresh.
            </div>
          ) : (
            <SourceFolding
              groups={providerGroups}
              best={bestRelease ?? null}
              captionsAvailable={subtitles.length > 0}
              onPick={(rel) => onPlay(rel, 'builtin')}
              onDownloadRelease={(rel) =>
                onDownload(rel, isSeries ? selectedSeason : 0, isSeries ? selectedEpisode : 0)
              }
            />
          )}
        </section>

        {/* Apple TV+ About & Credits Strip */}
        {(details?.description || details?.director || details?.stars || details?.audios) && (
          <section className="pt-8 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 space-y-2">
              <h3 className="pc-section-title">About</h3>
              <p className="text-sm text-zinc-400 leading-relaxed max-w-3xl">
                {details?.description || 'No synopsis available for this title.'}
              </p>
            </div>
            <div className="space-y-3 text-xs">
              {details?.director && (
                <div>
                  <p className="text-zinc-500 text-[12px]">Director</p>
                  <p className="text-zinc-200 mt-0.5">{details.director}</p>
                </div>
              )}
              {details?.stars && (
                <div>
                  <p className="text-zinc-500 text-[12px]">Cast</p>
                  <p className="text-zinc-200 mt-0.5 leading-relaxed">{details.stars}</p>
                </div>
              )}
              {details?.audios && (
                <div>
                  <p className="text-zinc-500 text-[12px]">Audio</p>
                  <p className="text-zinc-200 mt-0.5">{details.audios}</p>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
