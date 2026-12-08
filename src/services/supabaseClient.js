import { createClient } from '@supabase/supabase-js';

// Default production Supabase credentials (public publishable key for client-side cloud sync)
const DEFAULT_SUPABASE_URL = 'https://zztvoweptexgkfzdtahx.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_EKKeIbOHw9v_ofnvYSjg4Q_X-1VE57o';

const supabaseUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL) ||
  DEFAULT_SUPABASE_URL;

const supabaseAnonKey =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY) ||
  DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith('https://') &&
  supabaseAnonKey.length > 10
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

function compactTrack(track) {
  if (!track || typeof track !== 'object') return null;
  return {
    id: track.id,
    title: track.title || '',
    artist: track.artist || '',
    album: track.album || '',
    duration: Number(track.duration || 0),
    durationFormatted: track.durationFormatted || '',
    cover: typeof track.cover === 'string' && !track.cover.startsWith('data:') ? track.cover : '',
    releaseYear: track.releaseYear,
    artistId: track.artistId,
    collectionId: track.collectionId,
    genre: track.genre,
    source: track.source || 'itunes',
  };
}

function compactPlaylist(pl, maxTracks = 200) {
  if (!pl || typeof pl !== 'object') return null;
  return {
    id: pl.id,
    title: pl.title || 'Playlist',
    description: pl.description || '',
    curator: pl.curator || 'You',
    isCustom: Boolean(pl.isCustom),
    createdAt: pl.createdAt,
    // Strip huge base64 custom covers from auth JWT metadata; remote URLs stay
    cover: typeof pl.cover === 'string' && !pl.cover.startsWith('data:') ? pl.cover : '',
    tracks: Array.isArray(pl.tracks) ? pl.tracks.slice(0, maxTracks).map(compactTrack).filter(Boolean) : [],
  };
}

let pendingSyncData = {};
let pendingSyncLimits = {};
let syncDebounceTimer = null;
let hasLibrariesTable = true; // Auto-detects whether supabase/schema.sql has been applied

function isMissingTableError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    error.status === 404
  );
}

/**
 * Sync user's music library (liked tracks, playlists, followed artists, listening stats) to Supabase Cloud.
 * Prefers dedicated PostgreSQL table `public.user_libraries` (high capacity: 500 likes / 100 playlists)
 * and falls back cleanly to compact `user_metadata` only when table migration is absent.
 */
export async function syncUserDataToCloud({ likedTracks, customPlaylists, followedArtists, listeningStats }) {
  if (!supabase) return { success: false, reason: 'not_configured' };

  if (likedTracks !== undefined) {
    pendingSyncLimits.likedTruncated = likedTracks.length > 500;
    pendingSyncData.likedTracks = likedTracks.slice(0, 500).map(compactTrack).filter(Boolean);
  }
  if (customPlaylists !== undefined) {
    pendingSyncLimits.playlistsTruncated = customPlaylists.length > 100;
    pendingSyncData.customPlaylists = customPlaylists.slice(0, 100).map((pl) => compactPlaylist(pl, 200)).filter(Boolean);
  }
  if (followedArtists !== undefined) {
    pendingSyncData.followedArtists = followedArtists.slice(0, 100);
  }
  if (listeningStats !== undefined) {
    pendingSyncData.listeningStats = listeningStats;
  }

  return new Promise((resolve) => {
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(async () => {
      const batch = { ...pendingSyncData, lastSyncedAt: Date.now() };
      const limitMeta = { ...pendingSyncLimits };
      pendingSyncData = {};
      pendingSyncLimits = {};
      try {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError || !user) {
          resolve({ success: false, error: userError });
          return;
        }

        // 1. Prefer PostgreSQL `user_libraries` table when present
        if (hasLibrariesTable) {
          const rowPayload = {
            user_id: user.id,
            ...(batch.likedTracks !== undefined ? { liked_tracks: batch.likedTracks } : {}),
            ...(batch.customPlaylists !== undefined ? { custom_playlists: batch.customPlaylists } : {}),
            ...(batch.followedArtists !== undefined ? { followed_artists: batch.followedArtists } : {}),
            ...(batch.listeningStats !== undefined ? { listening_stats: batch.listeningStats } : {}),
            updated_at: new Date().toISOString(),
          };
          const { error: dbError } = await supabase
            .from('user_libraries')
            .upsert(rowPayload, { onConflict: 'user_id' });

          if (!dbError) {
            resolve({ success: true, storage: 'postgres', ...limitMeta });
            return;
          }
          if (isMissingTableError(dbError)) {
            hasLibrariesTable = false;
          } else {
            console.warn('Supabase table sync warning:', dbError.message);
          }
        }

        // 2. Fallback to compact Auth user_metadata (JWT safe caps)
        const compactMetaBatch = {
          ...batch,
          ...(batch.likedTracks ? { likedTracks: batch.likedTracks.slice(0, 100) } : {}),
          ...(batch.customPlaylists
            ? {
                customPlaylists: batch.customPlaylists
                  .slice(0, 40)
                  .map((pl) => compactPlaylist(pl, 50))
                  .filter(Boolean),
              }
            : {}),
          ...(batch.followedArtists ? { followedArtists: batch.followedArtists.slice(0, 50) } : {}),
        };
        const { data, error } = await supabase.auth.updateUser({ data: compactMetaBatch });
        if (error) {
          console.warn('Supabase cloud sync warning:', error.message);
          resolve({ success: false, error });
          return;
        }
        resolve({ success: true, storage: 'metadata', data });
      } catch (err) {
        console.warn('Supabase cloud sync exception:', err);
        resolve({ success: false, error: err });
      }
    }, 450);
  });
}

/**
 * Fetch cloud library data from user metadata
 */
export function extractCloudLibrary(user) {
  if (!user) return null;
  const meta = user.user_metadata || user.rawUser?.user_metadata || {};
  return {
    likedTracks: Array.isArray(meta.likedTracks) ? meta.likedTracks : null,
    customPlaylists: Array.isArray(meta.customPlaylists) ? meta.customPlaylists : null,
    followedArtists: Array.isArray(meta.followedArtists) ? meta.followedArtists : null,
    listeningStats: meta.listeningStats || null,
    lastSyncedAt: meta.lastSyncedAt || null,
  };
}

/**
 * Actively query latest user library from Supabase PostgreSQL table or Auth metadata fallback
 */
export async function fetchUserDataFromCloud() {
  if (!supabase) return null;
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;

    if (hasLibrariesTable) {
      const { data: row, error: dbError } = await supabase
        .from('user_libraries')
        .select('liked_tracks, custom_playlists, followed_artists, listening_stats, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!dbError && row) {
        return {
          likedTracks: Array.isArray(row.liked_tracks) ? row.liked_tracks : null,
          customPlaylists: Array.isArray(row.custom_playlists) ? row.custom_playlists : null,
          followedArtists: Array.isArray(row.followed_artists) ? row.followed_artists : null,
          listeningStats: row.listening_stats || null,
          lastSyncedAt: row.updated_at ? new Date(row.updated_at).getTime() : null,
        };
      }
      if (isMissingTableError(dbError)) {
        hasLibrariesTable = false;
      }
    }

    return extractCloudLibrary(user);
  } catch (err) {
    console.warn('Fetch cloud user exception:', err);
    return null;
  }
}
