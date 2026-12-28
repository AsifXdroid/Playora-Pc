import { Activity, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type {
  PlayerPrefs,
  SourceHealthSnapshot,
  UiAddon,
  UiSettings,
} from '../../api/moviebox'
import { providerLabel } from '../types'

const PROVIDERS = ['moviebox', 'fourkhdhub', 'dramachi', 'addons']
const QUALITIES = ['auto', '480p', '720p', '1080p']
const PLAYERS = [
  { id: 'builtin', label: 'Inbuilt mpv (recommended)' },
  { id: 'mpv', label: 'External mpv' },
  { id: 'vlc', label: 'VLC' },
]

export function SettingsScreen({
  settings,
  onSaveSettings,
  playerPrefs,
  onSavePlayerPrefs,
  addons,
  onInstallPreset,
  onRemoveAddon,
  sourceHealth,
  onRefreshHealth,
  onClearHistory,
}: {
  settings: UiSettings | null
  onSaveSettings: (defaultPlayer: string, activeProvider: string, autoSwitch: boolean) => void
  playerPrefs: PlayerPrefs | null
  onSavePlayerPrefs: (prefs: PlayerPrefs) => void
  addons: UiAddon[]
  onInstallPreset: (preset: string) => void
  onRemoveAddon: (url: string) => void
  sourceHealth: SourceHealthSnapshot[]
  onRefreshHealth: () => void
  onClearHistory: () => void
}) {
  const [confirmClear, setConfirmClear] = useState(false)

  return (
    <div className="pc-page-enter min-h-full bg-[var(--pc-canvas)] px-6 lg:px-10 py-7 pb-28 space-y-6">
      <div className="min-h-[42px] flex items-center justify-between gap-4">
        <h1 className="pc-page-title">Settings</h1>
        <span className="text-xs text-zinc-400">Playora PC · v1.2.0</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Player Engine */}
        {settings && (
          <section className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] p-5 space-y-4">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Video player</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Choose where video plays. If the inbuilt player misbehaves on this PC, external mpv or VLC is one tap away.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {PLAYERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSaveSettings(p.id, settings.active_provider, settings.auto_switch)}
                  className={`h-9 px-4 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    settings.default_player === p.id
                      ? 'bg-white text-[#0a0908]'
                      : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.11] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="pt-3 border-t border-[var(--pc-border)] grid grid-cols-2 gap-2 text-xs text-zinc-400">
              <div><kbd className="text-white font-mono">Space</kbd> Play/Pause</div>
              <div><kbd className="text-white font-mono">← / →</kbd> Seek ±10s</div>
              <div><kbd className="text-white font-mono">F / Esc</kbd> Fullscreen / Exit</div>
              <div><kbd className="text-white font-mono">Ctrl + K</kbd> Search</div>
            </div>
          </section>
        )}

        {/* Playback Prefs */}
        {playerPrefs && (
          <section className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] p-5 space-y-4">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Playback</h2>
              <p className="text-xs text-zinc-400 mt-0.5">Default quality, next episode, and subtitles</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSavePlayerPrefs({ ...playerPrefs, quality: q })}
                  className={`h-8 px-3.5 rounded-full text-xs font-medium capitalize transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    playerPrefs.quality === q
                      ? 'bg-white text-[#0a0908]'
                      : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.11] hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-6 pt-3 border-t border-[var(--pc-border)] text-sm">
              <label className="flex items-center gap-2.5 cursor-pointer text-zinc-200">
                <input
                  type="checkbox"
                  checked={playerPrefs.auto_next}
                  onChange={(e) => onSavePlayerPrefs({ ...playerPrefs, auto_next: e.target.checked })}
                  className="w-4 h-4 accent-[#e63329]"
                />
                Auto-play next episode
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer text-zinc-200">
                <input
                  type="checkbox"
                  checked={playerPrefs.captions_enabled}
                  onChange={(e) =>
                    onSavePlayerPrefs({ ...playerPrefs, captions_enabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#e63329]"
                />
                Subtitles enabled
              </label>
            </div>
          </section>
        )}
      </div>

      {/* Sources & Addons */}
      {settings && (
        <section className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Sources</h2>
              <p className="text-xs text-zinc-400">Main provider first, with a healthy fallback if it fails</p>
            </div>
            <button
              type="button"
              onClick={() => onInstallPreset('torrentio')}
              className="h-8 px-3.5 rounded-full bg-white hover:bg-zinc-200 text-[#0a0908] text-xs font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              + Torrentio
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {PROVIDERS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onSaveSettings(settings.default_player, p, settings.auto_switch)}
                className={`h-8 px-3.5 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  settings.active_provider === p
                    ? 'bg-white text-[#0a0908]'
                    : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.11] hover:text-white'
                }`}
              >
                {providerLabel(p)}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.auto_switch}
              onChange={(e) =>
                onSaveSettings(settings.default_player, settings.active_provider, e.target.checked)
              }
              className="w-4 h-4 accent-[#e63329]"
            />
            Auto-switch to healthy fallback sources
          </label>

          {addons.length > 0 && (
            <div className="space-y-1.5 pt-3 border-t border-[var(--pc-border)]">
              {addons.map((a) => (
                <div
                  key={a.manifest_url}
                  className="px-3 py-2 rounded-xl bg-white/[0.04] flex items-center justify-between text-xs"
                >
                  <span className="text-zinc-200 font-medium">{a.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveAddon(a.manifest_url)}
                    aria-label={`Remove ${a.name}`}
                    className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-rose-300 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Live Source Health */}
      <section className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-zinc-400" />
            <h2 className="text-[15px] font-semibold text-white">Source health</h2>
          </div>
          <button
            type="button"
            onClick={onRefreshHealth}
            aria-label="Refresh source health"
            title="Refresh source health"
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-zinc-300 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>
        {sourceHealth.length === 0 ? (
          <p className="text-xs text-zinc-500">Refresh to see which sources are answering, and how fast.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {sourceHealth.map((h) => (
              <div
                key={h.provider}
                className="px-3 py-2 rounded-xl bg-white/[0.04] flex items-center justify-between text-xs"
              >
                <span className="flex items-center gap-2 text-zinc-200">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      h.state === 'closed'
                        ? 'bg-white'
                        : h.state === 'half_open'
                          ? 'bg-amber-400'
                          : 'bg-rose-400'
                    }`}
                  />
                  {h.label}
                </span>
                <span className="text-zinc-400 font-mono tabular-nums">
                  {h.ewma_latency_ms}ms · {h.success_count} ok
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Storage */}
      <section className="rounded-xl bg-[var(--pc-surface)] border border-[var(--pc-border)] p-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-white">History and storage</h2>
          <p className="text-xs text-zinc-400 truncate mt-0.5">
            {settings?.download_dir ? `Downloads: ${settings.download_dir}` : 'Saved progress lives on this PC'}
          </p>
        </div>
        {confirmClear ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="h-8 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs text-zinc-300 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onClearHistory()
                setConfirmClear(false)
              }}
              className="h-8 px-3.5 rounded-full bg-rose-500 hover:bg-rose-400 text-xs text-white font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              Clear
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="h-8 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs text-zinc-200 shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            Clear history
          </button>
        )}
      </section>
    </div>
  )
}
