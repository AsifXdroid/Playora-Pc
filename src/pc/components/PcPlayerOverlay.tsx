// PcPlayerOverlay — Unified inbuilt PC player controls for BOTH Linux & Windows:
//   - Linux: floats transparently directly over gtk::GLArea + bundled libmpv.so.2
//   - Windows: drives bundled mpv.exe via named-pipe IPC (mpv_win.rs)
//   - Fallback: lightweight HTML5 <video> player when mpv is unavailable
// Controls aligned with Playora's built-in player design (origin/muse):
//   - Audio/Subtitle tracks, Playback Speed (0.5x-2x), Aspect (Fit/Zoom/Stretch),
//     Picture tuning (Brightness/Contrast/Saturation + Reset), Seek HUD,
//     Volume (up to 150%), Fullscreen, Auto-save progress every 5s and on close.
// Keyboard: Space/K, ←/→ (±10s), ↑/↓ (vol), M, F, S (subs), A (aspect), N/P, Esc.

import {
  ArrowLeft,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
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

type AspectMode = 'contain' | 'cover' | 'fill'
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const ASPECTS: { id: AspectMode; label: string }[] = [
  { id: 'contain', label: 'Fit' },
  { id: 'cover', label: 'Zoom' },
  { id: 'fill', label: 'Stretch' },
]

export function PcPlayerOverlay({
  payload,
  onClose,
  onNextEpisode,
  onPrevEpisode,
}: PcPlayerOverlayProps) {
  const [mpv, setMpv] = useState<BuiltinMpvState | null>(null)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [trackMenu, setTrackMenu] = useState<'audio' | 'sub' | 'speed' | 'picture' | null>(null)
  const [aspect, setAspect] = useState<AspectMode>('contain')
  const [color, setColor] = useState({ brightness: 100, contrast: 100, saturation: 100 })
  const [hud, setHud] = useState<string | null>(null)
  const [scrubPos, setScrubPos] = useState<number | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const hudTimerRef = useRef<number | null>(null)
  const lastSaveRef = useRef(0)
  const posRef = useRef(0)
  const durRef = useRef(0)
  const mpvRef = useRef<BuiltinMpvState | null>(null)
  const trackMenuRef = useRef<'audio' | 'sub' | 'speed' | 'picture' | null>(null)
  mpvRef.current = mpv
  trackMenuRef.current = trackMenu

  const flashHud = (label: string) => {
    setHud(label)
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
    hudTimerRef.current = window.setTimeout(() => setHud(null), 900)
  }

  const wakeControls = () => {
    setControlsVisible(true)
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      if (!trackMenuRef.current) setControlsVisible(false)
    }, 3200)
  }

  // Keep fullscreen icon synchronized with Esc / OS fullscreen exits
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  // Poll inbuilt mpv state (Linux libmpv or Windows mpv_win IPC) & save progress (including HTML5 fallback on unmount)
  useEffect(() => {
    const isHtml5 = payload.backend === 'html5'
    const isTransparentLinux = payload.backend === 'libmpv'
    if (isTransparentLinux) {
      document.documentElement.classList.add('mpv-active')
    }
    const tick = isHtml5
      ? null
      : window.setInterval(() => {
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
      if (tick !== null) window.clearInterval(tick)
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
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

  const cycleAspect = () => {
    setAspect((cur) => {
      const idx = ASPECTS.findIndex((a) => a.id === cur)
      const next = ASPECTS[(idx + 1) % ASPECTS.length]
      send('set_aspect', next.id)
      flashHud(`Aspect: ${next.label}`)
      return next.id
    })
  }

  const updateColor = (patch: Partial<typeof color>) => {
    const next = { ...color, ...patch }
    setColor(next)
    send('set_color', next)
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
    } else {
      void document.documentElement.requestFullscreen().catch(() => {})
    }
  }

  const onNextRef = useRef(onNextEpisode)
  const onPrevRef = useRef(onPrevEpisode)
  const closeRef = useRef(closePlayer)
  onNextRef.current = onNextEpisode
  onPrevRef.current = onPrevEpisode
  closeRef.current = closePlayer

  // Full PC keyboard shortcuts (attached once per backend session via refs)
  useEffect(() => {
    if (payload.backend === 'html5') return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const curMpv = mpvRef.current
      wakeControls()
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault()
        send('toggle_pause')
        flashHud(curMpv?.paused ? 'Playing' : 'Paused')
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        send('seek_relative', 10)
        flashHud('+10s')
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        send('seek_relative', -10)
        flashHud('-10s')
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        const v = Math.min(150, Math.round((curMpv?.volume ?? 100) + 5))
        send('set_volume', v)
        flashHud(`Volume ${v}%`)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        const v = Math.max(0, Math.round((curMpv?.volume ?? 100) - 5))
        send('set_volume', v)
        flashHud(`Volume ${v}%`)
      } else if (e.key.toLowerCase() === 'm') {
        const nextMute = !(curMpv?.muted ?? false)
        send('set_mute', nextMute)
        flashHud(nextMute ? 'Muted' : 'Unmuted')
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen()
      } else if (e.key.toLowerCase() === 'a') {
        cycleAspect()
      } else if (e.key.toLowerCase() === 's') {
        const nextVis = !(curMpv?.sub_visible ?? true)
        send('set_sub_visible', nextVis)
        flashHud(nextVis ? 'Subtitles On' : 'Subtitles Off')
      } else if (e.key.toLowerCase() === 'n' && onNextRef.current) {
        onNextRef.current()
      } else if (e.key.toLowerCase() === 'p' && onPrevRef.current) {
        onPrevRef.current()
      } else if (e.key === 'Escape') {
        if (trackMenuRef.current) setTrackMenu(null)
        else if (document.fullscreenElement) void document.exitFullscreen()
        else closeRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload.backend])

  const position = scrubPos ?? mpv?.position ?? 0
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
            aria-label="Close player"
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
            const now = Date.now()
            if (payload.subject_id && durRef.current > 0 && now - lastSaveRef.current > 5000) {
              lastSaveRef.current = now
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
          }}
        />
      </div>
    )
  }

  return (
    <div
      data-builtin-player="true"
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
        className={`px-6 py-4 bg-gradient-to-b from-black/82 to-transparent flex items-center justify-between gap-4 transition-opacity duration-200 ${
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
                : 'In-window libmpv · Space/Arrows/F/M/S/A shortcuts'}
            </p>
          </div>
        </div>
        {mpv?.buffering && (
          <span className="px-3 py-1 rounded-full bg-white/10 text-xs text-zinc-200">
            Buffering…
          </span>
        )}
      </div>

      {/* Center feedback HUD / error / Windows host hint */}
      <div className="flex flex-col items-center justify-center gap-3 pointer-events-none px-6">
        {mpv?.error && (
          <div className="px-4 py-2 rounded-xl bg-[#1a0d12]/95 border border-rose-400/35 text-xs font-medium text-rose-100 max-w-md text-center shadow-xl">
            {mpv.error}
          </div>
        )}
        {hud && (
          <div className="px-4 py-2 rounded-full bg-[#0e1016]/92 border border-[var(--pc-border-strong)] text-sm font-medium text-white shadow-lg">
            {hud}
          </div>
        )}
        {isExternalWin && (
          <div className="text-center space-y-2">
            <p className="text-lg font-medium text-white">{payload.display_title}</p>
            <p className="text-xs text-zinc-400">
              Video is playing in hardware-accelerated mpv (d3d11va). Use the controls below or press Esc to stop.
            </p>
          </div>
        )}
      </div>

      {/* Bottom transport dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative px-6 pb-5 pt-8 bg-gradient-to-t from-black/90 via-black/50 to-transparent space-y-3 transition-opacity duration-200 ${
          controlsVisible || isExternalWin ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Track / Speed / Picture popovers */}
        {trackMenu && (
          <div className="pc-modal-enter absolute right-6 bottom-24 w-72 max-h-72 overflow-y-auto rounded-2xl bg-[#0e1016]/96 border border-[var(--pc-border-strong)] p-3 space-y-2 shadow-2xl">
            {trackMenu === 'speed' &&
              SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    send('set_speed', s)
                    flashHud(`${s}×`)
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

            {trackMenu === 'picture' && (
              <div className="space-y-3 text-xs">
                <div className="space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">Aspect</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ASPECTS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setAspect(a.id)
                          send('set_aspect', a.id)
                          flashHud(`Aspect: ${a.label}`)
                        }}
                        className={`h-8 rounded-lg text-xs font-medium ${
                          aspect === a.id
                            ? 'bg-white text-[#07080b]'
                            : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(['brightness', 'contrast', 'saturation'] as const).map((key) => (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-zinc-300 capitalize">
                      <span>{key}</span>
                      <span className="font-mono">{color[key]}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={150}
                      value={color[key]}
                      onChange={(e) => updateColor({ [key]: Number(e.target.value) })}
                      className="w-full h-1 accent-white cursor-pointer"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => updateColor({ brightness: 100, contrast: 100, saturation: 100 })}
                  className="w-full h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset picture
                </button>
              </div>
            )}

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
            onChange={(e) => {
              const v = Number(e.target.value)
              setScrubPos(v)
              send('seek', v)
            }}
            onPointerUp={() => setScrubPos(null)}
            onMouseUp={() => setScrubPos(null)}
            onKeyUp={() => setScrubPos(null)}
            onBlur={() => setScrubPos(null)}
            aria-label="Seek position"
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
              onClick={() => setTrackMenu((m) => (m === 'picture' ? null : 'picture'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1"
              title="Picture & Aspect (A)"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Picture
            </button>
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
