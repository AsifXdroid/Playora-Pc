export type PcTab = 'home' | 'browse' | 'library' | 'downloads' | 'settings'
export type BrowseFilter = 'all' | 'movie' | 'series' | 'anime'
export type LibrarySubTab = 'favorites' | 'history'

export const PC_BROWSE_SNAPSHOT_KEY = 'playora.pc.browse_snapshot_v1'
export const PC_ANIME_SNAPSHOT_KEY = 'playora.pc.anime_snapshot_v1'
export const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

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
