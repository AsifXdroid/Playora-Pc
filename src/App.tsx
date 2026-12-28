// Playora PC — Dedicated Windows & Linux Desktop App
// Features:
//   - Slim collapsible left sidebar + Ctrl+K global search modal
//   - Unified inbuilt mpv player (Linux GLArea overlay / Windows d3d11va IPC)
//   - Full-bleed widescreen Home hero, multi-column Browse, two-column Detail
//   - Auto-preloaded streams with siblingIds + provider-switch events + Torrent pill

import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearHistory,
  deleteDownload,
  deleteLocalFile,
  findAlternatives,
  getAddons,
  getDownloadedLibrary,
  getDownloads,
  getEpisodeStreams,
  getFavorites,
  getHistory,
  getMediaDetails,
  getMergedBrowseCatalog,
  getPlayerPrefs,
  getSettings,
  getSourceHealth,
  getTorrentStreamStatus,
  installAddonPreset,
  isTauriRuntime,
  openInFolder,
  pauseDownload,
  playMedia,
  removeAddon,
  removeHistoryItem,
  retryDownload,
  savePlayerPrefs,
  saveSettings,
  searchMedia,
  startDownload,
  startTorrentStream,
  stopTorrentStream,
  toggleFavorite,
  type BuiltinPlayPayload,
  type CatalogItem,
  type Episode,
  type FavoriteItem,
  type LocalMediaFile,
  type MediaDetails,
  type PlayerPrefs,
  type ProviderKind,
  type Release,
  type SourceHealthSnapshot,
  type StreamsResponse,
  type SwitchCandidate,
  type UiAddon,
  type UiDownloadItem,
  type UiHistoryItem,
  type UiSettings,
} from './api/moviebox'
import {
  TorrentFloatingPill,
  torrentProgressStore,
} from './components/TorrentStatusWidgets'
import { CommandSearchModal } from './pc/components/CommandSearchModal'
import { PcPlayerOverlay } from './pc/components/PcPlayerOverlay'
import { Sidebar } from './pc/components/Sidebar'
import { BrowseScreen } from './pc/screens/BrowseScreen'
import { DetailScreen } from './pc/screens/DetailScreen'
import { HomeScreen } from './pc/screens/HomeScreen'
import { DownloadsScreen, LibraryScreen } from './pc/screens/LibraryAndDownloads'
import { SettingsScreen } from './pc/screens/SettingsScreen'
import {
  bestRelease as pickBestRelease,
  isDownloadableRelease,
  withoutPreviews,
} from './pc/smartPick'
import {
  PC_ANIME_SNAPSHOT_KEY,
  PC_BROWSE_SNAPSHOT_KEY,
  SNAPSHOT_MAX_AGE_MS,
  isActiveDownloadStatus,
  isMagnetUrl,
  isSeriesMedia,
  releaseBestUrl,
  type BrowseFilter,
  type LibrarySubTab,
  type PcTab,
} from './pc/types'

function loadSnapshot(key: string): CatalogItem[] {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as { at?: unknown; items?: unknown }
    if (typeof parsed.at !== 'number' || Date.now() - parsed.at > SNAPSHOT_MAX_AGE_MS) return []
    if (!Array.isArray(parsed.items)) return []
    return parsed.items.filter(
      (i): i is CatalogItem => Boolean(i && typeof i === 'object' && (i as CatalogItem).id?.value),
    )
  } catch {
    return []
  }
}

function saveSnapshot(key: string, items: CatalogItem[]) {
  try {
    if (items.length === 0) return
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), items: items.slice(0, 60) }))
  } catch {
    // ignore quota errors
  }
}

function dedupe(items: CatalogItem[]): CatalogItem[] {
  const seen = new Set<string>()
  const out: CatalogItem[] = []
  for (const item of items) {
    const key = `${item.id.provider}:${item.id.value}`
    if (!seen.has(key)) {
      seen.add(key)
      out.push(item)
    }
  }
  return out
}

export default function App() {
  const inTauri = isTauriRuntime()

  // Shell state
  const [tab, setTab] = useState<PcTab>('home')
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>('favorites')
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('playora.pc.sidebar_expanded_v1') === 'true'
    } catch {
      return false
    }
  })
  const toggleSidebar = useCallback(() => {
    setSidebarExpanded((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('playora.pc.sidebar_expanded_v1', String(next))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }, [])
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<CatalogItem[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const searchSeqRef = useRef(0)
  const mainScrollRef = useRef<HTMLDivElement | null>(null)

  // Toast (Transitions.dev .t-toast: 350ms open / 250ms close)
  const [toast, setToast] = useState<string | null>(null)
  const [toastOpen, setToastOpen] = useState(false)
  const toastTimerRef = useRef<number | null>(null)
  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setToastOpen(true)
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToastOpen(false), 2800)
  }, [])
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  // Catalog
  const [browseItems, setBrowseItems] = useState<CatalogItem[]>(() => loadSnapshot(PC_BROWSE_SNAPSHOT_KEY))
  const [animeItems, setAnimeItems] = useState<CatalogItem[]>(() => loadSnapshot(PC_ANIME_SNAPSHOT_KEY))
  const [browseFilter, setBrowseFilter] = useState<BrowseFilter>('all')
  const [browsePage, setBrowsePage] = useState(1)
  const [animePage, setAnimePage] = useState(1)
  const [browseLoading, setBrowseLoading] = useState(false)
  const [browseLoadingMore, setBrowseLoadingMore] = useState(false)
  const [browseHasMore, setBrowseHasMore] = useState(true)
  const [browseNotice, setBrowseNotice] = useState<string | null>(null)
  const browseInitRef = useRef(false)
  const animeInitRef = useRef(false)

  // Library / Settings
  const [favorites, setFavorites] = useState<FavoriteItem[]>([])
  const [history, setHistory] = useState<UiHistoryItem[]>([])
  const [downloads, setDownloads] = useState<UiDownloadItem[]>([])
  const [localFiles, setLocalFiles] = useState<LocalMediaFile[]>([])
  const [settings, setSettings] = useState<UiSettings | null>(null)
  const [playerPrefs, setPlayerPrefs] = useState<PlayerPrefs | null>(null)
  const [addons, setAddons] = useState<UiAddon[]>([])
  const [sourceHealth, setSourceHealth] = useState<SourceHealthSnapshot[]>([])

  // Active Detail
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null)
  const [details, setDetails] = useState<MediaDetails | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [selectedSeason, setSelectedSeason] = useState(1)
  const [selectedEpisode, setSelectedEpisode] = useState(1)
  const [streams, setStreams] = useState<StreamsResponse | null>(null)
  const [streamsLoading, setStreamsLoading] = useState(false)
  const [streamsError, setStreamsError] = useState<string | null>(null)
  const [switchNote, setSwitchNote] = useState<string | null>(null)
  const [alternatives, setAlternatives] = useState<SwitchCandidate[]>([])
  const [alternativesLoading, setAlternativesLoading] = useState(false)
  const [selectedSubtitleUrl, setSelectedSubtitleUrl] = useState<string | null>(null)

  // Active inbuilt PC player session (Linux libmpv or Windows mpv_win)
  const [playerPayload, setPlayerPayload] = useState<BuiltinPlayPayload | null>(null)

  // Background torrent state
  const [bgTorrent, setBgTorrent] = useState<{
    title: string
    ready: boolean
    streamUrl: string | null
    subtitleUrl: string | null
    provider: string
    subjectId: string
    coverUrl: string | null
    mediaType: string
    year: string | null
    season: number
    episode: number
    resumeSeconds: number | null
  } | null>(null)

  const detailSeqRef = useRef(0)
  const streamSeqRef = useRef(0)
  const prefetchMapRef = useRef<Map<string, Promise<MediaDetails>>>(new Map())
  const prefetchTimerRef = useRef<number | null>(null)
  const loadStreamsRef = useRef<
    ((
      itemOverride?: CatalogItem,
      detailsOverride?: MediaDetails | null,
      seasonOverride?: number,
      episodeOverride?: number,
    ) => Promise<StreamsResponse | null>) | null
  >(null)

  // Hydrate backend
  const refreshLibrary = useCallback(async () => {
    if (!inTauri) return
    const [favs, hist, dls, locals] = await Promise.all([
      getFavorites().catch(() => [] as FavoriteItem[]),
      getHistory().catch(() => [] as UiHistoryItem[]),
      getDownloads().catch(() => [] as UiDownloadItem[]),
      getDownloadedLibrary().catch(() => [] as LocalMediaFile[]),
    ])
    setFavorites(favs)
    setHistory(hist)
    setDownloads(dls)
    setLocalFiles(locals)
  }, [inTauri])

  useEffect(() => {
    if (!inTauri) return
    void refreshLibrary()
    void getSettings().then(setSettings).catch(() => {})
    void getPlayerPrefs().then(setPlayerPrefs).catch(() => {})
    void getAddons().then(setAddons).catch(() => {})
    void getSourceHealth().then(setSourceHealth).catch(() => {})
  }, [inTauri, refreshLibrary])

  // Listen to backend inbuilt player & provider-switch events
  useEffect(() => {
    if (!inTauri) return
    const unlisteners: (() => void)[] = []
    void listen<BuiltinPlayPayload>('playora://builtin-play', (ev) => {
      setPlayerPayload(ev.payload)
    }).then((fn) => unlisteners.push(fn))
    void listen<{ from: string; to: string }>('provider-switched', (ev) => {
      setSwitchNote(`Switched ${ev.payload.from} → ${ev.payload.to}`)
    }).then((fn) => unlisteners.push(fn))
    void listen<string>('provider-switch-progress', (ev) => {
      setSwitchNote(`Checking ${ev.payload}…`)
    }).then((fn) => unlisteners.push(fn))
    return () => {
      for (const u of unlisteners) u()
    }
  }, [inTauri])

  // Ctrl+K / Cmd+K global search & Ctrl+B / Cmd+B sidebar toggle shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((v) => !v)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleSidebar])

  // Load Browse catalog (cache-first via playora-core)
  const loadBrowse = useCallback(
    async (page: number, anime: boolean, append: boolean) => {
      if (!inTauri) return
      if (append) setBrowseLoadingMore(true)
      else setBrowseLoading(true)
      setBrowseNotice(null)
      try {
        const fetched = await getMergedBrowseCatalog(page, anime)
        if (anime) {
          setAnimeItems((prev) => {
            const next = append ? dedupe([...prev, ...fetched]) : fetched
            if (page === 1) saveSnapshot(PC_ANIME_SNAPSHOT_KEY, next)
            return next
          })
          setAnimePage(page)
        } else {
          setBrowseItems((prev) => {
            const next = append ? dedupe([...prev, ...fetched]) : fetched
            if (page === 1) saveSnapshot(PC_BROWSE_SNAPSHOT_KEY, next)
            return next
          })
          setBrowsePage(page)
        }
        setBrowseHasMore(fetched.length > 0)
      } catch (e) {
        setBrowseNotice(String(e))
      } finally {
        setBrowseLoading(false)
        setBrowseLoadingMore(false)
      }
    },
    [inTauri],
  )

  useEffect(() => {
    if (!inTauri || browseInitRef.current) return
    browseInitRef.current = true
    void loadBrowse(1, false, false)
  }, [inTauri, loadBrowse])

  useEffect(() => {
    if (!inTauri || browseFilter !== 'anime' || animeInitRef.current) return
    animeInitRef.current = true
    void loadBrowse(1, true, false)
  }, [inTauri, browseFilter, loadBrowse])

  // Debounced Ctrl+K search
  useEffect(() => {
    const q = searchQuery.trim()
    if (!q) {
      setSearchResults([])
      setSearchError(null)
      setSearching(false)
      return
    }
    if (!inTauri) return
    const seq = ++searchSeqRef.current
    setSearching(true)
    setSearchError(null)
    const timer = window.setTimeout(() => {
      searchMedia(q)
        .then((res) => {
          if (seq === searchSeqRef.current) setSearchResults(res)
        })
        .catch((e) => {
          if (seq === searchSeqRef.current) setSearchError(String(e))
        })
        .finally(() => {
          if (seq === searchSeqRef.current) setSearching(false)
        })
    }, 240)
    return () => window.clearTimeout(timer)
  }, [searchQuery, inTauri])

  // Poll downloads while Downloads screen is visible
  useEffect(() => {
    if (!inTauri || tab !== 'downloads') return
    const id = window.setInterval(() => {
      void getDownloads().then(setDownloads).catch(() => {})
    }, 2000)
    return () => window.clearInterval(id)
  }, [inTauri, tab])

  // Poll live torrent status & elapsed timer while searching/buffering in background
  useEffect(() => {
    if (!inTauri || !bgTorrent || bgTorrent.ready) return
    const startedAt = Date.now()
    torrentProgressStore.setElapsed(0)
    const elapsedId = window.setInterval(() => {
      torrentProgressStore.setElapsed(Math.floor((Date.now() - startedAt) / 1000))
    }, 1000)
    const statusId = window.setInterval(() => {
      void getTorrentStreamStatus()
        .then((st) => torrentProgressStore.setStatus(st))
        .catch(() => {})
    }, 1200)
    return () => {
      window.clearInterval(elapsedId)
      window.clearInterval(statusId)
    }
  }, [inTauri, bgTorrent?.ready, bgTorrent?.subjectId, bgTorrent?.season, bgTorrent?.episode])

  // Hover prefetch
  const handlePrefetch = useCallback(
    (item: CatalogItem) => {
      if (!inTauri) return
      if (prefetchTimerRef.current !== null) window.clearTimeout(prefetchTimerRef.current)
      prefetchTimerRef.current = window.setTimeout(() => {
        prefetchTimerRef.current = null
        const key = `${item.id.provider}:${item.id.value}`
        if (!prefetchMapRef.current.has(key)) {
          const p = getMediaDetails(item.id.provider, item.id.value)
          p.catch(() => prefetchMapRef.current.delete(key))
          prefetchMapRef.current.set(key, p)
        }
      }, 120)
    },
    [inTauri],
  )

  const handleCancelPrefetch = useCallback(() => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current)
      prefetchTimerRef.current = null
    }
  }, [])

  // Fetch streams + alternatives immediately (including dubs siblingIds!)
  const loadStreams = useCallback(
    async (
      itemOverride?: CatalogItem,
      detailsOverride?: MediaDetails | null,
      seasonOverride?: number,
      episodeOverride?: number,
    ): Promise<StreamsResponse | null> => {
      const target = itemOverride ?? selectedItem
      const det = detailsOverride !== undefined ? detailsOverride : details
      if (!target || !inTauri) return null
      const se = seasonOverride ?? selectedSeason
      const ep = episodeOverride ?? selectedEpisode
      const seq = ++streamSeqRef.current
      setStreamsLoading(true)
      setStreamsError(null)
      setSwitchNote(null)
      try {
        const siblings = det?.dubs?.map((x) => x.subject_id) ?? []
        const res = await getEpisodeStreams(
          det?.id.provider ?? target.id.provider,
          det?.id.value ?? target.id.value,
          se,
          ep,
          siblings,
          {
            title: det?.title ?? target.title,
            year: det?.year ?? target.year,
            mediaType: det?.media_type ?? target.media_type,
            autoSwitch: settings?.auto_switch ?? true,
          },
        )
        if (seq !== streamSeqRef.current) return null
        setStreams(res)
        setSwitchNote(null)
        if (res.subtitles.length > 0 && !selectedSubtitleUrl) {
          setSelectedSubtitleUrl(res.subtitles[0].url)
        }
        setAlternativesLoading(true)
        findAlternatives(
          det?.title ?? target.title,
          det?.year ?? target.year,
          det?.media_type ?? target.media_type,
          se,
          ep,
        )
          .then((alts) => {
            if (seq === streamSeqRef.current) setAlternatives(alts)
          })
          .catch(() => {})
          .finally(() => {
            if (seq === streamSeqRef.current) setAlternativesLoading(false)
          })
        return res
      } catch (e) {
        if (seq === streamSeqRef.current) setStreamsError(String(e))
        return null
      } finally {
        if (seq === streamSeqRef.current) setStreamsLoading(false)
      }
    },
    [selectedItem, details, selectedSeason, selectedEpisode, settings?.auto_switch, selectedSubtitleUrl, inTauri],
  )
  loadStreamsRef.current = loadStreams

  // Open Detail (consumes hover prefetch, auto-loads streams immediately)
  const openDetail = useCallback(
    async (item: CatalogItem, initialSeason?: number, initialEpisode?: number) => {
      const seq = ++detailSeqRef.current
      setSelectedItem(item)
      setDetails(null)
      setStreams(null)
      setStreamsError(null)
      setSwitchNote(null)
      setAlternatives([])
      setSelectedSubtitleUrl(null)
      setSelectedSeason(initialSeason ?? 1)
      setSelectedEpisode(initialEpisode ?? 1)
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0

      if (!inTauri) return
      setDetailsLoading(true)
      try {
        const key = `${item.id.provider}:${item.id.value}`
        const prefetched = prefetchMapRef.current.get(key)
        prefetchMapRef.current.delete(key)
        const d = await (prefetched ?? getMediaDetails(item.id.provider, item.id.value))
        if (seq !== detailSeqRef.current) return
        setDetails(d)
        const isSeries = d.media_type === 'series' || d.media_type === 'anime' || d.seasons.length > 0
        if (isSeries) {
          const se =
            initialSeason !== undefined && d.seasons.some((s) => s.number === initialSeason)
              ? initialSeason
              : (d.seasons[0]?.number ?? 1)
          const seasonObj = d.seasons.find((s) => s.number === se) ?? d.seasons[0]
          const ep =
            initialEpisode !== undefined &&
            seasonObj?.episodes.some((e) => e.number === initialEpisode)
              ? initialEpisode
              : (seasonObj?.episodes[0]?.number ?? 1)
          setSelectedSeason(se)
          setSelectedEpisode(ep)
          void loadStreamsRef.current?.(item, d, se, ep)
        } else {
          setSelectedSeason(0)
          setSelectedEpisode(0)
          void loadStreamsRef.current?.(item, d, 0, 0)
        }
      } catch (e) {
        if (seq === detailSeqRef.current) showToast(`Failed to load details: ${e}`)
      } finally {
        if (seq === detailSeqRef.current) setDetailsLoading(false)
      }
    },
    [inTauri, showToast],
  )

  // Play handler (inbuilt mpv or external mpv/VLC + background torrent)
  const handlePlay = useCallback(
    async (
      pickedRelease?: Release,
      playerOverride?: string,
      epOverride?: { season: number; episode: number; streams?: StreamsResponse | null },
    ) => {
      if (!selectedItem || !inTauri) return
      let activeStreams = epOverride?.streams ?? streams
      const pickFrom = (list: Release[]) =>
        pickBestRelease(withoutPreviews(list), {
          hasCaptions: (activeStreams?.subtitles?.length ?? 0) > 0,
        }) ?? undefined
      let release = pickedRelease ?? (activeStreams ? pickFrom(activeStreams.releases) : undefined)
      if (!release) {
        activeStreams = await loadStreams(
          selectedItem,
          details,
          epOverride?.season,
          epOverride?.episode,
        )
        release = activeStreams ? pickFrom(activeStreams.releases) : undefined
      }
      if (!release) {
        showToast('No playable stream found')
        return
      }
      const rawUrl = releaseBestUrl(release)
      const isSeries = isSeriesMedia(details, selectedItem)
      const se = isSeries ? Math.max(1, epOverride?.season ?? selectedSeason) : 0
      const ep = isSeries ? Math.max(1, epOverride?.episode ?? selectedEpisode) : 0
      const activeSubjectId = details?.id.value ?? selectedItem.id.value
      const hist = history.find(
        (h) => h.subject_id === activeSubjectId && h.season === se && h.episode === ep,
      )
      const targetPlayer = playerOverride ?? settings?.default_player ?? 'builtin'

      if (isMagnetUrl(rawUrl) && rawUrl) {
        const tTitle = details?.title ?? selectedItem.title
        const tProvider = activeStreams?.served_by ?? release.provider
        const tSubjectId = activeStreams?.served_id ?? details?.id.value ?? selectedItem.id.value
        setBgTorrent({
          title: tTitle,
          ready: false,
          streamUrl: null,
          subtitleUrl: selectedSubtitleUrl,
          provider: tProvider,
          subjectId: tSubjectId,
          coverUrl: details?.poster_url ?? selectedItem.poster_url,
          mediaType: details?.media_type ?? selectedItem.media_type,
          year: details?.year ?? selectedItem.year,
          season: se,
          episode: ep,
          resumeSeconds: hist?.progress_seconds ?? null,
        })
        showToast('Finding peers in background…')
        void startTorrentStream(rawUrl, {
          fileIdx: release.file_idx ?? null,
          season: se || null,
          episode: ep || null,
          resumeSeconds: hist?.progress_seconds ?? null,
        })
          .then((info) => {
            setBgTorrent((cur) =>
              cur
                ? {
                    ...cur,
                    ready: true,
                    streamUrl: info.stream_url,
                    subtitleUrl: cur.subtitleUrl ?? info.subtitle_url,
                  }
                : cur,
            )
            showToast('Torrent ready — click Play')
          })
          .catch((err) => {
            setBgTorrent(null)
            torrentProgressStore.setStatus(null)
            showToast(String(err))
          })
        return
      }

      try {
        await playMedia({
          player: targetPlayer,
          provider: activeStreams?.served_by ?? release.provider,
          subject_id: activeStreams?.served_id ?? details?.id.value ?? selectedItem.id.value,
          title: details?.title ?? selectedItem.title,
          cover_url: details?.poster_url ?? selectedItem.poster_url,
          media_type: details?.media_type ?? selectedItem.media_type,
          year: details?.year ?? selectedItem.year,
          season: se,
          episode: ep,
          release,
          direct_url: null,
          subtitle_url: selectedSubtitleUrl,
          resume_seconds: hist?.progress_seconds ?? null,
          auto_next: playerPrefs?.auto_next ?? true,
          captions_enabled: playerPrefs?.captions_enabled ?? true,
          caption_theme: playerPrefs?.caption_theme ?? 'default',
          caption_size: playerPrefs?.caption_size ?? 100,
          brightness: playerPrefs?.brightness ?? -1,
          volume: playerPrefs?.volume ?? 1,
          speed: playerPrefs?.speed ?? 1,
          quality: playerPrefs?.quality ?? 'auto',
          all_releases: activeStreams?.releases ?? null,
        })
        void refreshLibrary()
      } catch (e) {
        showToast(String(e))
      }
    },
    [
      selectedItem,
      details,
      streams,
      selectedSeason,
      selectedEpisode,
      selectedSubtitleUrl,
      history,
      settings,
      playerPrefs,
      inTauri,
      loadStreams,
      showToast,
      refreshLibrary,
    ],
  )

  const handleResumeHistory = useCallback(
    (h: UiHistoryItem) => {
      void openDetail(
        {
          id: { provider: h.provider as ProviderKind, value: h.subject_id },
          title: h.title,
          media_type: h.stype === 2 ? 'series' : 'movie',
          year: h.release_year || null,
          poster_url: h.cover_url,
          season_count: null,
        },
        h.season || undefined,
        h.episode || undefined,
      )
    },
    [openDetail],
  )

  const isFavorited = Boolean(
    selectedItem && favorites.some((f) => f.subject_id === selectedItem.id.value),
  )

  const handleToggleFavorite = useCallback(async () => {
    if (!details || !inTauri) return
    try {
      const added = await toggleFavorite(details.id.provider, details)
      setFavorites(await getFavorites())
      showToast(added ? 'Saved to Library' : 'Removed from Library')
    } catch (e) {
      showToast(String(e))
    }
  }, [details, inTauri, showToast])

  const handleDownload = useCallback(
    async (rel: Release, season: number, episode: number) => {
      if (!selectedItem || !inTauri) return
      if (!isDownloadableRelease(rel)) {
        showToast('This streaming source cannot be downloaded — pick a direct file.')
        return
      }
      const isSeries = isSeriesMedia(details, selectedItem) || season > 0
      try {
        await startDownload({
          provider: rel.provider,
          title: details?.title ?? selectedItem.title,
          is_series: isSeries,
          season: isSeries ? Math.max(1, season) : 0,
          episode: isSeries ? Math.max(1, episode) : 0,
          release: rel,
          cover_url: details?.poster_url ?? selectedItem.poster_url,
          subject_id: details?.id.value ?? selectedItem.id.value,
          year: details?.year ?? selectedItem.year,
          media_type: details?.media_type ?? selectedItem.media_type,
        })
        showToast('Added to Downloads')
        void getDownloads().then(setDownloads).catch(() => {})
      } catch (e) {
        showToast(String(e))
      }
    },
    [selectedItem, details, inTauri, showToast],
  )

  const handleBatchDownload = useCallback(
    async (eps: Episode[], preferredProvider: string, preferredQuality: string) => {
      if (!selectedItem || !inTauri) return
      let started = 0
      let skipped = 0
      const siblings = details?.dubs?.map((x) => x.subject_id) ?? []
      for (const ep of eps) {
        try {
          const res = await getEpisodeStreams(
            details?.id.provider ?? selectedItem.id.provider,
            details?.id.value ?? selectedItem.id.value,
            ep.season,
            ep.number,
            siblings,
            {
              title: details?.title ?? selectedItem.title,
              year: details?.year ?? selectedItem.year,
              mediaType: details?.media_type ?? selectedItem.media_type,
              autoSwitch: true,
            },
          )
          const downloadable = withoutPreviews(res.releases).filter(isDownloadableRelease)
          const match =
            pickBestRelease(
              downloadable.filter((r) => r.provider === preferredProvider),
              { forDownload: true, preferredQuality },
            ) ??
            pickBestRelease(downloadable, { forDownload: true, preferredQuality })
          if (!match) {
            skipped++
            continue
          }
          await startDownload({
            provider: match.provider,
            title: details?.title ?? selectedItem.title,
            is_series: true,
            season: ep.season,
            episode: ep.number,
            release: match,
            cover_url: details?.poster_url ?? selectedItem.poster_url,
            subject_id: details?.id.value ?? selectedItem.id.value,
            year: details?.year ?? selectedItem.year,
            media_type: details?.media_type ?? selectedItem.media_type,
          })
          started++
        } catch {
          skipped++
        }
      }
      showToast(`Queued ${started} ep${started === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped` : ''}`)
      void getDownloads().then(setDownloads).catch(() => {})
    },
    [selectedItem, details, inTauri, showToast],
  )

  const displayedBrowseItems = useMemo(() => {
    if (browseFilter === 'anime') return animeItems
    if (browseFilter === 'movie') return browseItems.filter((i) => i.media_type === 'movie')
    if (browseFilter === 'series') return browseItems.filter((i) => i.media_type === 'series')
    return browseItems
  }, [browseFilter, browseItems, animeItems])

  const activeDownloads = downloads.filter((d) => isActiveDownloadStatus(d.status)).length

  const savedIds = useMemo(() => new Set(favorites.map((f) => f.subject_id)), [favorites])

  return (
    <div className="h-dvh w-full flex bg-[var(--pc-canvas)] text-[#f4f4f6] relative overflow-hidden">
      {/* Reserved Spatial Navigation Rail (in-flow flex sibling — zero content overlap) */}
      {!playerPayload && (
        <Sidebar
          active={tab}
          expanded={sidebarExpanded}
          hasDetailOpen={Boolean(selectedItem)}
          activeDownloads={activeDownloads}
          onSelect={(next) => {
            setTab(next)
            setSelectedItem(null)
            if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0
          }}
          onOpenSearch={() => setSearchOpen(true)}
          onToggleExpanded={toggleSidebar}
        />
      )}

      {/* Main Content Stage (flex-1 min-w-0 keeps every pixel clear of the rail) */}
      <main
        ref={mainScrollRef}
        className="flex-1 min-w-0 h-full overflow-y-auto overflow-x-clip overscroll-y-contain"
      >
        {selectedItem ? (
          <DetailScreen
            item={selectedItem}
            details={details}
            detailsLoading={detailsLoading}
            isFavorited={isFavorited}
            selectedSeason={selectedSeason}
            selectedEpisode={selectedEpisode}
            streams={streams}
            streamsLoading={streamsLoading}
            streamsError={streamsError}
            switchNote={switchNote}
            alternatives={alternatives}
            alternativesLoading={alternativesLoading}
            selectedSubtitleUrl={selectedSubtitleUrl}
            onSelectEpisode={(se, ep) => {
              setSelectedSeason(se)
              setSelectedEpisode(ep)
              setStreams(null)
              setAlternatives([])
              setSelectedSubtitleUrl(null)
              void loadStreams(selectedItem, details, se, ep)
            }}
            onToggleFavorite={() => void handleToggleFavorite()}
            onBack={() => setSelectedItem(null)}
            onReloadStreams={() => void loadStreams()}
            onPlay={(rel, override) => void handlePlay(rel, override)}
            onDownload={(rel, se, ep) => void handleDownload(rel, se, ep)}
            onBatchDownload={handleBatchDownload}
            onSwitchCandidate={(cand) => {
              setDetails(cand.details)
              setStreams({
                releases: cand.releases,
                subtitles: streams?.subtitles ?? [],
                served_by: cand.provider,
                served_id: cand.details.id.value,
                alternatives: alternatives.filter((a) => a.provider !== cand.provider),
              })
              showToast(`Switched to ${cand.provider}`)
            }}
            onSelectSubtitle={setSelectedSubtitleUrl}
          />
        ) : tab === 'home' ? (
          <HomeScreen
            featured={browseItems}
            anime={animeItems}
            loading={browseLoading}
            history={history}
            savedIds={savedIds}
            onToggleHeroSave={(heroItem) => {
              if (!inTauri) return
              void getMediaDetails(heroItem.id.provider, heroItem.id.value)
                .then((d) => toggleFavorite(d.id.provider, d))
                .then((added) =>
                  getFavorites().then((favs) => {
                    setFavorites(favs)
                    showToast(added ? 'Saved to Library' : 'Removed from Library')
                  }),
                )
                .catch((e) => showToast(String(e)))
            }}
            onOpenItem={(item) => void openDetail(item)}
            onPrefetchItem={handlePrefetch}
            onCancelPrefetch={handleCancelPrefetch}
            onResumeHistory={handleResumeHistory}
          />
        ) : tab === 'browse' ? (
          <BrowseScreen
            items={displayedBrowseItems}
            filter={browseFilter}
            onFilterChange={(next) => {
              setBrowseFilter(next)
              if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0
            }}
            loading={browseLoading}
            loadingMore={browseLoadingMore}
            hasMore={browseHasMore}
            notice={browseNotice}
            onRefresh={() => void loadBrowse(1, browseFilter === 'anime', false)}
            onLoadMore={() =>
              void loadBrowse(
                browseFilter === 'anime' ? animePage + 1 : browsePage + 1,
                browseFilter === 'anime',
                true,
              )
            }
            onOpenItem={(item) => void openDetail(item)}
            onPrefetchItem={handlePrefetch}
            onCancelPrefetch={handleCancelPrefetch}
          />
        ) : tab === 'library' ? (
          <LibraryScreen
            subTab={librarySubTab}
            onSubTabChange={setLibrarySubTab}
            favorites={favorites}
            history={history}
            onOpenItem={(item) => void openDetail(item)}
            onResumeHistory={handleResumeHistory}
            onRemoveHistory={(h) => {
              void removeHistoryItem(h.provider, h.subject_id, h.season, h.episode)
                .then(() => getHistory().then(setHistory))
                .catch((e) => showToast(String(e)))
            }}
          />
        ) : tab === 'downloads' ? (
          <DownloadsScreen
            downloads={downloads}
            localFiles={localFiles}
            onPause={(id) => void pauseDownload(id).then(() => getDownloads().then(setDownloads)).catch(() => {})}
            onRetry={(id) => void retryDownload(id).then(() => getDownloads().then(setDownloads)).catch(() => {})}
            onDelete={(id) => void deleteDownload(id, true).then(() => refreshLibrary()).catch((e) => showToast(String(e)))}
            onPlayLocal={(file) => {
              void playMedia({
                player: settings?.default_player ?? 'builtin',
                provider: 'moviebox',
                subject_id: file.path,
                title: file.title,
                cover_url: null,
                media_type: file.category === 'Series' ? 'series' : 'movie',
                year: null,
                season: 0,
                episode: 0,
                release: null,
                direct_url: file.path,
                subtitle_url: null,
              }).catch((e) => showToast(String(e)))
            }}
            onOpenFolder={(path) => void openInFolder(path).catch((e) => showToast(String(e)))}
            onDeleteLocal={(path) => void deleteLocalFile(path).then(() => getDownloadedLibrary().then(setLocalFiles)).catch((e) => showToast(String(e)))}
          />
        ) : (
          <SettingsScreen
            settings={settings}
            onSaveSettings={(defaultPlayer, activeProvider, autoSwitch) => {
              if (!settings) return
              setSettings({ ...settings, default_player: defaultPlayer, active_provider: activeProvider, auto_switch: autoSwitch })
              void saveSettings(defaultPlayer, activeProvider, settings.download_dir, autoSwitch)
                .then(() => showToast('Saved'))
                .catch((e) => showToast(String(e)))
            }}
            playerPrefs={playerPrefs}
            onSavePlayerPrefs={(prefs) => {
              setPlayerPrefs(prefs)
              void savePlayerPrefs(prefs).catch((e) => showToast(String(e)))
            }}
            addons={addons}
            onInstallPreset={(preset) =>
              void installAddonPreset(preset)
                .then((list) => {
                  setAddons(list)
                  showToast('Addon updated')
                })
                .catch((e) => showToast(String(e)))
            }
            onRemoveAddon={(url) =>
              void removeAddon(url)
                .then((list) => {
                  setAddons(list)
                  showToast('Addon removed')
                })
                .catch((e) => showToast(String(e)))
            }
            sourceHealth={sourceHealth}
            onRefreshHealth={() => void getSourceHealth().then(setSourceHealth).catch(() => {})}
            onClearHistory={() =>
              void clearHistory()
                .then(() => {
                  setHistory([])
                  showToast('History cleared')
                })
                .catch((e) => showToast(String(e)))
            }
          />
        )}
      </main>

      {/* Ctrl+K Search Modal */}
      <CommandSearchModal
        open={searchOpen}
        query={searchQuery}
        onQueryChange={setSearchQuery}
        results={searchResults}
        searching={searching}
        error={searchError}
        onClose={() => setSearchOpen(false)}
        onSelect={(item) => void openDetail(item)}
      />

      {/* Unified Inbuilt PC Player Overlay (Linux GLArea / Windows mpv_win) */}
      {playerPayload && (() => {
        const flatEps =
          details?.seasons.flatMap((s) =>
            s.episodes.map((ep) => ({ season: s.number, episode: ep.number })),
          ) ?? []
        const curIdx = flatEps.findIndex(
          (e) => e.season === playerPayload.season && e.episode === playerPayload.episode,
        )
        const prevEp = curIdx > 0 ? flatEps[curIdx - 1] : null
        const nextEp = curIdx >= 0 && curIdx < flatEps.length - 1 ? flatEps[curIdx + 1] : null
        const jumpToEpisode = (targetEp: { season: number; episode: number }) => {
          if (!selectedItem) return
          setSelectedSeason(targetEp.season)
          setSelectedEpisode(targetEp.episode)
          setSelectedSubtitleUrl(null)
          showToast(`Loading S${targetEp.season} E${targetEp.episode}…`)
          void loadStreams(selectedItem, details, targetEp.season, targetEp.episode).then((res) => {
            const best = res
              ? pickBestRelease(withoutPreviews(res.releases), {
                  hasCaptions: (res.subtitles?.length ?? 0) > 0,
                })
              : null
            if (!best) {
              showToast(`No stream found for S${targetEp.season} E${targetEp.episode}`)
              return
            }
            if (isMagnetUrl(releaseBestUrl(best))) {
              setPlayerPayload(null)
            }
            void handlePlay(best, 'builtin', {
              season: targetEp.season,
              episode: targetEp.episode,
              streams: res,
            })
          })
        }
        return (
          <PcPlayerOverlay
            payload={playerPayload}
            onClose={() => {
              setPlayerPayload(null)
              void refreshLibrary()
            }}
            onPrevEpisode={prevEp ? () => jumpToEpisode(prevEp) : undefined}
            onNextEpisode={nextEp ? () => jumpToEpisode(nextEp) : undefined}
            onOpenExternal={() => {
              const p = playerPayload
              void playMedia({
                player: 'mpv',
                provider: p.provider,
                subject_id: p.subject_id,
                title: p.title,
                cover_url: p.cover_url,
                media_type: p.media_type,
                year: p.year,
                season: p.season,
                episode: p.episode,
                release: null,
                direct_url: p.stream_url,
                subtitle_url: p.subtitle_url,
                resume_seconds: null,
              }).catch((e) => showToast(String(e)))
            }}
          />
        )
      })()}

      {/* Background Torrent Finding-Peers Pill */}
      {bgTorrent && !playerPayload && (
        <TorrentFloatingPill
          title={bgTorrent.title}
          ready={bgTorrent.ready}
          formatBytes={(n) => {
            if (!n || n <= 0) return '0 B'
            if (n < 1024) return `${n} B`
            if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
            return `${(n / (1024 * 1024)).toFixed(1)} MB`
          }}
          onPlayReady={() => {
            if (!bgTorrent.streamUrl) return
            const bt = bgTorrent
            setBgTorrent(null)
            torrentProgressStore.setStatus(null)
            void playMedia({
              player: settings?.default_player ?? 'builtin',
              provider: bt.provider,
              subject_id: bt.subjectId,
              title: bt.title,
              cover_url: bt.coverUrl,
              media_type: bt.mediaType,
              year: bt.year,
              season: bt.season,
              episode: bt.episode,
              release: null,
              direct_url: bt.streamUrl,
              subtitle_url: bt.subtitleUrl,
              resume_seconds: bt.resumeSeconds,
              auto_next: playerPrefs?.auto_next ?? true,
              captions_enabled: playerPrefs?.captions_enabled ?? true,
              caption_theme: playerPrefs?.caption_theme ?? 'default',
              caption_size: playerPrefs?.caption_size ?? 100,
              brightness: playerPrefs?.brightness ?? -1,
              volume: playerPrefs?.volume ?? 1,
              speed: playerPrefs?.speed ?? 1,
              quality: playerPrefs?.quality ?? 'auto',
            })
              .then(() => refreshLibrary())
              .catch((e) => showToast(String(e)))
          }}
          onStop={() => {
            setBgTorrent(null)
            torrentProgressStore.setStatus(null)
            void stopTorrentStream().catch(() => {})
            showToast('Torrent cancelled')
          }}
        />
      )}

      {/* Toast */}
      <div
        role="status"
        aria-live="polite"
        aria-hidden={!toastOpen}
        className={`t-toast ${toastOpen ? 'is-open' : ''} pointer-events-none fixed left-1/2 top-5 z-50 -translate-x-1/2 px-4 py-2.5 rounded-lg bg-[#1b1715]/95 border border-[var(--pc-border-strong)] border-l-[3px] border-l-[var(--pc-accent)] text-[13px] font-medium text-white shadow-[0_18px_44px_rgba(0,0,0,0.55)]`}
      >
        {toast ?? ''}
      </div>
    </div>
  )
}
