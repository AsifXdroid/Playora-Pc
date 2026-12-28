// PC DetailScreen — true widescreen two-column desktop layout:
//   - Top: Full-bleed poster-tinted ambient hero with crisp metadata chips, Play,
//     Watchlist (+ -> ✓ morph), Download, and Synopsis
//   - Bottom: Side-by-side Episodes column (left) + Live Sources & Alternatives panel (right)
//     — auto-loads streams immediately when opened!

import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Play,
  RotateCw,
  Subtitles,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  formatBytes,
  type CatalogItem,
  type Episode,
  type MediaDetails,
  type Release,
  type StreamsResponse,
  type SubtitleOption,
  type SwitchCandidate,
} from '../../api/moviebox'
import { PosterArt } from '../../components/PosterArt'
import { WatchlistMorphButton } from '../../components/WatchlistMorphButton'
import { extractPosterTint, getCachedPosterTint } from '../../utils/posterTint'
import { isMagnetUrl, providerLabel, releaseBestUrl } from '../types'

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
  const title = details?.title ?? item.title
  const poster = details?.poster_url ?? item.poster_url
  const year = details?.year ?? item.year
  const mediaType = details?.media_type ?? item.media_type
  const isSeries =
    mediaType === 'series' || mediaType === 'anime' || (details?.seasons.length ?? 0) > 0

  const [heroTint, setHeroTint] = useState(() => getCachedPosterTint(poster, title))
  const [batchMode, setBatchMode] = useState(false)
  const [batchSelected, setBatchSelected] = useState<Set<number>>(new Set())
  const [batchQuality, setBatchQuality] = useState('1080p')
  const [batchBusy, setBatchBusy] = useState(false)

  useEffect(() => {
    let alive = true
    setHeroTint(getCachedPosterTint(poster, title))
    void extractPosterTint(poster, title).then((rgb) => {
      if (alive) setHeroTint(rgb)
    })
    return () => {
      alive = false
    }
  }, [poster, title])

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
  const releases = streams?.releases ?? []
  const subtitles: SubtitleOption[] = streams?.subtitles ?? []
  const bestRelease = releases[0]

  const metaChips = useMemo(() => {
    const chips: string[] = []
    if (details?.prints) chips.push(details.prints.split(',')[0].trim())
    else chips.push(mediaType === 'movie' ? 'Movie' : mediaType === 'anime' ? 'Anime' : 'Series')
    if (year) chips.push(year)
    if (details?.duration) chips.push(details.duration)
    if (details?.imdb_rating) chips.push(`★ ${details.imdb_rating}`)
    return chips
  }, [details, mediaType, year])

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
    <div
      className="relative min-h-full pb-12"
      style={{
        background: `linear-gradient(180deg, rgba(${heroTint}, 0.24) 0%, rgba(${heroTint}, 0.10) 40%, #07080b 85%)`,
      }}
    >
      {/* Top Hero */}
      <div className="px-8 pt-6 pb-8 space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-xs font-medium text-white flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex flex-col md:flex-row gap-8 items-start">
          <div className="w-44 lg:w-52 aspect-2/3 rounded-2xl overflow-hidden shrink-0 border border-white/15 shadow-2xl bg-[#101219]">
            <PosterArt title={title} posterUrl={poster} showOverlayText={false} />
          </div>

          <div className="min-w-0 flex-1 space-y-4">
            <h1 className="text-3xl lg:text-5xl font-bold tracking-tight text-white uppercase leading-[1.04]">
              {title}
            </h1>

            <div className="flex flex-wrap items-center gap-2">
              {metaChips.map((chip) => (
                <span
                  key={chip}
                  className="px-2.5 py-1 rounded-md border border-white/18 bg-white/[0.05] text-xs font-medium text-zinc-200"
                >
                  {chip}
                </span>
              ))}
              {details?.genres?.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="px-2.5 py-1 rounded-md bg-white/[0.04] text-xs text-zinc-400"
                >
                  {g}
                </span>
              ))}
            </div>

            {detailsLoading && !details ? (
              <div className="space-y-2 max-w-2xl">
                <div className="h-4 w-full rounded bg-white/[0.06]" />
                <div className="h-4 w-3/4 rounded bg-white/[0.06]" />
              </div>
            ) : (
              details?.description && (
                <p className="text-sm text-zinc-300/90 leading-relaxed max-w-3xl">
                  {details.description}
                </p>
              )
            )}

            {/* Action row */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onPlay(bestRelease, 'builtin')}
                disabled={streamsLoading && !bestRelease}
                className="h-11 px-7 rounded-full bg-white text-[#07080b] text-sm font-semibold flex items-center gap-2 hover:bg-zinc-200 transition-colors disabled:opacity-60"
              >
                <Play className="w-4 h-4 fill-current" />
                {streamsLoading && !bestRelease
                  ? 'Finding stream…'
                  : isSeries
                    ? `Play S${selectedSeason} · E${selectedEpisode}`
                    : 'Play in Playora'}
              </button>

              <WatchlistMorphButton saved={isFavorited} onClick={onToggleFavorite} />

              <button
                type="button"
                onClick={() => onPlay(bestRelease, 'mpv')}
                title="Open in external mpv"
                className="h-11 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-medium text-zinc-200 flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                External mpv
              </button>

              {bestRelease && (
                <button
                  type="button"
                  onClick={() =>
                    onDownload(bestRelease, isSeries ? selectedSeason : 0, isSeries ? selectedEpisode : 0)
                  }
                  className="h-11 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-medium text-zinc-200 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Widescreen Two-Column Body: Episodes (Left) + Live Sources Panel (Right) */}
      <div className="px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {isSeries && seasons.length > 0 && (
          <section className="lg:col-span-7 rounded-2xl bg-[#0e1017]/90 border border-white/[0.08] overflow-hidden">
            <div className="px-5 pt-4 flex items-center justify-between border-b border-white/[0.08]">
              <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
                {seasons.map((s) => {
                  const active = s.number === (currentSeasonObj?.number ?? selectedSeason)
                  return (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => onSelectEpisode(s.number, s.episodes[0]?.number ?? 1)}
                      className={`pb-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                        active
                          ? 'text-white border-white'
                          : 'text-zinc-500 border-transparent hover:text-zinc-300'
                      }`}
                    >
                      Season {s.number}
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
                  className="pb-2.5 text-xs font-medium text-zinc-400 hover:text-white pl-3"
                >
                  {batchMode ? 'Cancel' : 'Batch download'}
                </button>
              )}
            </div>

            {batchMode && (
              <div className="m-3 p-3 rounded-xl bg-white/[0.05] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  {['480p', '720p', '1080p'].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setBatchQuality(q)}
                      className={`px-2.5 py-1 rounded-full ${
                        batchQuality === q ? 'bg-white text-[#07080b] font-semibold' : 'bg-white/[0.08] text-zinc-300'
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
                  className="px-4 py-1.5 rounded-full bg-white text-[#07080b] font-semibold disabled:opacity-40"
                >
                  {batchBusy ? 'Queueing…' : `Download (${batchSelected.size})`}
                </button>
              </div>
            )}

            <div className="divide-y divide-white/[0.06] max-h-[520px] overflow-y-auto px-3 py-1">
              {episodes.map((ep) => {
                const active = ep.season === selectedSeason && ep.number === selectedEpisode
                const ticked = batchSelected.has(ep.number)
                return (
                  <div
                    key={`${ep.season}-${ep.number}`}
                    className={`py-2.5 px-2 rounded-xl flex items-center gap-3 ${
                      active && !batchMode ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (batchMode) toggleBatchEp(ep.number)
                        else onSelectEpisode(ep.season, ep.number)
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <span className="w-9 h-9 rounded-lg bg-white/[0.06] flex items-center justify-center font-mono text-xs text-zinc-300 shrink-0">
                        E{ep.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-white truncate">
                          {ep.title || `Episode ${ep.number}`}
                        </p>
                        {ep.overview && (
                          <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">
                            {ep.overview}
                          </p>
                        )}
                      </div>
                    </button>
                    {batchMode ? (
                      <button
                        type="button"
                        onClick={() => toggleBatchEp(ep.number)}
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                          ticked ? 'bg-white border-white text-[#07080b]' : 'border-white/30'
                        }`}
                      >
                        {ticked && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ) : (
                      active && <Play className="w-4 h-4 fill-current text-white shrink-0 mr-1" />
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Right: Live Sources & Subtitles Panel */}
        <section
          className={`${
            isSeries && seasons.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'
          } rounded-2xl bg-[#0e1017]/90 border border-white/[0.08] p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Sources</h2>
              <p className="text-xs text-zinc-400">
                {switchNote
                  ? switchNote
                  : streamsLoading
                    ? 'Searching providers…'
                    : `${releases.length} found · ${providerLabel(streams?.served_by ?? item.id.provider)}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onReloadStreams}
              disabled={streamsLoading}
              title="Refresh sources"
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-zinc-300"
            >
              <RotateCw className={`w-3.5 h-3.5 ${streamsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {streamsError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-200">
              {streamsError}
            </div>
          )}

          {releases.length === 0 && !streamsLoading ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              No streams found on this source yet. Try another provider below.
            </p>
          ) : (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {releases.map((rel, idx) => {
                const magnet = isMagnetUrl(releaseBestUrl(rel))
                return (
                  <div
                    key={`${rel.provider}-${idx}-${rel.filename}`}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] p-3 flex items-center justify-between gap-3 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onPlay(rel, 'builtin')}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-xs font-semibold text-white truncate">
                        {rel.quality || 'Auto'} · {providerLabel(rel.provider)}
                        {magnet ? ' · Torrent' : ''}
                        {typeof rel.seeders === 'number' ? ` · ${rel.seeders} seeders` : ''}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate mt-0.5">{rel.filename}</p>
                      {(rel.size_bytes || rel.language) && (
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {rel.size_bytes ? formatBytes(rel.size_bytes) : ''}
                          {rel.size_bytes && rel.language ? ' · ' : ''}
                          {rel.language ?? ''}
                        </p>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onDownload(rel, isSeries ? selectedSeason : 0, isSeries ? selectedEpisode : 0)
                      }
                      title="Download release"
                      className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] flex items-center justify-center text-zinc-300 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {/* Subtitle selector */}
          {subtitles.length > 0 && (
            <div className="pt-3 border-t border-white/[0.07] space-y-2">
              <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                <Subtitles className="w-3.5 h-3.5" />
                <span>Subtitles ({subtitles.length})</span>
              </div>
              <select
                value={selectedSubtitleUrl ?? ''}
                onChange={(e) => onSelectSubtitle(e.target.value || null)}
                className="w-full h-9 px-3 rounded-xl bg-[#151822] border border-white/10 text-xs text-white focus:outline-none"
              >
                <option value="">Off</option>
                {subtitles.map((s) => (
                  <option key={s.url} value={s.url}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Alternative providers */}
          {(alternativesLoading || alternatives.length > 0) && (
            <div className="pt-3 border-t border-white/[0.07] space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                Switch provider {alternativesLoading ? '· checking…' : ''}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {alternatives.map((cand) => (
                  <button
                    key={`${cand.provider}-${cand.details.id.value}`}
                    type="button"
                    onClick={() => onSwitchCandidate(cand)}
                    className="h-8 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-xs text-zinc-200 transition-colors"
                  >
                    {providerLabel(cand.provider)} ({cand.releases.length})
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
