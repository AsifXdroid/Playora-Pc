// PcPlayerOverlay — Unified Pure-DOM Inbuilt Desktop Video Player:
//   - Direct MP4/WebM via HTML5 <video> with HTTP Range seeking
//   - HLS (.m3u8) via hls.js (with native fallback)
//   - DASH (.mpd) via dash.js
//   - MKV / AC3 / EAC3 / DTS / multi-audio via stream_proxy FFmpeg /probe/ & /remux/
//   - Embedded & external WebVTT subtitles via /sub-track/<token>/<idx>.vtt & <track>
//   - Zero libmpv / GTK reparenting crashes on Hyprland/Wayland; identical UI on Windows
//   - One-click fallback to external mpv when a host codec is unsupported
// Keyboard: Space/K, ←/→ (±10s), ↑/↓ (vol), M, F, S (subs), A (aspect), N/P, Esc.

import * as dashjs from 'dashjs'
import Hls from 'hls.js'
import {
  ArrowLeft,
  ExternalLink,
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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  saveWatchProgress,
  type BuiltinPlayPayload,
  type BuiltinQualityOption,
} from '../../api/moviebox'
import { formatClock } from '../types'

interface PcPlayerOverlayProps {
  payload: BuiltinPlayPayload
  onClose: () => void
  onNextEpisode?: () => void
  onPrevEpisode?: () => void
  onOpenExternal?: () => void
}

type AspectMode = 'contain' | 'cover' | 'fill'
type PlayMode = 'direct' | 'hls' | 'dash' | 'remux' | 'remux-h264'
type PopoverKind = 'audio' | 'sub' | 'speed' | 'picture' | 'quality' | null

interface ProbedTrack {
  index: number
  stream_index: number
  lang: string | null
  title: string | null
  codec: string | null
  channels: number | null
  text_supported: boolean
}

interface ProbeResponse {
  ffmpeg_available: boolean
  duration_seconds: number
  video_codec: string | null
  audio_tracks: ProbedTrack[]
  subtitle_tracks: ProbedTrack[]
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const ASPECTS: { id: AspectMode; label: string }[] = [
  { id: 'contain', label: 'Fit' },
  { id: 'cover', label: 'Zoom' },
  { id: 'fill', label: 'Stretch' },
]

function initialMode(kind: BuiltinPlayPayload['stream_kind']): PlayMode {
  if (kind === 'hls') return 'hls'
  if (kind === 'dash') return 'dash'
  if (kind === 'remux') return 'remux'
  return 'direct'
}

function buildRemuxUrl(
  base: string,
  opts: { startSecs: number; audioIdx: number; audioCodec?: string | null; h264?: boolean },
): string {
  const params = new URLSearchParams()
  if (opts.startSecs > 0.5) params.set('t', opts.startSecs.toFixed(1))
  if (opts.audioIdx > 0) params.set('a', String(opts.audioIdx))
  if (opts.audioCodec) params.set('ac', opts.audioCodec)
  if (opts.h264) params.set('v', 'h264')
  const qs = params.toString()
  return qs ? `${base}?${qs}` : base
}

function trackDisplayName(t: ProbedTrack, kind: 'Audio' | 'Subtitle'): string {
  const base = t.title?.trim() || t.lang?.toUpperCase() || `${kind} #${t.index + 1}`
  const extra = t.codec ? ` (${t.codec.toUpperCase()})` : ''
  return `${base}${extra}`
}

export function PcPlayerOverlay({
  payload,
  onClose,
  onNextEpisode,
  onPrevEpisode,
  onOpenExternal,
}: PcPlayerOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const hlsRef = useRef<Hls | null>(null)
  const dashRef = useRef<dashjs.MediaPlayerClass | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const hudTimerRef = useRef<number | null>(null)
  const lastSaveRef = useRef(0)
  const posRef = useRef(0)
  const durRef = useRef(0)
  const resumedRef = useRef(false)
  const autoRemuxTriedRef = useRef(false)

  // Active source (allows in-player quality switching)
  const [activeSource, setActiveSource] = useState(() => ({
    streamUrl: payload.stream_url,
    remuxUrl: payload.remux_url,
    probeUrl: payload.probe_url,
    subTrackBase: payload.sub_track_base,
    streamKind: payload.stream_kind,
    label: payload.quality_options?.[0]?.label ?? '',
  }))

  const [mode, setMode] = useState<PlayMode>(() => initialMode(payload.stream_kind))
  const [remuxBaseTime, setRemuxBaseTime] = useState(0)
  const [remuxNonce, setRemuxNonce] = useState(0)

  // Probed container metadata & tracks
  const [probe, setProbe] = useState<ProbeResponse | null>(null)
  const [selectedAudioIdx, setSelectedAudioIdx] = useState(0)
  const [selectedSubKey, setSelectedSubKey] = useState<string | null>(
    payload.subtitle_url ? 'ext' : null,
  )
  const [subVisible, setSubVisible] = useState(true)

  // Transport state
  const [paused, setPaused] = useState(true)
  const [buffering, setBuffering] = useState(true)
  const [currentTime, setCurrentTime] = useState(0)
  const [videoDuration, setVideoDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [aspect, setAspect] = useState<AspectMode>('contain')
  const [color, setColor] = useState({ brightness: 100, contrast: 100, saturation: 100 })
  const [scrubPos, setScrubPos] = useState<number | null>(null)

  // UI chrome
  const [controlsVisible, setControlsVisible] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [popover, setPopover] = useState<PopoverKind>(null)
  const [hud, setHud] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const popoverRef = useRef<PopoverKind>(null)
  popoverRef.current = popover

  const isRemuxMode = mode === 'remux' || mode === 'remux-h264'
  const effectiveDuration = Math.max(
    probe?.duration_seconds ?? 0,
    Number.isFinite(videoDuration) && videoDuration > 0 ? videoDuration : 0,
  )
  const effectivePosition = isRemuxMode ? remuxBaseTime + currentTime : currentTime
  const displayPos = scrubPos ?? effectivePosition
  const pct = effectiveDuration > 0 ? Math.min(100, (displayPos / effectiveDuration) * 100) : 0

  posRef.current = effectivePosition
  durRef.current = effectiveDuration

  // Reset source state when a new payload arrives (e.g. next/prev episode)
  useEffect(() => {
    resumedRef.current = false
    autoRemuxTriedRef.current = false
    setActiveSource({
      streamUrl: payload.stream_url,
      remuxUrl: payload.remux_url,
      probeUrl: payload.probe_url,
      subTrackBase: payload.sub_track_base,
      streamKind: payload.stream_kind,
      label: payload.quality_options?.[0]?.label ?? '',
    })
    setMode(initialMode(payload.stream_kind))
    setRemuxBaseTime(0)
    setRemuxNonce((n) => n + 1)
    setProbe(null)
    setSelectedAudioIdx(0)
    setSelectedSubKey(payload.subtitle_url ? 'ext' : null)
    setError(null)
    setBuffering(true)
    setCurrentTime(0)
    setVideoDuration(0)
  }, [payload.session_id, payload.stream_url, payload.remux_url, payload.probe_url, payload.sub_track_base, payload.stream_kind, payload.subtitle_url, payload.quality_options])

  // Build available WebVTT subtitle list (external + probed embedded tracks)
  const subtitleItems = useMemo(() => {
    const items: { key: string; label: string; src: string; lang: string }[] = []
    if (payload.subtitle_url) {
      items.push({
        key: 'ext',
        label: 'External Subtitles',
        src: payload.subtitle_url,
        lang: 'en',
      })
    }
    if (activeSource.subTrackBase && probe?.subtitle_tracks) {
      for (const t of probe.subtitle_tracks) {
        if (!t.text_supported) continue
        items.push({
          key: `emb-${t.index}`,
          label: trackDisplayName(t, 'Subtitle'),
          src: `${activeSource.subTrackBase}/${t.index}.vtt`,
          lang: t.lang || 'und',
        })
      }
    }
    return items
  }, [payload.subtitle_url, activeSource.subTrackBase, probe?.subtitle_tracks])

  const flashHud = useCallback((label: string) => {
    setHud(label)
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
    hudTimerRef.current = window.setTimeout(() => setHud(null), 900)
  }, [])

  const wakeControls = useCallback(() => {
    setControlsVisible(true)
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      if (!popoverRef.current) setControlsVisible(false)
    }, 3000)
  }, [])

  // Sync fullscreen button with Esc / OS fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  // Save progress on unmount
  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current)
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
  }, [payload.provider, payload.subject_id, payload.season, payload.episode, payload.title])

  // Background ffprobe for duration, multi-audio tracks, and embedded subtitles
  useEffect(() => {
    if (!activeSource.probeUrl) return
    const controller = new AbortController()
    void fetch(activeSource.probeUrl, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ProbeResponse | null) => {
        if (!data) return
        setProbe(data)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [activeSource.probeUrl])

  // Destroy any active MSE engine cleanly
  const destroyEngines = useCallback(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy()
      hlsRef.current = null
    }
    if (dashRef.current) {
      try {
        dashRef.current.reset()
      } catch {
        // ignore reset errors
      }
      dashRef.current = null
    }
  }, [])

  const trySwitchToRemux = useCallback(
    (startSecs: number, audioIdx = selectedAudioIdx, h264 = false) => {
      if (!activeSource.remuxUrl) return false
      setError(null)
      setBuffering(true)
      setRemuxBaseTime(Math.max(0, startSecs))
      setMode(h264 ? 'remux-h264' : 'remux')
      setRemuxNonce((n) => n + 1)
      return true
    },
    [activeSource.remuxUrl, selectedAudioIdx],
  )

  // Attach playback engine to <video> whenever source/mode/remuxNonce changes
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    destroyEngines()
    setError(null)
    setBuffering(true)

    const audioTrack = probe?.audio_tracks.find((t) => t.index === selectedAudioIdx)
    const startAt =
      !resumedRef.current && payload.resume_seconds > 2 ? payload.resume_seconds : remuxBaseTime

    if (mode === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 60,
        })
        hlsRef.current = hls
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad()
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError()
            } else {
              hls.destroy()
              hlsRef.current = null
              if (!autoRemuxTriedRef.current && activeSource.remuxUrl) {
                autoRemuxTriedRef.current = true
                trySwitchToRemux(posRef.current)
              } else {
                setError('HLS stream failed to play. Try another source or open in external mpv.')
              }
            }
          }
        })
        hls.loadSource(activeSource.streamUrl)
        hls.attachMedia(video)
        void video.play().catch(() => {})
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = activeSource.streamUrl
        void video.play().catch(() => {})
      } else {
        setError('HLS playback is not supported in this WebView.')
      }
    } else if (mode === 'dash') {
      try {
        const player = dashjs.MediaPlayer().create()
        dashRef.current = player
        player.initialize(video, activeSource.streamUrl, true)
        player.on(dashjs.MediaPlayer.events.ERROR, () => {
          if (!autoRemuxTriedRef.current && activeSource.remuxUrl) {
            autoRemuxTriedRef.current = true
            trySwitchToRemux(posRef.current)
          } else {
            setError('DASH stream failed to play. Try another source or open in external mpv.')
          }
        })
      } catch {
        setError('Failed to initialize DASH player. Try another source or external mpv.')
      }
    } else if (mode === 'remux' || mode === 'remux-h264') {
      if (!activeSource.remuxUrl) {
        setError('Remux endpoint unavailable for this stream.')
        return
      }
      const url = buildRemuxUrl(activeSource.remuxUrl, {
        startSecs: startAt,
        audioIdx: selectedAudioIdx,
        audioCodec: audioTrack?.codec ?? null,
        h264: mode === 'remux-h264',
      })
      if (!resumedRef.current && payload.resume_seconds > 2) {
        resumedRef.current = true
        setRemuxBaseTime(payload.resume_seconds)
      }
      video.src = url
      video.load()
      void video.play().catch(() => {})
    } else {
      video.src = activeSource.streamUrl
      video.load()
      void video.play().catch(() => {})
    }

    return () => {
      destroyEngines()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSource.streamUrl, activeSource.remuxUrl, mode, remuxNonce, selectedAudioIdx])

  // Keep native text tracks in sync with selectedSubKey & subVisible
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const tracks = video.textTracks
    for (let i = 0; i < tracks.length; i++) {
      const tr = tracks[i]
      const item = subtitleItems[i]
      if (!item) {
        tr.mode = 'disabled'
        continue
      }
      tr.mode = subVisible && selectedSubKey === item.key ? 'showing' : 'disabled'
    }
  }, [selectedSubKey, subVisible, subtitleItems])

  // Sync volume/mute/speed to <video>
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.volume = Math.max(0, Math.min(1, volume))
    video.muted = muted
    video.playbackRate = speed
  }, [volume, muted, speed])

  const seekTo = useCallback(
    (targetSecs: number) => {
      const clamped = Math.max(0, effectiveDuration > 0 ? Math.min(effectiveDuration, targetSecs) : targetSecs)
      const video = videoRef.current
      if (!video) return
      if (isRemuxMode) {
        trySwitchToRemux(clamped, selectedAudioIdx, mode === 'remux-h264')
      } else {
        try {
          video.currentTime = clamped
          setCurrentTime(clamped)
        } catch {
          // ignore invalid seek while loading
        }
      }
    },
    [effectiveDuration, isRemuxMode, mode, selectedAudioIdx, trySwitchToRemux],
  )

  const togglePlayPause = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      void video.play().catch(() => {})
      flashHud('Playing')
    } else {
      video.pause()
      flashHud('Paused')
    }
  }, [flashHud])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else {
      void document.documentElement.requestFullscreen().catch(() => {})
    }
  }, [])

  const cycleAspect = useCallback(() => {
    setAspect((cur) => {
      const idx = ASPECTS.findIndex((a) => a.id === cur)
      const next = ASPECTS[(idx + 1) % ASPECTS.length]
      flashHud(`Aspect: ${next.label}`)
      return next.id
    })
  }, [flashHud])

  const closePlayer = useCallback(() => {
    destroyEngines()
    const video = videoRef.current
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    }
    onClose()
  }, [destroyEngines, onClose])

  const switchQuality = (opt: BuiltinQualityOption) => {
    autoRemuxTriedRef.current = false
    setActiveSource({
      streamUrl: opt.streamUrl,
      remuxUrl: opt.remuxUrl,
      probeUrl: opt.probeUrl,
      subTrackBase: opt.subTrackBase,
      streamKind: opt.streamKind,
      label: opt.label,
    })
    setMode(initialMode(opt.streamKind))
    setRemuxBaseTime(posRef.current)
    setRemuxNonce((n) => n + 1)
    setPopover(null)
    flashHud(opt.label)
  }

  // Stable keyboard shortcuts via refs
  const handlersRef = useRef({
    togglePlayPause,
    seekTo,
    toggleFullscreen,
    cycleAspect,
    closePlayer,
    onNextEpisode,
    onPrevEpisode,
    volume,
    muted,
    subVisible,
  })
  handlersRef.current = {
    togglePlayPause,
    seekTo,
    toggleFullscreen,
    cycleAspect,
    closePlayer,
    onNextEpisode,
    onPrevEpisode,
    volume,
    muted,
    subVisible,
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const h = handlersRef.current
      wakeControls()
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault()
        h.togglePlayPause()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        h.seekTo(posRef.current + 10)
        flashHud('+10s')
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        h.seekTo(posRef.current - 10)
        flashHud('-10s')
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        const next = Math.min(1, Number((h.volume + 0.05).toFixed(2)))
        setVolume(next)
        setMuted(false)
        flashHud(`Volume ${Math.round(next * 100)}%`)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        const next = Math.max(0, Number((h.volume - 0.05).toFixed(2)))
        setVolume(next)
        flashHud(`Volume ${Math.round(next * 100)}%`)
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => {
          flashHud(!m ? 'Muted' : 'Unmuted')
          return !m
        })
      } else if (e.key.toLowerCase() === 'f') {
        h.toggleFullscreen()
      } else if (e.key.toLowerCase() === 'a') {
        h.cycleAspect()
      } else if (e.key.toLowerCase() === 's') {
        setSubVisible((v) => {
          flashHud(!v ? 'Subtitles On' : 'Subtitles Off')
          return !v
        })
      } else if (e.key.toLowerCase() === 'n' && h.onNextEpisode) {
        h.onNextEpisode()
      } else if (e.key.toLowerCase() === 'p' && h.onPrevEpisode) {
        h.onPrevEpisode()
      } else if (e.key === 'Escape') {
        if (popoverRef.current) setPopover(null)
        else if (document.fullscreenElement) void document.exitFullscreen()
        else h.closePlayer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [wakeControls, flashHud])

  const modeBadge =
    mode === 'hls'
      ? 'HLS'
      : mode === 'dash'
        ? 'DASH'
        : mode === 'remux'
          ? 'Remux'
          : mode === 'remux-h264'
            ? 'H.264'
            : 'Direct'

  return (
    <div
      data-builtin-player="true"
      onMouseMove={wakeControls}
      onClick={() => {
        if (popover) setPopover(null)
        else togglePlayPause()
        wakeControls()
      }}
      onDoubleClick={toggleFullscreen}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-between select-none overflow-hidden"
    >
      {/* Pure DOM Video Surface */}
      <video
        ref={videoRef}
        playsInline
        crossOrigin="anonymous"
        className="absolute inset-0 w-full h-full bg-black"
        style={{
          objectFit: aspect,
          filter: `brightness(${color.brightness}%) contrast(${color.contrast}%) saturate(${color.saturation}%)`,
        }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget
          if (Number.isFinite(v.duration) && v.duration > 0) {
            setVideoDuration(v.duration)
          }
          if (!isRemuxMode && !resumedRef.current && payload.resume_seconds > 2) {
            resumedRef.current = true
            try {
              v.currentTime = payload.resume_seconds
            } catch {
              // ignore
            }
          }
          setBuffering(false)
        }}
        onPlay={() => {
          setPaused(false)
          setBuffering(false)
        }}
        onPause={() => setPaused(true)}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => {
          setBuffering(false)
          setError(null)
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime
          setCurrentTime(t)
          const totalPos = isRemuxMode ? remuxBaseTime + t : t
          const now = Date.now()
          if (
            payload.subject_id &&
            effectiveDuration > 0 &&
            now - lastSaveRef.current > 5000
          ) {
            lastSaveRef.current = now
            void saveWatchProgress(
              payload.provider,
              payload.subject_id,
              payload.season,
              payload.episode,
              Math.floor(totalPos),
              Math.floor(effectiveDuration),
              payload.title,
            ).catch(() => {})
          }
        }}
        onEnded={() => {
          setPaused(true)
          if (payload.auto_next && onNextEpisode) {
            onNextEpisode()
          }
        }}
        onError={() => {
          if (mode === 'direct' && !autoRemuxTriedRef.current && activeSource.remuxUrl) {
            autoRemuxTriedRef.current = true
            flashHud('Switching to FFmpeg remux…')
            trySwitchToRemux(posRef.current)
            return
          }
          setBuffering(false)
          setError(
            mode === 'remux'
              ? 'This video codec could not play natively. Try H.264 transcode or open in external mpv.'
              : 'Playback failed (codec or source unsupported in WebView). Try Remux or open in external mpv.',
          )
        }}
      >
        {subtitleItems.map((sub) => (
          <track
            key={sub.key}
            kind="subtitles"
            src={sub.src}
            srcLang={sub.lang}
            label={sub.label}
            default={subVisible && selectedSubKey === sub.key}
          />
        ))}
      </video>

      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 px-6 py-4 bg-gradient-to-b from-black/85 to-transparent flex items-center justify-between gap-4 transition-[opacity,transform] ${
          controlsVisible || error
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-1.5 pointer-events-none'
        }`}
        style={{
          transitionDuration: controlsVisible || error ? 'var(--duration-fast)' : 'var(--duration-quick)',
          transitionTimingFunction: 'var(--ease-smooth-out)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={closePlayer}
            className="w-10 h-10 rounded-full bg-[#0e1016]/85 hover:bg-[#1b1f2b] border border-[var(--pc-border-strong)] flex items-center justify-center text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            title="Close player (Esc)"
            aria-label="Close player"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="text-base font-semibold text-white truncate">
              {payload.display_title || payload.title}
            </p>
            <p className="text-xs text-zinc-400 flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono uppercase tracking-wider text-zinc-200">
                {modeBadge}
              </span>
              {activeSource.label && <span>{activeSource.label}</span>}
              <span className="hidden sm:inline">Space/Arrows/F/M/S/A</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {buffering && !error && (
            <span className="px-3 py-1 rounded-full bg-[#0e1016]/85 border border-[var(--pc-border)] text-xs text-zinc-200">
              Buffering…
            </span>
          )}
          {onOpenExternal && (
            <button
              type="button"
              onClick={() => {
                closePlayer()
                onOpenExternal()
              }}
              className="h-9 px-3.5 rounded-full bg-[#0e1016]/85 hover:bg-[#1b1f2b] border border-[var(--pc-border-strong)] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              title="Open this stream in external mpv"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              External mpv
            </button>
          )}
        </div>
      </div>

      {/* Center HUD / Error Card */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 flex flex-col items-center justify-center gap-3 px-6 pointer-events-none"
      >
        {error && (
          <div className="pointer-events-auto p-4 rounded-2xl bg-[#140d11]/96 border border-rose-400/35 max-w-md text-center space-y-3 shadow-2xl">
            <p className="text-xs font-medium text-rose-100 leading-relaxed">{error}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {activeSource.remuxUrl && mode !== 'remux-h264' && (
                <button
                  type="button"
                  onClick={() => trySwitchToRemux(posRef.current, selectedAudioIdx, mode === 'remux')}
                  className="h-8 px-3.5 rounded-full bg-white text-[#07080b] text-xs font-semibold hover:bg-zinc-200 transition-colors"
                >
                  {mode === 'remux' ? 'Retry with H.264' : 'Retry with Remux'}
                </button>
              )}
              {onOpenExternal && (
                <button
                  type="button"
                  onClick={() => {
                    closePlayer()
                    onOpenExternal()
                  }}
                  className="h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in external mpv
                </button>
              )}
            </div>
          </div>
        )}
        {hud && !error && (
          <div className="px-4 py-2 rounded-full bg-[#0e1016]/92 border border-[var(--pc-border-strong)] text-sm font-medium text-white shadow-lg">
            {hud}
          </div>
        )}
      </div>

      {/* Bottom Transport Dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 px-6 pb-5 pt-8 bg-gradient-to-t from-black/92 via-black/55 to-transparent space-y-3 transition-[opacity,transform] ${
          controlsVisible || error
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-1.5 pointer-events-none'
        }`}
        style={{
          transitionDuration: controlsVisible || error ? 'var(--duration-fast)' : 'var(--duration-quick)',
          transitionTimingFunction: 'var(--ease-smooth-out)',
        }}
      >
        {/* Popovers */}
        {popover && (
          <div
            data-origin="bottom-right"
            className="t-dropdown is-open pc-modal-enter absolute right-6 bottom-24 w-72 max-h-72 overflow-y-auto rounded-2xl bg-[#0e1016]/96 border border-[var(--pc-border-strong)] p-3 space-y-2 shadow-2xl"
          >
            {popover === 'speed' &&
              SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSpeed(s)
                    flashHud(`${s}×`)
                    setPopover(null)
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                    Math.abs(speed - s) < 0.05
                      ? 'bg-white text-[#07080b] font-semibold'
                      : 'text-zinc-200 hover:bg-white/10'
                  }`}
                >
                  {s}×
                </button>
              ))}

            {popover === 'quality' &&
              payload.quality_options.map((opt) => (
                <button
                  key={`${opt.label}-${opt.streamUrl}`}
                  type="button"
                  onClick={() => switchQuality(opt)}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs truncate transition-colors ${
                    activeSource.streamUrl === opt.streamUrl
                      ? 'bg-white text-[#07080b] font-semibold'
                      : 'text-zinc-200 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}

            {popover === 'picture' && (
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
                          flashHud(`Aspect: ${a.label}`)
                        }}
                        className={`h-8 rounded-lg text-xs font-medium transition-colors ${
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
                      <span className="font-mono tabular-nums">{color[key]}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={150}
                      value={color[key]}
                      onChange={(e) => setColor((c) => ({ ...c, [key]: Number(e.target.value) }))}
                      className="w-full h-1 accent-white cursor-pointer"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => setColor({ brightness: 100, contrast: 100, saturation: 100 })}
                  className="w-full h-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset picture
                </button>
              </div>
            )}

            {popover === 'audio' &&
              (probe?.audio_tracks?.length ? (
                probe.audio_tracks.map((t) => (
                  <button
                    key={t.index}
                    type="button"
                    onClick={() => {
                      setSelectedAudioIdx(t.index)
                      setPopover(null)
                      if (activeSource.remuxUrl) {
                        flashHud(trackDisplayName(t, 'Audio'))
                        trySwitchToRemux(posRef.current, t.index, mode === 'remux-h264')
                      }
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs truncate transition-colors ${
                      selectedAudioIdx === t.index
                        ? 'bg-white text-[#07080b] font-semibold'
                        : 'text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    {trackDisplayName(t, 'Audio')}
                  </button>
                ))
              ) : (
                <p className="p-3 text-xs text-zinc-400">Default audio track active.</p>
              ))}

            {popover === 'sub' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSubVisible(false)
                    setSelectedSubKey(null)
                    setPopover(null)
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                    !subVisible || !selectedSubKey
                      ? 'bg-white text-[#07080b] font-semibold'
                      : 'text-zinc-200 hover:bg-white/10'
                  }`}
                >
                  Off
                </button>
                {subtitleItems.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => {
                      setSelectedSubKey(s.key)
                      setSubVisible(true)
                      setPopover(null)
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs truncate transition-colors ${
                      subVisible && selectedSubKey === s.key
                        ? 'bg-white text-[#07080b] font-semibold'
                        : 'text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
                {subtitleItems.length === 0 && (
                  <p className="px-3 py-2 text-xs text-zinc-500">No subtitles available.</p>
                )}
              </>
            )}
          </div>
        )}

        {/* Seek Bar */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-zinc-300 w-12 tabular-nums">
            {formatClock(displayPos)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, effectiveDuration)}
            step={0.5}
            value={Math.min(displayPos, Math.max(1, effectiveDuration))}
            onChange={(e) => {
              const v = Number(e.target.value)
              setScrubPos(v)
              if (!isRemuxMode) seekTo(v)
            }}
            onPointerUp={() => {
              if (scrubPos !== null && isRemuxMode) seekTo(scrubPos)
              setScrubPos(null)
            }}
            onMouseUp={() => {
              if (scrubPos !== null && isRemuxMode) seekTo(scrubPos)
              setScrubPos(null)
            }}
            onKeyUp={() => {
              if (scrubPos !== null && isRemuxMode) seekTo(scrubPos)
              setScrubPos(null)
            }}
            onBlur={() => setScrubPos(null)}
            aria-label="Seek position"
            className="flex-1 h-1.5 accent-white cursor-pointer rounded-full"
            style={{
              background: `linear-gradient(to right, #ffffff ${pct}%, rgba(255,255,255,0.22) ${pct}%)`,
            }}
          />
          <span className="text-xs font-mono text-zinc-400 w-12 text-right tabular-nums">
            {effectiveDuration > 0 ? formatClock(effectiveDuration) : '--:--'}
          </span>
        </div>

        {/* Transport Buttons */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {onPrevEpisode && (
              <button
                type="button"
                onClick={onPrevEpisode}
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                title="Previous episode (P)"
                aria-label="Previous episode"
              >
                <SkipBack className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={togglePlayPause}
              className="w-11 h-11 rounded-full bg-white text-[#07080b] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              title="Play/Pause (Space)"
              aria-label={paused ? 'Play' : 'Pause'}
            >
              {paused ? (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              ) : (
                <Pause className="w-5 h-5 fill-current" />
              )}
            </button>
            {onNextEpisode && (
              <button
                type="button"
                onClick={onNextEpisode}
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                title="Next episode (N)"
                aria-label="Next episode"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            )}

            {/* Volume */}
            <div className="flex items-center gap-2 ml-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                title="Mute (M)"
                aria-label={muted ? 'Unmute' : 'Mute'}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : Math.round(volume * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100
                  setVolume(v)
                  if (v > 0 && muted) setMuted(false)
                }}
                aria-label="Volume"
                className="w-20 h-1 accent-white cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {payload.quality_options?.length > 1 && (
              <button
                type="button"
                onClick={() => setPopover((m) => (m === 'quality' ? null : 'quality'))}
                className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                {activeSource.label || 'Quality'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPopover((m) => (m === 'picture' ? null : 'picture'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              title="Picture & Aspect (A)"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Picture
            </button>
            <button
              type="button"
              onClick={() => setPopover((m) => (m === 'speed' ? null : 'speed'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {speed.toFixed(2).replace(/\.00$/, '')}×
            </button>
            <button
              type="button"
              onClick={() => setPopover((m) => (m === 'audio' ? null : 'audio'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              Audio
            </button>
            <button
              type="button"
              onClick={() => setPopover((m) => (m === 'sub' ? null : 'sub'))}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Subtitles className="w-3.5 h-3.5" />
              Subs
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              title="Fullscreen (F)"
              aria-label="Toggle fullscreen"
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
