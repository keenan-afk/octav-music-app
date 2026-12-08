import { isPreviewAudioUrl, isYouTubeStreamRef, resolveFullAudioStream } from './musicApi.js';
import {
  cacheOfflineAudioNative,
  deleteOfflineAudioNative,
  getOfflineAudioUrlNative,
  isNativeAndroid,
} from './androidNativeService.js';

const CACHE_NAME = 'octav-offline-audio-v1';
const STORAGE_KEY_DOWNLOADS = 'octav_downloaded_playlists';

function getOfflineCacheKey(trackId) {
  return `/__octav_offline__/track/${encodeURIComponent(String(trackId || ''))}`;
}

export function getDownloadedPlaylists() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DOWNLOADS);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isPlaylistDownloaded(playlistId) {
  if (!playlistId) return false;
  return getDownloadedPlaylists().some((p) => p.id === playlistId);
}

/**
 * Retrieve an offline-cached audio Blob URL if the track was downloaded.
 * Returns empty string if not cached or Cache API unavailable.
 */
export async function getOfflineTrackUrl(trackId) {
  if (!trackId) return '';
  if (isNativeAndroid()) {
    const nativeUrl = await getOfflineAudioUrlNative(trackId);
    if (nativeUrl) return nativeUrl;
  }
  if (typeof caches === 'undefined') return '';
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(getOfflineCacheKey(trackId));
    if (!match) return '';
    const blob = await match.blob();
    if (!blob || blob.size < 1024) return '';
    return URL.createObjectURL(blob);
  } catch {
    return '';
  }
}

/**
 * Download an entire playlist's tracks into CacheStorage for offline playback.
 * Handles mixed catalogs (direct full streams + YouTube online-only tracks) gracefully:
 * saves all direct streams available and reports skipped counts instead of silently failing.
 */
export async function downloadPlaylistOffline(
  playlist,
  tracks = [],
  onProgress,
  deps = {}
) {
  if (!playlist || !Array.isArray(tracks) || tracks.length === 0) {
    throw new Error('Playlist has no tracks to download');
  }
  const useNativeOffline = isNativeAndroid() && !deps.fetch && !deps.caches;
  const cacheStorage = deps.caches ?? (typeof caches !== 'undefined' ? caches : null);
  const fetcher = deps.fetch ?? (typeof fetch !== 'undefined' ? fetch : null);
  const resolver = deps.resolveFullAudioStream ?? resolveFullAudioStream;
  if (!useNativeOffline && (!cacheStorage || !fetcher)) {
    throw new Error('Offline storage is not supported in this browser');
  }

  const cache = useNativeOffline ? null : await cacheStorage.open(CACHE_NAME);
  const downloadedTracks = [];
  let skippedYouTubeCount = 0;
  let skippedFailedCount = 0;
  let completed = 0;

  for (const track of tracks) {
    completed++;
    onProgress?.(completed, tracks.length, track);
    try {
      const key = getOfflineCacheKey(track.id);
      if (useNativeOffline) {
        const existingNative = await getOfflineAudioUrlNative(track.id);
        if (existingNative) {
          downloadedTracks.push({ ...track, isOfflineCached: true });
          continue;
        }
      } else if (cache) {
        const existing = await cache.match(key);
        if (existing) {
          downloadedTracks.push({ ...track, isOfflineCached: true });
          continue;
        }
      }

      const streamUrl =
        track.resolvedStreamUrl ||
        (await resolver(track)) ||
        track.audioUrl;

      if (!streamUrl || isPreviewAudioUrl(streamUrl)) {
        skippedFailedCount += 1;
        continue;
      }
      if (isYouTubeStreamRef(streamUrl)) {
        skippedYouTubeCount += 1;
        continue;
      }

      if (useNativeOffline) {
        const cachedNative = await cacheOfflineAudioNative(track.id, streamUrl);
        if (cachedNative?.path) {
          downloadedTracks.push({ ...track, isOfflineCached: true });
          continue;
        }
        skippedFailedCount += 1;
        continue;
      }

      const res = await fetcher(streamUrl, { mode: 'cors' });
      if (!res || !res.ok) {
        skippedFailedCount += 1;
        continue;
      }
      await cache.put(key, res);
      downloadedTracks.push({ ...track, isOfflineCached: true });
    } catch (err) {
      skippedFailedCount += 1;
      console.warn('Offline cache skipped track:', track?.title, err);
    }
  }

  if (downloadedTracks.length === 0) {
    if (skippedYouTubeCount > 0 && skippedFailedCount === 0) {
      throw new Error(`All ${skippedYouTubeCount} tracks stream via YouTube and are online-only`);
    }
    throw new Error(
      `Could not cache offline audio (${skippedYouTubeCount} YouTube-only, ${skippedFailedCount} unavailable)`
    );
  }

  const skippedOnlineOnlyCount = skippedYouTubeCount + skippedFailedCount;
  const existingList = getDownloadedPlaylists().filter((p) => p.id !== playlist.id);
  const record = {
    id: playlist.id,
    title: playlist.title,
    subtitle:
      skippedOnlineOnlyCount > 0
        ? `Downloaded • ${downloadedTracks.length}/${tracks.length} offline`
        : `Downloaded • ${downloadedTracks.length} songs`,
    curator: playlist.curator || 'Octav',
    cover: playlist.cover || downloadedTracks[0]?.cover || '',
    type: playlist.type || 'Playlist',
    isCustom: Boolean(playlist.isCustom),
    tracks: downloadedTracks,
    cachedCount: downloadedTracks.length,
    totalCount: tracks.length,
    skippedOnlineOnlyCount,
    downloadedAt: Date.now(),
  };

  localStorage.setItem(STORAGE_KEY_DOWNLOADS, JSON.stringify([record, ...existingList]));
  return {
    record,
    cachedCount: downloadedTracks.length,
    skippedYouTubeCount,
    skippedFailedCount,
    totalCount: tracks.length,
  };
}

export async function removePlaylistOffline(playlistId) {
  const existingList = getDownloadedPlaylists();
  const target = existingList.find((p) => p.id === playlistId);
  const remaining = existingList.filter((p) => p.id !== playlistId);
  localStorage.setItem(STORAGE_KEY_DOWNLOADS, JSON.stringify(remaining));

  if (target?.tracks) {
    try {
      const stillReferencedIds = new Set(
        remaining.flatMap((p) => (p.tracks || []).map((t) => t.id))
      );
      const cache = typeof caches !== 'undefined' ? await caches.open(CACHE_NAME) : null;
      for (const track of target.tracks) {
        if (!stillReferencedIds.has(track.id)) {
          if (cache) await cache.delete(getOfflineCacheKey(track.id));
          await deleteOfflineAudioNative(track.id);
        }
      }
    } catch {}
  }
}

export function getOfflineCachedTrackIds() {
  const ids = new Set();
  for (const pl of getDownloadedPlaylists()) {
    for (const t of pl.tracks || []) {
      if (t?.id) ids.add(t.id);
    }
  }
  return ids;
}
