// PcPlayerOverlay — Unified inbuilt PC player controls for BOTH Linux & Windows!
//   - Linux: floats transparently directly over gtk::GLArea + bundled libmpv.so.2
//   - Windows: drives bundled mpv.exe via named-pipe IPC (mpv_win.rs)
// Full keyboard shortcuts: Space/K, ←/→ (±10s), ↑/↓ (vol), M, F, S, N/P, Esc.

import {
  ArrowLeft,
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  builtinMpvCommand,
  builtinMpvState,
  builtinMpvStop,
  saveWatchProgress,
  type BuiltinMpvState,
  type BuiltinPlayPayload,
} from '../../api/moviebox'
import { formatClock } from '../types'

interface PcPlayerOverlayProps {
  payload: BuiltinPlayPayload
  onClose: () => void
  onNextEpisode?: () => void
  onPrevEpisode?: () => void
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]

export function PcPlayerOverlay({
  payload,
  onClose,
  onNextEpisode,
  onPrevEpisode,
}: PcPlayerOverlayProps) {
  const [mpv, setMpv] = useState<BuiltinMpvState | null>(null)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [trackMenu, setTrackMenu] = useState<'audio' | 'sub' | 'speed' | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const lastSaveRef = useRef(0)
  const posRef = useRef(0)
  const durRef = useRef(0)

  const wakeControls = () => {
    setControlsVisible(true)
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      if (!trackMenu) setControlsVisible(false)
    }, 3200)
  }

  // Poll inbuilt mpv state (Linux libmpv or Windows mpv_win IPC)
  useEffect(() => {
    if (payload.backend === 'html5') return
    const isTransparentLinux = payload.backend === 'libmpv'
    if (isTransparentLinux) {
      document.documentElement.classList.add('mpv-active')
    }
    const tick = window.setInterval(() => {
      void builtinMpvState()
        .then((st) => {
          setMpv(st)
          posRef.current = st.position
          durRef.current = st.duration
          const now = Date.now()
          if (
            st.active &&
            st.duration > 0 &&
            payload.subject_id &&
            now - lastSaveRef.current > 5000
          ) {
            lastSaveRef.current = now
            void saveWatchProgress(
              payload.provider,
              payload.subject_id,
              payload.season,
              payload.episode,
              Math.floor(st.position),
              Math.floor(st.duration),
              payload.title,
            ).catch(() => {})
          }
        })
        .catch(() => {})
    }, 450)
    return () => {
      window.clearInterval(tick)
      document.documentElement.classList.remove('mpv-active')
      if (payload.subject_id && posRef.current > 2 && durRef.current > 0) {
        void saveWatchProgress(
          payload.provider,
          payload.subject_id,
          payload.season,
          payload.episode,
          Math.floor(posRef.current),
          Math.floor(durRef.current),
          payload.title,
        ).catch(() => {})
      }
    }
  }, [payload])

  const send = (action: string, value?: unknown) => {
    void builtinMpvCommand(action, value).catch(() => {})
  }

  const closePlayer = () => {
    void builtinMpvStop().catch(() => {})
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    }
    onClose()
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
      setIsFullscreen(false)
    } else {
      void document.documentElement.requestFullscreen().catch(() => {})
      setIsFullscreen(true)
    }
  }

  // Full PC keyboard shortcuts
  useEffect(() => {
    if (payload.backend === 'html5') return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      wakeControls()
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault()
        send('toggle_pause')
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        send('seek_relative', 10)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        send('seek_relative', -10)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        send('set_volume', Math.min(150, (mpv?.volume ?? 100) + 5))
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        send('set_volume', Math.max(0, (mpv?.volume ?? 100) - 5))
      } else if (e.key.toLowerCase() === 'm') {
        send('set_mute', !(mpv?.muted ?? false))
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen()
      } else if (e.key.toLowerCase() === 's') {
        send('set_sub_visible', !(mpv?.sub_visible ?? true))
      } else if (e.key.toLowerCase() === 'n' && onNextEpisode) {
        onNextEpisode()
      } else if (e.key.toLowerCase() === 'p' && onPrevEpisode) {
        onPrevEpisode()
      } else if (e.key === 'Escape') {
        if (trackMenu) setTrackMenu(null)
        else if (document.fullscreenElement) void document.exitFullscreen()
        else closePlayer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const position = mpv?.position ?? 0
  const duration = mpv?.duration ?? 0
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0
  const isExternalWin = payload.backend === 'mpv-win'
  const isHtml5Fallback = payload.backend === 'html5'

  if (isHtml5Fallback) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex flex-col">
        <div className="px-6 py-3 bg-black/90 flex items-center gap-3 border-b border-white/10">
          <button
            type="button"
            onClick={closePlayer}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            title="Close player (Esc)"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {payload.display_title || payload.title}
            </p>
            <p className="text-[11px] text-amber-300/90">
              mpv unavailable — using built-in WebView fallback player
            </p>
          </div>
        </div>
        <video
          src={payload.stream_url}
          controls
          autoPlay
          className="flex-1 w-full h-full bg-black"
          onTimeUpdate={(e) => {
            posRef.current = e.currentTarget.currentTime
            durRef.current = e.currentTarget.duration || 0
          }}
        />
      </div>
    )
  }

  return (
    <div
      onMouseMove={wakeControls}
      onClick={() => {
        setTrackMenu(null)
        wakeControls()
      }}
      onDoubleClick={toggleFullscreen}
      className={`fixed inset-0 z-50 flex flex-col justify-between select-none ${
        isExternalWin ? 'bg-[#07080b]/95' : 'bg-transparent'
      }`}
    >
      {/* Top bar */}
      <div
        className={`px-6 py-4 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between gap-4 transition-opacity duration-200 ${
          controlsVisible || isExternalWin ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              closePlayer()
            }}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            title="Close player (Esc)"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="text-base font-semibold text-white truncate">
              {payload.display_title || payload.title}
            </p>
            <p className="text-xs text-zinc-400">
              {isExternalWin
                ? 'Windows mpv player active — controlling via named-pipe IPC'
                : 'In-window libmpv · Space/Arrows/F/M/S shortcuts'}
            </p>
          </div>
        </div>
        {mpv?.buffering && (
          <span className="px-3 py-1 rounded-full bg-white/10 text-xs text-zinc-200">
            Buffering…
          </span>
        )}
      </div>

      {/* Center hint when Windows mpv window owns video surface */}
      {isExternalWin && (
        <div className="text-center space-y-2 px-6">
          <p className="text-lg font-medium text-white">{payload.display_title}</p>
          <p className="text-xs text-zinc-400">
            Video is playing in hardware-accelerated mpv (d3d11va). Use the controls below or press Esc to stop.
          </p>
        </div>
      )}

      {/* Bottom transport dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative px-6 pb-5 pt-8 bg-gradient-to-t from-black/88 via-black/45 to-transparent space-y-3 transition-opacity duration-200 ${
          controlsVisible || isExternalWin ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Track / Speed popovers */}
        {trackMenu && (
          <div className="absolute right-6 bottom-24 w-64 max-h-64 overflow-y-auto rounded-2xl bg-[#101219]/95 border border-white/15 p-2 space-y-1 shadow-2xl">
            {trackMenu === 'speed' &&
              SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    send('set_speed', s)
                    setTrackMenu(null)
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs ${
                    Math.abs((mpv?.speed ?? 1) - s) < 0.05
                      ? 'bg-white text-[#07080b] font-semibold'
                      : 'text-zinc-200 hover:bg-white/10'
                  }`}
                >
                  {s}×
                </button>
              ))}
            {trackMenu === 'audio' &&
              (mpv?.audio_tracks?.length ? (
                mpv.audio_tracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      send('set_audio', t.id)
                      setTrackMenu(null)
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs truncate ${
                      t.selected ? 'bg-white text-[#07080b] font-semibold' : 'text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    {t.title || t.lang || `Audio #${t.id}`}
                  </button>
                ))
              ) : (
                <p className="p-3 text-xs text-zinc-400">No audio tracks reported.</p>
              ))}
            {trackMenu === 'sub' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    send('set_subtitle', null)
                    setTrackMenu(null)
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs text-zinc-200 hover:bg-white/10"
                >
                  Off
                </button>
                {(mpv?.subtitle_tracks ?? []).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      send('set_subtitle', t.id)
                      setTrackMenu(null)
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs truncate ${
                      t.selected ? 'bg-white text-[#07080b] font-semibold' : 'text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    {t.title || t.lang || `Subtitle #${t.id}`}
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        {/* Seek bar */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-zinc-300 w-12 tabular-nums">
            {formatClock(position)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.5}
            value={position}
            onChange={(e) => send('seek', Number(e.target.value))}
            className="flex-1 h-1.5 accent-white cursor-pointer"
            style={{
              background: `linear-gradient(to right, #ffffff ${pct}%, rgba(255,255,255,0.22) ${pct}%)`,
            }}
          />
          <span className="text-xs font-mono text-zinc-400 w-12 text-right tabular-nums">
            {formatClock(duration)}
          </span>
        </div>

        {/* Transport buttons */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {onPrevEpisode && (
              <button
                type="button"
                onClick={onPrevEpisode}
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200"
                title="Previous episode (P)"
              >
                <SkipBack className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => send('toggle_pause')}
              className="w-11 h-11 rounded-full bg-white text-[#07080b] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
              title="Play/Pause (Space)"
            >
              {mpv?.paused ? (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              ) : (
                <Pause className="w-5 h-5 fill-current" />
              )}
            </button>
            {onNextEpisode && (
              <button
                type="button"
                onClick={onNextEpisode}
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200"
                title="Next episode (N)"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            )}

            {/* Volume */}
            <div className="flex items-center gap-2 ml-2">
              <button
                type="button"
                onClick={() => send('set_mute', !(mpv?.muted ?? false))}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200"
                title="Mute (M)"
              >
                {mpv?.muted || (mpv?.volume ?? 100) === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={150}
                value={mpv?.muted ? 0 : (mpv?.volume ?? 100)}
                onChange={(e) => send('set_volume', Number(e.target.value))}
                className="w-20 h-1 accent-white cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTrackMenu((m) => (m === 'speed' ? null : 'speed'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono text-white"
            >
              {(mpv?.speed ?? 1).toFixed(2).replace(/\.00$/, '')}×
            </button>
            <button
              type="button"
              onClick={() => setTrackMenu((m) => (m === 'audio' ? null : 'audio'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white"
            >
              Audio
            </button>
            <button
              type="button"
              onClick={() => setTrackMenu((m) => (m === 'sub' ? null : 'sub'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1"
            >
              <Subtitles className="w-3.5 h-3.5" />
              Subs
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              title="Fullscreen (F)"
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4" />
              ) : (
                <Maximize className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
