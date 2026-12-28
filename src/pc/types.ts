export type PcTab = 'home' | 'browse' | 'library' | 'downloads' | 'settings'
export type BrowseFilter = 'all' | 'movie' | 'series' | 'anime'
export type LibrarySubTab = 'favorites' | 'history'

export const PC_BROWSE_SNAPSHOT_KEY = 'playora.pc.browse_snapshot_v1'
export const PC_ANIME_SNAPSHOT_KEY = 'playora.pc.anime_snapshot_v1'
export const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Canonical series test from Playora v1.2.0 (origin/main).
 * Never rely on seasons-only checks before seasons have finished loading.
 */
export function isSeriesMedia(
  details?: { media_type?: string | null; seasons?: unknown[] | null } | null,
  item?: { media_type?: string | null } | null,
): boolean {
  return (
    details?.media_type === 'series' ||
    details?.media_type === 'anime' ||
    (details?.seasons?.length ?? 0) > 0 ||
    item?.media_type === 'series' ||
    item?.media_type === 'anime'
  )
}

export function providerLabel(p: string): string {
  switch (p) {
    case 'moviebox':
      return 'MovieBox'
    case 'fourkhdhub':
      return '4KHDHub'
    case 'dramachi':
      return 'Dramachi'
    case 'addons':
      return 'Torrentio / Addons'
    case 'bdix_circleftp':
      return 'CircleFTP'
    case 'bdix_dhakaflix':
      return 'DhakaFlix'
    default:
      return p
  }
}

export function isMagnetUrl(url: string | undefined | null): boolean {
  return Boolean(url && url.trim().toLowerCase().startsWith('magnet:'))
}

export function releaseBestUrl(rel: { mirrors: { resolver_url: string }[] }): string | null {
  return rel.mirrors[0]?.resolver_url ?? null
}

/** Match active download states from the Rust backend ("Preparing", "Waiting", "Downloading") case-insensitively. */
export function isActiveDownloadStatus(status: string): boolean {
  const s = status.trim().toLowerCase()
  return s === 'downloading' || s === 'preparing' || s === 'waiting' || s === 'queued'
}

export function formatSpeed(bps: number): string {
  if (!bps || bps <= 0) return '0 B/s'
  if (bps < 1024) return `${bps} B/s`
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(0)} KB/s`
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`
}

export function formatClock(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00'
  const total = Math.floor(secs)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

const CAM_TAG_RE = /\b(cam|hdcam|hd-cam|ts|hdts|telesync|tc|hdtc|camrip)\b/i

export function isCamReleaseTitle(raw: string): boolean {
  return CAM_TAG_RE.test(raw)
}

export function cleanDisplayTitle(raw: string): { title: string; tags: string[] } {
  const tags: string[] = []
  const cleaned = raw
    .replace(/\[([^\]]+)\]/g, (_, inner: string) => {
      const token = inner.trim()
      if (token && token.length <= 24) tags.push(token)
      return ' '
    })
    .replace(/\s+/g, ' ')
    .trim()
  return {
    title: cleaned || raw,
    tags: Array.from(new Set(tags)),
  }
}

export function normalizeTitleKey(raw: string): string {
  return cleanDisplayTitle(raw)
    .title.toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
