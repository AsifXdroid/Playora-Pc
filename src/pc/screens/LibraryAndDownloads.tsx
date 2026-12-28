import type { CSSProperties } from 'react'
import { FolderOpen, Pause, Play, RotateCw, Trash2 } from 'lucide-react'
import {
  formatBytes,
  type CatalogItem,
  type FavoriteItem,
  type LocalMediaFile,
  type ProviderKind,
  type UiDownloadItem,
  type UiHistoryItem,
} from '../../api/moviebox'
import { PosterArt } from '../../components/PosterArt'
import { HairlineEmpty } from '../components/HairlineEmpty'
import { PcPosterCard } from '../components/PcPosterCard'
import { formatSpeed, type LibrarySubTab } from '../types'

function favToCatalog(f: FavoriteItem): CatalogItem {
  return {
    id: { provider: f.provider as ProviderKind, value: f.subject_id },
    title: f.title,
    media_type: f.stype === 2 ? 'series' : 'movie',
    year: f.release_year || null,
    poster_url: f.cover_url,
    season_count: null,
  }
}

export function SavedScreen({
  favorites,
  onOpenItem,
}: {
  favorites: FavoriteItem[]
  onOpenItem: (item: CatalogItem) => void
}) {
  return (
    <div className="pc-page-enter min-h-full bg-[var(--pc-canvas)] px-6 lg:px-10 py-7 pb-28 space-y-6">
      <div className="min-h-[42px] flex items-center">
        <h1 className="pc-page-title">Saved</h1>
      </div>
      {favorites.length === 0 ? (
        <HairlineEmpty
          title="Nothing saved yet"
          body="Tap Save on any title and it will wait for you here."
        />
      ) : (
        <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {favorites.map((f) => (
            <PcPosterCard
              key={`${f.provider}:${f.subject_id}`}
              item={favToCatalog(f)}
              onOpen={onOpenItem}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function LibraryScreen({
  subTab,
  onSubTabChange,
  history,
  downloads,
  localFiles,
  onResumeHistory,
  onRemoveHistory,
  onPause,
  onRetry,
  onDelete,
  onPlayLocal,
  onOpenFolder,
  onDeleteLocal,
}: {
  subTab: LibrarySubTab
  onSubTabChange: (t: LibrarySubTab) => void
  history: UiHistoryItem[]
  downloads: UiDownloadItem[]
  localFiles: LocalMediaFile[]
  onResumeHistory: (h: UiHistoryItem) => void
  onRemoveHistory: (h: UiHistoryItem) => void
  onPause: (id: string) => void
  onRetry: (id: string) => void
  onDelete: (id: string) => void
  onPlayLocal: (file: LocalMediaFile) => void
  onOpenFolder: (path: string) => void
  onDeleteLocal: (path: string) => void
}) {
  return (
    <div className="pc-page-enter min-h-full bg-[var(--pc-canvas)] px-6 lg:px-10 py-7 pb-28 space-y-6">
      <div className="min-h-[42px] flex items-center justify-between gap-4">
        <h1 className="pc-page-title">Library</h1>
        <div className="bg-[var(--pc-surface)] border border-[var(--pc-border)] p-1 rounded-full flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSubTabChange('history')}
            className={`h-8 px-4 rounded-full text-xs font-medium tabular-nums transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
              subTab === 'history' ? 'bg-white text-[#0a0908]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            History ({history.length})
          </button>
          <button
            type="button"
            onClick={() => onSubTabChange('downloads')}
            className={`h-8 px-4 rounded-full text-xs font-medium tabular-nums transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
              subTab === 'downloads' ? 'bg-white text-[#0a0908]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Downloads ({downloads.length + localFiles.length})
          </button>
        </div>
      </div>

      {subTab === 'downloads' ? (
        <DownloadsScreen
          embedded
          downloads={downloads}
          localFiles={localFiles}
          onPause={onPause}
          onRetry={onRetry}
          onDelete={onDelete}
          onPlayLocal={onPlayLocal}
          onOpenFolder={onOpenFolder}
          onDeleteLocal={onDeleteLocal}
        />
      ) : history.length === 0 ? (
        <HairlineEmpty title="No watch history yet" body="Titles you start will appear here with your place kept." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {history.map((h) => (
            <div
              key={`${h.provider}:${h.subject_id}:${h.season}:${h.episode}`}
              className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] hover:border-[var(--pc-border-strong)] transition-colors duration-150 p-3 flex items-center gap-3"
            >
              <button
                type="button"
                onClick={() => onResumeHistory(h)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <div className="w-12 aspect-2/3 rounded-xl overflow-hidden shrink-0 border border-[var(--pc-border)]">
                  <PosterArt title={h.title} posterUrl={h.cover_url} showOverlayText={false} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white truncate">{h.title}</p>
                  <p className="text-xs text-zinc-400 truncate mt-0.5 tabular-nums">
                    {h.season > 0 && h.episode > 0 ? `S${h.season} E${h.episode} · ` : ''}
                    {h.formatted_progress}
                  </p>
                  <div className="mt-2 h-[3px] rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-[var(--pc-accent)] rounded-full"
                      style={{ width: `${Math.min(100, Math.max(4, h.percent))}%` }}
                    />
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onRemoveHistory(h)}
                title="Remove from history"
                aria-label={`Remove ${h.title} from history`}
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-zinc-400 hover:text-rose-300 shrink-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function DownloadsScreen({
  embedded = false,
  downloads,
  localFiles,
  onPause,
  onRetry,
  onDelete,
  onPlayLocal,
  onOpenFolder,
  onDeleteLocal,
}: {
  embedded?: boolean
  downloads: UiDownloadItem[]
  localFiles: LocalMediaFile[]
  onPause: (id: string) => void
  onRetry: (id: string) => void
  onDelete: (id: string) => void
  onPlayLocal: (file: LocalMediaFile) => void
  onOpenFolder: (path: string) => void
  onDeleteLocal: (path: string) => void
}) {
  return (
    <div className={embedded ? 'space-y-6' : 'pc-page-enter min-h-full bg-[var(--pc-canvas)] px-6 lg:px-10 py-7 pb-28 space-y-6'}>
      {!embedded && (
        <div className="min-h-[42px] flex items-center">
          <h1 className="pc-page-title">Downloads</h1>
        </div>
      )}

      {downloads.length === 0 && localFiles.length === 0 ? (
        <HairlineEmpty title="No downloads yet" body="Open a title, choose Download, and pick the quality first — nothing starts without your say." />
      ) : (
        <div className="space-y-6 max-w-4xl">
          {downloads.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="pc-section-title">In progress</h2>
              {downloads.map((d) => {
                const active = d.status === 'downloading' || d.status === 'queued'
                return (
                  <div
                    key={d.id}
                    className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{d.title}</p>
                        <p className="text-xs text-zinc-400 truncate mt-0.5 tabular-nums">
                          {d.status} · {d.percent.toFixed(0)}%
                          {active && d.bytes_per_second > 0 ? ` · ${formatSpeed(d.bytes_per_second)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {active ? (
                          <button
                            type="button"
                            onClick={() => onPause(d.id)}
                            title="Pause download"
                            aria-label={`Pause ${d.title}`}
                            className="t-press t-press--icon w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                          >
                            <Pause className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRetry(d.id)}
                            title="Retry download"
                            aria-label={`Retry ${d.title}`}
                            className="t-press t-press--icon w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(d.id)}
                          title="Remove download"
                          aria-label={`Remove ${d.title}`}
                          className="t-press t-press--icon w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-zinc-400 hover:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div
                      className="t-progress h-[3px] bg-white/15"
                      role="progressbar"
                      aria-label={`${d.title} download progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(Math.min(100, Math.max(0, d.percent)))}
                    >
                      <div
                        className="t-progress-fill bg-[var(--pc-accent)]"
                        style={
                          {
                            '--value': Math.min(1, Math.max(0.02, d.percent / 100)),
                          } as CSSProperties
                        }
                      />
                    </div>
                  </div>
                )
              })}
            </section>
          )}

          {localFiles.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="pc-section-title">On this PC</h2>
              {localFiles.map((f) => (
                <div
                  key={f.path}
                  className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] hover:border-[var(--pc-border-strong)] transition-colors duration-150 p-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onPlayLocal(f)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  >
                    <span className="w-9 h-9 rounded-full bg-[var(--pc-accent)] text-white flex items-center justify-center shrink-0">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{f.title}</p>
                      <p className="text-xs text-zinc-400 truncate tabular-nums">
                        {formatBytes(f.size_bytes)} · {f.category}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenFolder(f.path)}
                      title="Show in folder"
                      aria-label={`Show ${f.title} in folder`}
                      className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-zinc-300 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLocal(f.path)}
                      title="Delete file"
                      aria-label={`Delete ${f.title}`}
                      className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-zinc-400 hover:text-rose-300 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
