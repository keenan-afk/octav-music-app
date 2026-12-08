import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchSyncedLyrics } from '../services/lyricsApi';
import { audioEqualizer } from '../services/audioEqualizer';
import {
  resolveFullAudioStream,
  fetchSmartRadioRecommendations,
  getTrackDedupeKey,
  getTrackKey,
  getStreamCacheKey,
  preResolveTrackStream,
  cleanSearchQuery,
  isPreviewAudioUrl,
  isYouTubeStreamRef,
  extractYouTubeVideoId,
  streamCache,
} from '../services/musicApi';
import { syncUserDataToCloud, fetchUserDataFromCloud } from '../services/supabaseClient';
import {
  recordTrackPlay,
  exportCompactStatsForCloud,
  hydrateStatsFromCloud,
} from '../services/statsService';
import { getOfflineTrackUrl } from '../services/offlineCache';

const STORAGE_KEY_LIKED = 'octav_liked_tracks';
const STORAGE_KEY_RECENT = 'octav_recent_tracks';
const STORAGE_KEY_CROSSFADE = 'octav_crossfade';
const STORAGE_KEY_LYRICS_OFFSETS = 'octav_lyrics_offsets';
const LEGACY_STORAGE_KEY_LIKED = 'spotify_liquid_liked_tracks';
const LEGACY_STORAGE_KEY_RECENT = 'spotify_liquid_recent_tracks';

function readStoredLyricOffset(trackKey) {
  if (!trackKey) return 0;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LYRICS_OFFSETS);
    if (!raw) return 0;
    const map = JSON.parse(raw);
    const val = Number(map?.[trackKey]);
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function writeStoredLyricOffset(trackKey, offsetSec) {
  if (!trackKey) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LYRICS_OFFSETS);
    const map = raw ? JSON.parse(raw) : {};
    const rounded = Math.round(Number(offsetSec || 0) * 10) / 10;
    if (Math.abs(rounded) < 0.05) delete map[trackKey];
    else map[trackKey] = rounded;
    localStorage.setItem(STORAGE_KEY_LYRICS_OFFSETS, JSON.stringify(map));
  } catch {}
}

let _ytIframeApiPromise = null;
function loadYouTubeIframeApi() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('No DOM'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (_ytIframeApiPromise) return _ytIframeApiPromise;

  _ytIframeApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const timeoutId = setTimeout(() => {
      _ytIframeApiPromise = null;
      reject(new Error('YouTube IFrame API load timeout'));
    }, 10000);

    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeoutId);
      if (typeof prevReady === 'function') {
        try { prevReady(); } catch { }
      }
      resolve(window.YT);
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        clearTimeout(timeoutId);
        _ytIframeApiPromise = null;
        reject(new Error('Failed loading YouTube IFrame API'));
      };
      document.head.appendChild(tag);
    }
  });
  return _ytIframeApiPromise;
}

export function useAudioController(user = null, region = 'ID', onPlaybackNotice = null) {
  const onPlaybackNoticeRef = useRef(onPlaybackNotice);
  useEffect(() => {
    onPlaybackNoticeRef.current = onPlaybackNotice;
  }, [onPlaybackNotice]);
  const autoSkipCountRef = useRef(0);
  const userId = user?.id || null;
  const isSupabaseUser = Boolean(user?.isSupabase);
  const cloudLikedInitialRef = useRef(user?.cloudLibrary?.likedTracks || null);
  const cloudStatsInitialRef = useRef(user?.cloudLibrary?.listeningStats || null);
  useEffect(() => {
    cloudLikedInitialRef.current = user?.cloudLibrary?.likedTracks || null;
    cloudStatsInitialRef.current = user?.cloudLibrary?.listeningStats || null;
  }, [user?.id, user?.cloudLibrary]);

  const getLikedKey = useCallback(
    () => (userId ? `octav_user_${userId}_liked_tracks` : STORAGE_KEY_LIKED),
    [userId]
  );
  const getLegacyLikedKey = useCallback(
    () => (userId ? `vetra_user_${userId}_liked_tracks` : LEGACY_STORAGE_KEY_LIKED),
    [userId]
  );
  const getRecentKey = useCallback(
    () => (userId ? `octav_user_${userId}_recent_tracks` : STORAGE_KEY_RECENT),
    [userId]
  );
  const getLegacyRecentKey = useCallback(
    () => (userId ? `vetra_user_${userId}_recent_tracks` : LEGACY_STORAGE_KEY_RECENT),
    [userId]
  );

  // Load saved liked tracks - strictly empty for brand new guests
  const [likedTracks, setLikedTracks] = useState(() => {
    try {
      const key = userId ? `octav_user_${userId}_liked_tracks` : STORAGE_KEY_LIKED;
      const legacyKey = userId ? `vetra_user_${userId}_liked_tracks` : LEGACY_STORAGE_KEY_LIKED;
      const saved = localStorage.getItem(key) || localStorage.getItem(legacyKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn('Failed to read liked tracks from storage:', e);
    }
    return [];
  });

  // Load saved recently played - strictly empty for brand new guests
  const [recentlyPlayed, setRecentlyPlayed] = useState(() => {
    try {
      const key = userId ? `octav_user_${userId}_recent_tracks` : STORAGE_KEY_RECENT;
      const legacyKey = userId ? `vetra_user_${userId}_recent_tracks` : LEGACY_STORAGE_KEY_RECENT;
      const saved = localStorage.getItem(key) || localStorage.getItem(legacyKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn('Failed to read recent tracks from storage:', e);
    }
    return [];
  });

  const isLikedHydratedRef = useRef(false);
  const skipNextLikedCloudSyncRef = useRef(false);
  const lastSyncedLikedSigRef = useRef('');

  // Re-sync liked tracks and recently played when user changes (Login / Logout / Switch)
  useEffect(() => {
    isLikedHydratedRef.current = false;
    let isCancelled = false;
    const lKey = getLikedKey();
    const legLKey = getLegacyLikedKey();
    const rKey = getRecentKey();
    const legRKey = getLegacyRecentKey();

    let localLiked = [];
    try {
      const savedLiked = localStorage.getItem(lKey) || localStorage.getItem(legLKey);
      if (savedLiked) {
        const parsed = JSON.parse(savedLiked);
        if (Array.isArray(parsed)) {
          localLiked = parsed;
          queueMicrotask(() => {
            if (!isCancelled) setLikedTracks(localLiked);
          });
        }
      } else if (!userId) {
        queueMicrotask(() => {
          if (!isCancelled) setLikedTracks([]);
        });
      }

      const savedRecent = localStorage.getItem(rKey) || localStorage.getItem(legRKey);
      if (savedRecent) {
        const parsed = JSON.parse(savedRecent);
        if (Array.isArray(parsed)) {
          queueMicrotask(() => {
            if (!isCancelled) {
              setRecentlyPlayed((prev) => {
                const prevSig = prev.map((t) => t?.id).join('|');
                const nextSig = parsed.map((t) => t?.id).join('|');
                return prevSig === nextSig ? prev : parsed;
              });
            }
          });
        }
      }
    } catch { }

    // Cloud hydration for liked tracks & listening stats across devices
    async function hydrateLikedFromCloud() {
      if (!userId) {
        isLikedHydratedRef.current = true;
        return;
      }

      try {
        let cloudLiked = cloudLikedInitialRef.current;
        let cloudStats = cloudStatsInitialRef.current;
        if (isSupabaseUser) {
          const cloudData = await fetchUserDataFromCloud();
          if (cloudData?.likedTracks) {
            cloudLiked = cloudData.likedTracks;
          }
          if (cloudData?.listeningStats) {
            cloudStats = cloudData.listeningStats;
          }
        }
        if (!isCancelled && cloudStats) {
          hydrateStatsFromCloud(userId, cloudStats);
        }

        if (isCancelled) return;

        if (Array.isArray(cloudLiked) && cloudLiked.length > 0) {
          const map = new Map();
          localLiked.forEach((t) => map.set(t.id, t));
          cloudLiked.forEach((t) => {
            if (!map.has(t.id)) map.set(t.id, t);
          });
          const merged = Array.from(map.values());
          skipNextLikedCloudSyncRef.current = true;
          lastSyncedLikedSigRef.current = merged.map((t) => t?.id).join('|');
          setLikedTracks(merged);
          try {
            localStorage.setItem(lKey, JSON.stringify(merged));
          } catch { }
        }
      } catch (err) {
        console.warn('Liked tracks cloud hydration note:', err);
      } finally {
        if (!isCancelled) {
          isLikedHydratedRef.current = true;
        }
      }
    }

    hydrateLikedFromCloud();

    return () => {
      isCancelled = true;
    };
  }, [
    userId,
    isSupabaseUser,
    getLikedKey,
    getLegacyLikedKey,
    getRecentKey,
    getLegacyRecentKey,
  ]);

  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'
  const [playbackSpeed, setPlaybackSpeedState] = useState(1.0);
  const [isLoading, setIsLoading] = useState(false);
  const [playlistQueue, setPlaylistQueue] = useState([]);

  // A-B Looper State
  const [loopA, setLoopAState] = useState(null);
  const [loopB, setLoopBState] = useState(null);
  const [isLooping, setIsLooping] = useState(false);

  // Crossfade Setting (0 = Off, 2, 4, 6 seconds)
  const [crossfadeDuration, setCrossfadeDurationState] = useState(() => {
    try {
      const val = Number(localStorage.getItem(STORAGE_KEY_CROSSFADE));
      return isNaN(val) ? 0 : val;
    } catch {
      return 0;
    }
  });

  // Isolator mode state (normal | guitarFocus | backingTrack | bassPunch)
  const [isolatorMode, setIsolatorModeState] = useState('normal');
  const [lyricsOffset, setLyricsOffsetState] = useState(0);

  const audioRef = useRef(null);
  const audioCorsRef = useRef(null);
  const audioPlainRef = useRef(null);
  const isCorsFallbackRef = useRef(false);
  const prefetchAudioRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const activeBlobUrlRef = useRef(null);
  const activeEngineRef = useRef('html5'); // 'html5' | 'youtube'
  const ytPlayerRef = useRef(null);
  const ytContainerRef = useRef(null);
  const lyricsQueryDurationRef = useRef(0);
  const lyricsDurationReconciledRef = useRef(false);
  const reconcileLyricsForDurationRef = useRef(null);
  const ytTimerRef = useRef(null);
  const activeYtVideoIdRef = useRef('');
  const activeYtRequestIdRef = useRef(0);
  const activeYtFromEndedRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const listeningTrackerRef = useRef({
    track: null,
    lastAudioTime: 0,
    unflushedSeconds: 0,
    totalTrackSeconds: 0,
    playCounted: false,
  });
  const loopRef = useRef({ loopA, loopB, isLooping });
  useEffect(() => {
    loopRef.current = { loopA, loopB, isLooping };
  }, [loopA, loopB, isLooping]);

  const flushListeningStats = useCallback(() => {
    const tracker = listeningTrackerRef.current;
    if (!tracker.track || tracker.unflushedSeconds < 1) return;
    const secs = tracker.unflushedSeconds;
    tracker.unflushedSeconds = 0;

    const shouldCountPlay = !tracker.playCounted && tracker.totalTrackSeconds >= 15;
    if (shouldCountPlay) tracker.playCounted = true;

    const u = userRef.current;
    recordTrackPlay(tracker.track, secs, u?.id, shouldCountPlay);
    if (u?.id && u?.isSupabase) {
      const compact = exportCompactStatsForCloud(u.id);
      if (compact) syncUserDataToCloud({ listeningStats: compact });
    }
  }, []);

  // Sync liked tracks to localStorage and Supabase Cloud
  useEffect(() => {
    try {
      const key = getLikedKey();
      localStorage.setItem(key, JSON.stringify(likedTracks));
      if (skipNextLikedCloudSyncRef.current) {
        skipNextLikedCloudSyncRef.current = false;
        return;
      }
      const sig = likedTracks.map((t) => t?.id).join('|');
      if (isLikedHydratedRef.current && userId && isSupabaseUser && sig !== lastSyncedLikedSigRef.current) {
        lastSyncedLikedSigRef.current = sig;
        syncUserDataToCloud({ likedTracks });
      }
    } catch (e) {
      console.warn('Failed to persist liked tracks:', e);
    }
  }, [likedTracks, userId, isSupabaseUser, getLikedKey]);

  // Sync recently played to localStorage
  useEffect(() => {
    try {
      const key = getRecentKey();
      localStorage.setItem(key, JSON.stringify(recentlyPlayed));
    } catch (e) {
      console.warn('Failed to persist recent tracks:', e);
    }
  }, [recentlyPlayed, getRecentKey]);

  // Sync crossfade to localStorage
  const setCrossfadeDuration = useCallback((val) => {
    const num = Number(val) || 0;
    setCrossfadeDurationState(num);
    try {
      localStorage.setItem(STORAGE_KEY_CROSSFADE, num.toString());
    } catch (e) {
      console.warn('Failed saving crossfade:', e);
    }
  }, []);

  // Session-played memory to prevent repeating recently played songs in Infinite Radio
  const playedHistoryRef = useRef([]); // Stores last 40 played tracks FIFO: [{ id, title, artist, key, dedupeKey }]
  const sessionPlayedRef = useRef(new Set());
  const isFetchingRadioRef = useRef(false);
  const radioRequestSeqRef = useRef(0);
  const radioAbortControllerRef = useRef(null);
  const isFinitePlaylistRef = useRef(false);
  const handleNextTrackRef = useRef();
  const playTrackRef = useRef();
  const togglePlayPauseRef = useRef();
  const handlePrevTrackRef = useRef();
  const seekToRef = useRef();
  const isManualPauseRef = useRef(false);
  const isTrackSwitchingRef = useRef(false);
  const playRequestSeqRef = useRef(0);
  const playAbortControllerRef = useRef(null);
  const prefetchAbortControllerRef = useRef(null);
  const prefetchedNextTrackIdRef = useRef(null);
  const warmNextTrackRef = useRef();

  const recentlyPlayedRef = useRef(recentlyPlayed);
  useEffect(() => {
    recentlyPlayedRef.current = recentlyPlayed;
  }, [recentlyPlayed]);

  const currentTrackRef = useRef(currentTrack);
  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  const playlistQueueRef = useRef(playlistQueue);
  useEffect(() => {
    playlistQueueRef.current = playlistQueue;
  }, [playlistQueue]);

  const isShuffleRef = useRef(isShuffle);
  useEffect(() => {
    isShuffleRef.current = isShuffle;
  }, [isShuffle]);

  const isPlayingRef = useRef(isPlaying);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const repeatModeRef = useRef(repeatMode);
  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  const volumeRef = useRef(volume);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const crossfadeDurationRef = useRef(crossfadeDuration);
  useEffect(() => {
    crossfadeDurationRef.current = crossfadeDuration;
  }, [crossfadeDuration]);

  const playbackSpeedRef = useRef(playbackSpeed);
  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  // Derived set of liked track IDs
  const likedTrackIds = new Set(likedTracks.map((t) => t.id));
  const isLiked = currentTrack ? likedTrackIds.has(currentTrack.id) : false;

  // Resolve and pre-buffer ONLY the immediate Up Next track without triggering React queue re-renders
  const warmNextQueueTrack = useCallback((options = {}) => {
    const cTrack = currentTrackRef.current;
    const curQueue = playlistQueueRef.current || [];
    if (!cTrack || curQueue.length === 0) return;

    const currIdx = curQueue.findIndex((t) => t.id === cTrack.id);
    if (currIdx === -1) return;

    const nextIdx =
      currIdx + 1 < curQueue.length
        ? currIdx + 1
        : curQueue.length > 1
          ? 0
          : -1;
    if (nextIdx === -1) return;

    const nextTrackObj = curQueue[nextIdx];
    if (!nextTrackObj || nextTrackObj.id === cTrack.id) return;

    const alreadyWarmed = prefetchedNextTrackIdRef.current === nextTrackObj.id;
    const cachedUrl =
      streamCache.get(getStreamCacheKey(nextTrackObj)) ||
      (nextTrackObj.resolvedStreamUrl && !isPreviewAudioUrl(nextTrackObj.resolvedStreamUrl)
        ? nextTrackObj.resolvedStreamUrl
        : '');

    const warmBuffer = (url) => {
      if (
        url &&
        !isPreviewAudioUrl(url) &&
        !isYouTubeStreamRef(url) &&
        prefetchAudioRef.current &&
        prefetchAudioRef.current.src !== url
      ) {
        prefetchAudioRef.current.src = url;
        try {
          prefetchAudioRef.current.load();
        } catch { }
      }
    };

    if (cachedUrl) {
      prefetchedNextTrackIdRef.current = nextTrackObj.id;
      warmBuffer(cachedUrl);
      return;
    }

    if (alreadyWarmed && !options.force) return;
    prefetchedNextTrackIdRef.current = nextTrackObj.id;

    prefetchAbortControllerRef.current?.abort();
    const controller = new AbortController();
    prefetchAbortControllerRef.current = controller;

    preResolveTrackStream(nextTrackObj, { signal: controller.signal })
      .then((resolvedUrl) => {
        if (controller.signal.aborted || !resolvedUrl || isPreviewAudioUrl(resolvedUrl)) return;
        warmBuffer(resolvedUrl);
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    warmNextTrackRef.current = warmNextQueueTrack;
  }, [warmNextQueueTrack]);

  const currentTrackId = currentTrack?.id;
  // Warm the #1 Up Next track whenever the active track or queue updates
  useEffect(() => {
    if (!currentTrackId || !playlistQueue || playlistQueue.length === 0) return;
    warmNextQueueTrack({ force: false });
    return () => {
      prefetchAbortControllerRef.current?.abort();
    };
  }, [currentTrackId, playlistQueue, warmNextQueueTrack]);

  // Initialize HTML5 Audio Elements (CORS-enabled primary for Web Audio DSP + plain non-CORS fallback)
  useEffect(() => {
    const createManagedAudio = (useCors) => {
      const el = new Audio();
      if (useCors) el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.volume = volumeRef.current;
      el.playbackRate = playbackSpeedRef.current;
      el.preservesPitch = true;
      el.mozPreservesPitch = true;
      el.webkitPreservesPitch = true;
      el.playsInline = true;
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      return el;
    };

    const audioCors = createManagedAudio(true);
    const audioPlain = createManagedAudio(false);

    // Passive secondary prefetcher to inspect upcoming metadata without saturating background bandwidth
    const prefetchAudio = new Audio();
    prefetchAudio.preload = 'metadata';
    prefetchAudioRef.current = prefetchAudio;

    audioCorsRef.current = audioCors;
    audioPlainRef.current = audioPlain;
    audioRef.current = audioCors;
    isCorsFallbackRef.current = false;

    const handleLoadedMetadata = (ev) => {
      const audio = ev.currentTarget;
      if (audio !== audioRef.current) return;
      // True Track Duration from Full Audio Stream (guard against 30s preview metadata overwriting)
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration) && audio.duration > 35) {
        const trueDur = Math.floor(audio.duration);
        setDuration(trueDur);
        reconcileLyricsForDurationRef.current?.(trueDur);
      } else if (currentTrackRef.current?.duration) {
        setDuration(currentTrackRef.current.duration);
      }
      setIsLoading(false);
      audio.playbackRate = playbackSpeedRef.current || 1.0;

      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession && audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        try {
          navigator.mediaSession.setPositionState({
            duration: Math.max(0, audio.duration),
            playbackRate: audio.playbackRate || 1.0,
            position: Math.min(Math.max(0, audio.currentTime || 0), audio.duration),
          });
        } catch { }
      }
    };

    const handleWaiting = (ev) => {
      if (ev.currentTarget === audioRef.current) setIsLoading(true);
    };
    const handleCanPlay = (ev) => {
      if (ev.currentTarget === audioRef.current) setIsLoading(false);
    };
    const handlePlaying = (ev) => {
      if (ev.currentTarget !== audioRef.current) return;
      setIsPlaying(true);
      setIsLoading(false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    };

    // Direct native timeupdate handler
    const handleTimeUpdate = (ev) => {
      const audio = ev.currentTarget;
      if (audio !== audioRef.current) return;
      if (audio.currentTime != null && !isNaN(audio.currentTime)) {
        const cur = audio.currentTime;
        // Skip heavy full-tree React progress re-renders while app is backgrounded
        if (!document.hidden) {
          setCurrentTime(cur);
        }

        // Genuine listening time accumulator (flushes every 10s, marks play after >=15s listened)
        const tracker = listeningTrackerRef.current;
        if (tracker.track && !audio.paused) {
          const dt = cur - tracker.lastAudioTime;
          if (dt > 0 && dt <= 2.5) {
            tracker.unflushedSeconds += dt;
            tracker.totalTrackSeconds += dt;
            if (tracker.unflushedSeconds >= 10) {
              flushListeningStats();
            }
          }
          tracker.lastAudioTime = cur;
        }

        // A-B Looper boundary check
        const { loopA, loopB, isLooping } = loopRef.current;
        if (isLooping && loopA !== null && loopB !== null && cur >= loopB) {
          audio.currentTime = loopA;
          if (!document.hidden) setCurrentTime(loopA);
          return;
        }

        const crossfade = crossfadeDurationRef.current || 0;
        const curVol = volumeRef.current || 1.0;

        // Smooth Crossfade volume fade-out near track end (only when visible to avoid throttled background timers)
        if (crossfade > 0 && audio.duration > 0 && !document.hidden) {
          const timeLeft = audio.duration - cur;
          if (timeLeft <= crossfade && timeLeft > 0) {
            const factor = Math.max(0, timeLeft / crossfade);
            audio.volume = factor * curVol;
          } else {
            audio.volume = curVol;
          }
        } else if (document.hidden && audio.volume !== curVol) {
          audio.volume = curVol;
        }

        // Proactively pre-resolve & pre-buffer upcoming track once past 70% or <35s remaining
        if (
          audio.duration > 35 &&
          (audio.duration - cur < 35 || cur / audio.duration >= 0.7)
        ) {
          warmNextTrackRef.current?.();
        }
      }
    };

    const handleEnded = (ev) => {
      const audio = ev.currentTarget;
      if (audio !== audioRef.current) return;
      flushListeningStats();
      if (repeatModeRef.current === 'one') {
        listeningTrackerRef.current.lastAudioTime = 0;
        audio.currentTime = 0;
        audio.play().catch(() => { });
      } else {
        handleNextTrackRef.current?.(true);
      }
    };

    const handlePause = (ev) => {
      const audio = ev.currentTarget;
      if (audio !== audioRef.current) return;
      flushListeningStats();
      if (isTrackSwitchingRef.current) return;
      if (isManualPauseRef.current) {
        isManualPauseRef.current = false;
        return;
      }
      if (audio.ended || (audio.duration > 0 && Math.abs(audio.currentTime - audio.duration) < 0.8)) {
        return;
      }
      // Respect OS pause events (e.g. headphone unplug, phone call, lockscreen control) without fighting audio focus
      setIsPlaying(false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    };

    const handleError = (ev) => {
      const audio = ev.currentTarget;
      if (audio !== audioRef.current) return;
      const failedSrc = audio.src;
      console.warn('Audio playback error encountered on stream URL:', failedSrc);

      // If primary CORS-enabled element failed on an HTTP(S) CDN stream, retry transparently on non-CORS element
      if (
        audio === audioCors &&
        !isCorsFallbackRef.current &&
        failedSrc &&
        /^https?:\/\//i.test(failedSrc) &&
        audioPlain
      ) {
        isCorsFallbackRef.current = true;
        isTrackSwitchingRef.current = true;
        try {
          audioCors.pause();
          audioCors.removeAttribute('src');
          audioCors.load();
        } catch { }
        audioRef.current = audioPlain;
        audioPlain.src = failedSrc;
        audioPlain.volume = volumeRef.current || 1.0;
        audioPlain.playbackRate = playbackSpeedRef.current || 1.0;
        isTrackSwitchingRef.current = false;
        audioPlain
          .play()
          .then(() => {
            setIsPlaying(true);
            setIsLoading(false);
          })
          .catch(() => {
            setIsLoading(false);
            setIsPlaying(false);
          });
        return;
      }

      const cur = currentTrackRef.current;
      if (cur) {
        streamCache.delete(getTrackKey(cur));
        const { cleanTitle, cleanArtist } = cleanSearchQuery(cur.title, cur.artist);
        const cleanBase = `${cleanTitle}__${cleanArtist}`.toLowerCase().trim();
        const rawBase = getTrackKey(cur);
        for (const tier of ['96', '160', '320']) {
          streamCache.delete(`${cleanBase}__${tier}`);
          streamCache.delete(`${rawBase}__${tier}`);
        }
        streamCache.delete(cleanBase);
        onPlaybackNoticeRef.current?.(`Stream failed for "${cur.title}" (30s previews disabled)`);
      }
      setIsLoading(false);
      setIsPlaying(false);
    };

    const handleVisibilityChange = () => {
      const activeAudio = audioRef.current;
      if (!document.hidden && activeAudio) {
        if (activeAudio.currentTime != null && !isNaN(activeAudio.currentTime)) {
          setCurrentTime(activeAudio.currentTime);
        }
        if (activeAudio === audioCors) {
          audioEqualizer.ensureActiveDsp();
        }
        if (isPlayingRef.current && activeAudio.paused && !activeAudio.ended && activeAudio.src) {
          activeAudio.play().catch(() => { });
        }
      }
    };

    const audioListeners = [
      ['loadedmetadata', handleLoadedMetadata],
      ['waiting', handleWaiting],
      ['canplay', handleCanPlay],
      ['playing', handlePlaying],
      ['timeupdate', handleTimeUpdate],
      ['ended', handleEnded],
      ['pause', handlePause],
      ['error', handleError],
    ];
    for (const el of [audioCors, audioPlain]) {
      for (const [evt, fn] of audioListeners) {
        el.addEventListener(evt, fn);
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      flushListeningStats();
      playAbortControllerRef.current?.abort();
      radioAbortControllerRef.current?.abort();
      if (fadeTimerRef.current) {
        clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      if (ytTimerRef.current) {
        clearInterval(ytTimerRef.current);
        ytTimerRef.current = null;
      }
      try { ytPlayerRef.current?.destroy?.(); } catch { }
      ytPlayerRef.current = null;
      try { ytContainerRef.current?.remove?.(); } catch { }
      ytContainerRef.current = null;
      audioCors.pause();
      audioPlain.pause();
      if (activeBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        } catch { }
        activeBlobUrlRef.current = null;
      }
      prefetchAudio.src = '';
      for (const el of [audioCors, audioPlain]) {
        for (const [evt, fn] of audioListeners) {
          el.removeEventListener(evt, fn);
        }
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushListeningStats]);

  // Play / Pause Toggle
  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    const cur = currentTrackRef.current || currentTrack;
    if (!cur) return;

    if (activeEngineRef.current === 'youtube' && ytPlayerRef.current) {
      try {
        if (isPlaying) {
          isManualPauseRef.current = true;
          ytPlayerRef.current.pauseVideo?.();
          setIsPlaying(false);
          if ('mediaSession' in navigator) {
            navigator.mediaSession.playbackState = 'paused';
          }
        } else {
          isManualPauseRef.current = false;
          ytPlayerRef.current.playVideo?.();
          setIsPlaying(true);
          if ('mediaSession' in navigator) {
            navigator.mediaSession.playbackState = 'playing';
          }
        }
      } catch {
        playTrackRef.current?.(cur, undefined, false);
      }
      return;
    }

    if (!audio) return;
    if (audio === audioCorsRef.current) {
      audioEqualizer.registerAudioElement(audio);
      audioEqualizer.ensureActiveDsp();
    }

    // If audio is in error, has no src, or failed: force re-resolve and reload!
    if (!audio.src || audio.error) {
      playTrackRef.current?.(cur, undefined, false);
      return;
    }

    if (isPlaying) {
      isManualPauseRef.current = true;
      audio.pause();
      setIsPlaying(false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    } else {
      isManualPauseRef.current = false;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          if ('mediaSession' in navigator) {
            navigator.mediaSession.playbackState = 'playing';
          }
        })
        .catch((err) => {
          console.warn('Playback failed:', err);
          // Try full re-resolution on play failure!
          playTrackRef.current?.(cur, undefined, false);
        });
    }
  }, [isPlaying, currentTrack]);

  // Compute session blacklist: current track + last 40 played tracks FIFO + recent + all tracks sitting in queue
  const getSessionPlayedKeys = useCallback(() => {
    const keys = new Set();
    const cur = currentTrackRef.current || currentTrack;
    if (cur) {
      if (cur.id) keys.add(cur.id);
      keys.add(getTrackKey(cur));
      keys.add(getTrackDedupeKey(cur));
    }
    playedHistoryRef.current.forEach((t) => {
      if (t.id) keys.add(t.id);
      if (t.key) keys.add(t.key);
      if (t.dedupeKey) keys.add(t.dedupeKey);
    });
    (recentlyPlayedRef.current || []).forEach((t) => {
      if (!t) return;
      if (t.id) keys.add(t.id);
      keys.add(getTrackKey(t));
      keys.add(getTrackDedupeKey(t));
    });
    (playlistQueueRef.current || playlistQueue).forEach((t) => {
      if (t.id) keys.add(t.id);
      keys.add(getTrackKey(t));
      keys.add(getTrackDedupeKey(t));
    });
    sessionPlayedRef.current.forEach((k) => keys.add(k));
    return keys;
  }, [currentTrack, playlistQueue]);

  // Smart Auto-Queue (Infinite Non-Repeating Radio Engine):
  // When approaching or reaching end of queue, fetch curated peer tracks and append automatically
  const triggerAutoQueue = useCallback(
    async (seed = currentTrackRef.current, autoPlayNext = false, force = false) => {
      if (isFinitePlaylistRef.current && !force) return;
      if (!seed) return;
      if (isFetchingRadioRef.current && !force) return;

      radioAbortControllerRef.current?.abort();
      const radioController = new AbortController();
      radioAbortControllerRef.current = radioController;
      const radioSeq = ++radioRequestSeqRef.current;
      isFetchingRadioRef.current = true;

      try {
        const blacklist = getSessionPlayedKeys();
        const recs = await fetchSmartRadioRecommendations(seed, blacklist, region || 'ID', {
          signal: radioController.signal,
        });
        if (radioRequestSeqRef.current !== radioSeq || radioController.signal.aborted) {
          return;
        }
        if (recs && recs.length > 0) {
          // Compute fresh items synchronously against live queue ref so React batching never loses autoPlayNext
          const livePrev = playlistQueueRef.current || [];
          const existingIds = new Set(livePrev.map((t) => t.id));
          const existingKeys = new Set(livePrev.map((t) => getTrackKey(t)));
          const existingDedupes = new Set(livePrev.map((t) => getTrackDedupeKey(t)));
          const fresh = recs.filter(
            (t) =>
              !existingIds.has(t.id) &&
              !existingKeys.has(getTrackKey(t)) &&
              !existingDedupes.has(getTrackDedupeKey(t))
          );

          if (fresh.length > 0) {
            const nextQueue = [...livePrev, ...fresh];
            playlistQueueRef.current = nextQueue;
            setPlaylistQueue((prev) => {
              const pIds = new Set(prev.map((t) => t.id));
              const pKeys = new Set(prev.map((t) => getTrackKey(t)));
              const pDedupes = new Set(prev.map((t) => getTrackDedupeKey(t)));
              const filtered = fresh.filter(
                (t) =>
                  !pIds.has(t.id) &&
                  !pKeys.has(getTrackKey(t)) &&
                  !pDedupes.has(getTrackDedupeKey(t))
              );
              return filtered.length > 0 ? [...prev, ...filtered] : prev;
            });
          }

          if (autoPlayNext && fresh.length > 0) {
            playTrackRef.current?.(fresh[0], undefined, true);
          } else if (autoPlayNext) {
            setIsLoading(false);
            setIsPlaying(false);
          }
        } else if (autoPlayNext) {
          setIsLoading(false);
          setIsPlaying(false);
        }
      } catch (e) {
        if (radioController.signal.aborted) return;
        console.warn('Smart Auto-Queue fetch error:', e);
        if (autoPlayNext) {
          setIsLoading(false);
          setIsPlaying(false);
        }
      } finally {
        if (radioRequestSeqRef.current === radioSeq) {
          isFetchingRadioRef.current = false;
        }
      }
    },
    [getSessionPlayedKeys, region]
  );

  // Play specific track by object (100% Full Streams, Zero Cutoff)
  const playTrack = useCallback(
    async (track, queue, fromEnded = false, options = {}) => {
      if (!track) return;
      const audio = audioRef.current;

      // If clicked track is ALREADY current track, toggle play/pause instead of restarting!
      if (
        !fromEnded &&
        currentTrack &&
        (currentTrack.id === track.id ||
          (currentTrack.title?.toLowerCase() === track.title?.toLowerCase() &&
            currentTrack.artist?.toLowerCase() === track.artist?.toLowerCase()))
      ) {
        if (
          (activeEngineRef.current === 'youtube' && !ytPlayerRef.current) ||
          (activeEngineRef.current !== 'youtube' && (!audio || !audio.src || audio.error)) ||
          !isPlayingRef.current
        ) {
          // Re-resolve stream below!
        } else {
          togglePlayPause();
          return;
        }
      }

      // 1. Cancel any previous in-flight stream/lyrics requests and halt old audio immediately
      playAbortControllerRef.current?.abort();
      const abortController = new AbortController();
      playAbortControllerRef.current = abortController;
      const { signal } = abortController;

      const requestId = ++playRequestSeqRef.current;
      if (currentTrackRef.current?.id !== track.id) {
        isTrackSwitchingRef.current = true;
        try {
          if (audio && audio.src) audio.pause();
          if (activeEngineRef.current === 'youtube') ytPlayerRef.current?.pauseVideo?.();
        } catch { }
        isTrackSwitchingRef.current = false;
      }

      currentTrackRef.current = track;
      setCurrentTrack(track);
      setIsPlaying(true);
      setIsLoading(true); // Buffering spinner indicator while stream resolves
      setCurrentTime(0);
      setDuration(track.duration > 0 ? track.duration : 210);

      // Reset A-B looper & per-track lyrics sync offset on new track
      setLoopAState(null);
      setLoopBState(null);
      setIsLooping(false);
      setLyricsOffsetState(readStoredLyricOffset(getTrackDedupeKey(track) || track.id));
      const initialLookupDuration = track.duration > 25 ? Math.round(track.duration) : 0;
      lyricsQueryDurationRef.current = initialLookupDuration;
      lyricsDurationReconciledRef.current = false;

      const shouldResetQueue = Boolean(options?.resetQueue);
      let seededQueue = !shouldResetQueue && queue && Array.isArray(queue) && queue.length > 0 ? queue : null;
      if (seededQueue) {
        radioAbortControllerRef.current?.abort();
        radioRequestSeqRef.current += 1;
        isFetchingRadioRef.current = false;
        playlistQueueRef.current = seededQueue;
        setPlaylistQueue(seededQueue);
        isFinitePlaylistRef.current = Boolean(options?.isFinite);
      } else if (
        shouldResetQueue ||
        playlistQueueRef.current.length === 0 ||
        !playlistQueueRef.current.some((t) => t.id === track.id)
      ) {
        radioAbortControllerRef.current?.abort();
        radioRequestSeqRef.current += 1;
        isFetchingRadioRef.current = false;
        seededQueue = [track];
        playlistQueueRef.current = seededQueue;
        setPlaylistQueue(seededQueue);
        isFinitePlaylistRef.current = false;
      }

      // Track session play history (last 40 played tracks FIFO + normalized keys)
      const tKey = getTrackKey(track);
      const dKey = getTrackDedupeKey(track);
      sessionPlayedRef.current.add(track.id);
      sessionPlayedRef.current.add(tKey);
      sessionPlayedRef.current.add(dKey);

      playedHistoryRef.current = [
        { id: track.id, title: track.title, artist: track.artist, key: tKey, dedupeKey: dKey },
        ...playedHistoryRef.current.filter((item) => item.id !== track.id && item.key !== tKey),
      ].slice(0, 40);

      // Add to recently played (deduplicated)
      setRecentlyPlayed((prev) => {
        const filtered = prev.filter((t) => t.id !== track.id && getTrackDedupeKey(t) !== dKey);
        return [track, ...filtered].slice(0, 25);
      });

      // Flush previous track listening time before switching
      flushListeningStats();
      listeningTrackerRef.current = {
        track,
        lastAudioTime: 0,
        unflushedSeconds: 0,
        totalTrackSeconds: 0,
        playCounted: false,
      };

      // Fetch real synced lyrics from LRCLIB concurrently (request-guarded)
      reconcileLyricsForDurationRef.current = (actualSec) => {
        if (
          lyricsDurationReconciledRef.current ||
          playRequestSeqRef.current !== requestId ||
          signal.aborted ||
          !actualSec ||
          actualSec < 35
        ) {
          return;
        }
        const prevDur = lyricsQueryDurationRef.current || 0;
        if (prevDur > 0 && Math.abs(actualSec - prevDur) < 4) {
          lyricsDurationReconciledRef.current = true;
          return;
        }
        lyricsDurationReconciledRef.current = true;
        lyricsQueryDurationRef.current = actualSec;
        fetchSyncedLyrics(track.artist, track.title, actualSec, signal)
          .then(({ syncedLyrics, plainLyrics }) => {
            if (playRequestSeqRef.current !== requestId || signal.aborted) return;
            setCurrentTrack((prev) =>
              prev && prev.id === track.id
                ? {
                  ...prev,
                  lyrics: syncedLyrics || [],
                  plainLyrics: plainLyrics || null,
                }
                : prev
            );
          })
          .catch(() => { });
      };

      fetchSyncedLyrics(
        track.artist,
        track.title,
        initialLookupDuration,
        signal
      )
        .then(({ syncedLyrics, plainLyrics }) => {
          if (playRequestSeqRef.current !== requestId || signal.aborted) return;
          setCurrentTrack((prev) =>
            prev && prev.id === track.id
              ? {
                ...prev,
                lyrics: syncedLyrics || [],
                plainLyrics: plainLyrics || null,
              }
              : prev
          );
        })
        .catch(() => { });

      // Check if upcoming queue needs proactive replenishment (or immediate fresh radio when queue reset)
      const effectiveQueue = seededQueue || playlistQueueRef.current || playlistQueue;
      const currentIdx = effectiveQueue.findIndex((t) => t.id === track.id);
      if (
        !isFinitePlaylistRef.current &&
        (shouldResetQueue || currentIdx === -1 || effectiveQueue.length - (currentIdx + 1) < 3)
      ) {
        triggerAutoQueue(track, false, shouldResetQueue);
      }

      // Proactively pre-resolve the NEXT track in queue right now so it's ready ahead of time!
      const nextIdx = currentIdx !== -1 ? currentIdx + 1 : -1;
      if (nextIdx !== -1 && nextIdx < effectiveQueue.length) {
        preResolveTrackStream(effectiveQueue[nextIdx]).catch(() => { });
      }

      // Retrieve instant full-length stream URL from cache or resolvedStreamUrl (NEVER 30s previews)
      const cachedFullStream = streamCache.get(getStreamCacheKey(track)) || streamCache.get(tKey);
      let targetStreamUrl =
        (cachedFullStream && !isPreviewAudioUrl(cachedFullStream) ? cachedFullStream : '') ||
        (track.resolvedStreamUrl && !isPreviewAudioUrl(track.resolvedStreamUrl) ? track.resolvedStreamUrl : '') ||
        (track.audioUrl && !isPreviewAudioUrl(track.audioUrl) ? track.audioUrl : '');

      // Always reset primary CORS element as active HTML5 player on new track start
      isCorsFallbackRef.current = false;
      if (audioPlainRef.current) {
        isTrackSwitchingRef.current = true;
        try {
          audioPlainRef.current.pause();
          audioPlainRef.current.removeAttribute('src');
          audioPlainRef.current.load();
        } catch { }
        isTrackSwitchingRef.current = false;
      }
      if (audioCorsRef.current) {
        audioRef.current = audioCorsRef.current;
        audioEqualizer.registerAudioElement(audioCorsRef.current);
      }
      audioEqualizer.ensureActiveDsp();

      // Release previous offline Blob URL if any
      if (activeBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        } catch { }
        activeBlobUrlRef.current = null;
      }

      try {
        if (!targetStreamUrl || track.isOfflineCached || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
          const offlineBlobUrl = await getOfflineTrackUrl(track.id);
          if (playRequestSeqRef.current !== requestId || signal.aborted) return;
          if (offlineBlobUrl) {
            if (offlineBlobUrl.startsWith('blob:')) {
              activeBlobUrlRef.current = offlineBlobUrl;
            }
            targetStreamUrl = offlineBlobUrl;
          }
        }
        if (!targetStreamUrl) {
          const timeoutMs = fromEnded ? 11000 : 13000;
          const resolved = await Promise.race([
            resolveFullAudioStream(track, { signal }),
            new Promise((res) => setTimeout(() => res(''), timeoutMs)),
          ]);
          if (playRequestSeqRef.current !== requestId || signal.aborted) return;
          if (resolved && !isPreviewAudioUrl(resolved)) {
            targetStreamUrl = resolved;
          }
        }

        if (playRequestSeqRef.current !== requestId || signal.aborted) return;

        // STRICT ZERO-PREVIEW RULE: NEVER load 30s Apple/Spotify preview URLs into <audio>
        const finalUrl = targetStreamUrl && !isPreviewAudioUrl(targetStreamUrl) ? targetStreamUrl : '';
        if (!finalUrl) {
          if (audio) {
            try {
              audio.pause();
              audio.removeAttribute('src');
              audio.load();
            } catch { }
          }
          if (activeEngineRef.current === 'youtube') {
            try { ytPlayerRef.current?.pauseVideo?.(); } catch { }
          }
          setIsLoading(false);
          setIsPlaying(false);
          onPlaybackNoticeRef.current?.(`Full audio unavailable for "${track.title}" (30s previews disabled)`);
          if (fromEnded && autoSkipCountRef.current < 3) {
            autoSkipCountRef.current += 1;
            handleNextTrackRef.current?.(true);
          }
          return;
        }
        autoSkipCountRef.current = 0;

        // Tier-2 YouTube Music Official Full Song Engine (`yt://VIDEO_ID`)
        if (isYouTubeStreamRef(finalUrl)) {
          const ytVideoId = extractYouTubeVideoId(finalUrl);
          if (!ytVideoId) {
            setIsLoading(false);
            setIsPlaying(false);
            return;
          }
          if (fadeTimerRef.current) {
            clearInterval(fadeTimerRef.current);
            fadeTimerRef.current = null;
          }
          if (audio) {
            isTrackSwitchingRef.current = true;
            try {
              audio.pause();
              audio.removeAttribute('src');
              audio.load();
            } catch { }
            isTrackSwitchingRef.current = false;
          }

          activeEngineRef.current = 'youtube';
          activeYtVideoIdRef.current = ytVideoId;
          activeYtRequestIdRef.current = requestId;
          activeYtFromEndedRef.current = Boolean(fromEnded);

          const YT = await loadYouTubeIframeApi();
          if (playRequestSeqRef.current !== requestId || signal.aborted) return;

          if (!ytContainerRef.current && typeof document !== 'undefined') {
            const container = document.createElement('div');
            container.setAttribute('aria-hidden', 'true');
            container.style.cssText =
              'position:fixed;left:-9999px;bottom:0;width:1px;height:1px;opacity:0.001;pointer-events:none;overflow:hidden;';
            const mount = document.createElement('div');
            container.appendChild(mount);
            document.body.appendChild(container);
            ytContainerRef.current = container;
          }

          const startPollLoop = () => {
            if (ytTimerRef.current) clearInterval(ytTimerRef.current);
            ytTimerRef.current = setInterval(() => {
              if (activeEngineRef.current !== 'youtube' || !ytPlayerRef.current) return;
              try {
                const state = ytPlayerRef.current.getPlayerState?.();
                const cur = Number(ytPlayerRef.current.getCurrentTime?.() || 0);
                const ytDur = Number(ytPlayerRef.current.getDuration?.() || 0);
                if (ytDur > 35) {
                  setDuration(Math.floor(ytDur));
                }
                if (state === 1) {
                  if (!document.hidden) setCurrentTime(cur);
                  const tracker = listeningTrackerRef.current;
                  if (tracker.track) {
                    const dt = cur - tracker.lastAudioTime;
                    if (dt > 0 && dt <= 2.5) {
                      tracker.unflushedSeconds += dt;
                      tracker.totalTrackSeconds += dt;
                      if (tracker.unflushedSeconds >= 10) flushListeningStats();
                    }
                    tracker.lastAudioTime = cur;
                  }
                  if (ytDur > 35 && (ytDur - cur < 35 || cur / ytDur >= 0.7)) {
                    warmNextTrackRef.current?.();
                  }
                  const { loopA: lA, loopB: lB, isLooping: lOn } = loopRef.current;
                  if (lOn && lA !== null && lB !== null && cur >= lB) {
                    ytPlayerRef.current.seekTo?.(lA, true);
                    if (!document.hidden) setCurrentTime(lA);
                  }
                }
              } catch { }
            }, 250);
          };

          const applyYtControls = (player) => {
            try {
              if (isMutedRef.current || volumeRef.current === 0) {
                player.mute?.();
              } else {
                player.unMute?.();
                player.setVolume?.(Math.round((volumeRef.current || 0.8) * 100));
              }
              player.setPlaybackRate?.(playbackSpeedRef.current || 1.0);
            } catch { }
          };

          if (!ytPlayerRef.current) {
            const mountEl = ytContainerRef.current?.firstChild;
            if (!mountEl) return;
            ytPlayerRef.current = new YT.Player(mountEl, {
              height: '1',
              width: '1',
              videoId: ytVideoId,
              host: 'https://www.youtube.com',
              playerVars: {
                autoplay: 1,
                controls: 0,
                disablekb: 1,
                enablejsapi: 1,
                fs: 0,
                iv_load_policy: 3,
                modestbranding: 1,
                playsinline: 1,
                rel: 0,
                ...(typeof window !== 'undefined' && /^https?:/i.test(window.location?.protocol || '')
                  ? { origin: window.location.origin }
                  : {}),
              },
              events: {
                onReady: (e) => {
                  if (
                    activeEngineRef.current !== 'youtube' ||
                    activeYtRequestIdRef.current !== playRequestSeqRef.current
                  ) {
                    try { e.target.pauseVideo?.(); } catch { }
                    return;
                  }
                  applyYtControls(e.target);
                  try { e.target.playVideo?.(); } catch { }
                  startPollLoop();
                },
                onStateChange: (e) => {
                  if (
                    activeEngineRef.current !== 'youtube' ||
                    activeYtRequestIdRef.current !== playRequestSeqRef.current
                  ) {
                    return;
                  }
                  const state = e.data;
                  if (state === 1) {
                    const ytDur = Number(e.target.getDuration?.() || 0);
                    if (ytDur > 35) {
                      const trueDur = Math.floor(ytDur);
                      setDuration(trueDur);
                      reconcileLyricsForDurationRef.current?.(trueDur);
                    }
                    setIsPlaying(true);
                    setIsLoading(false);
                    if ('mediaSession' in navigator) {
                      navigator.mediaSession.playbackState = 'playing';
                    }
                  } else if (state === 3) {
                    setIsLoading(true);
                  } else if (state === 2) {
                    flushListeningStats();
                    if (!isTrackSwitchingRef.current) setIsPlaying(false);
                  } else if (state === 0) {
                    flushListeningStats();
                    if (repeatModeRef.current === 'one') {
                      listeningTrackerRef.current.lastAudioTime = 0;
                      e.target.seekTo?.(0, true);
                      e.target.playVideo?.();
                    } else {
                      handleNextTrackRef.current?.(true);
                    }
                  }
                },
                onError: () => {
                  if (
                    activeEngineRef.current !== 'youtube' ||
                    activeYtRequestIdRef.current !== playRequestSeqRef.current
                  ) {
                    return;
                  }
                  const cur = currentTrackRef.current;
                  if (cur) {
                    streamCache.delete(getTrackKey(cur));
                    streamCache.delete(getStreamCacheKey(cur));
                  }
                  setIsLoading(false);
                  setIsPlaying(false);
                  onPlaybackNoticeRef.current?.(`Stream unavailable for "${currentTrackRef.current?.title || 'track'}"`);
                  if (activeYtFromEndedRef.current && autoSkipCountRef.current < 3) {
                    autoSkipCountRef.current += 1;
                    handleNextTrackRef.current?.(true);
                  }
                },
              },
            });
          } else {
            applyYtControls(ytPlayerRef.current);
            ytPlayerRef.current.loadVideoById?.({ videoId: ytVideoId, startSeconds: 0 });
            ytPlayerRef.current.playVideo?.();
            startPollLoop();
          }

          if (playRequestSeqRef.current === requestId && !signal.aborted) {
            setCurrentTrack((prev) => (prev?.id === track.id ? { ...prev, audioUrl: finalUrl } : prev));
          }
          return;
        }

        // Tier-1 HTML5 Audio Engine: halt YouTube engine if active
        if (activeEngineRef.current === 'youtube') {
          activeEngineRef.current = 'html5';
          activeYtVideoIdRef.current = '';
          if (ytTimerRef.current) {
            clearInterval(ytTimerRef.current);
            ytTimerRef.current = null;
          }
          try { ytPlayerRef.current?.pauseVideo?.(); } catch { }
        }
        activeEngineRef.current = 'html5';
        const activeHtmlAudio = audioCorsRef.current || audio;
        audioRef.current = activeHtmlAudio;

        if (activeHtmlAudio && finalUrl) {
          if (fadeTimerRef.current) {
            clearInterval(fadeTimerRef.current);
            fadeTimerRef.current = null;
          }
          if (activeHtmlAudio.src !== finalUrl) {
            activeHtmlAudio.src = finalUrl;
            activeHtmlAudio.playbackRate = playbackSpeedRef.current || 1.0;
            activeHtmlAudio.currentTime = 0;

            const curVol = volumeRef.current || 1.0;
            const crossfade = crossfadeDurationRef.current || 0;

            if (crossfade > 0 && !document.hidden) {
              activeHtmlAudio.volume = 0;
              activeHtmlAudio
                .play()
                .then(() => {
                  if (playRequestSeqRef.current !== requestId || signal.aborted) return;
                  setIsPlaying(true);
                  setIsLoading(false);
                  let step = 0;
                  const totalSteps = 15;
                  const stepMs = 100;
                  if (fadeTimerRef.current) clearInterval(fadeTimerRef.current);
                  fadeTimerRef.current = setInterval(() => {
                    if (playRequestSeqRef.current !== requestId || signal.aborted) {
                      clearInterval(fadeTimerRef.current);
                      fadeTimerRef.current = null;
                      return;
                    }
                    step++;
                    if (audioRef.current && step <= totalSteps) {
                      audioRef.current.volume = Math.min(curVol, (step / totalSteps) * curVol);
                    } else {
                      if (fadeTimerRef.current) {
                        clearInterval(fadeTimerRef.current);
                        fadeTimerRef.current = null;
                      }
                      if (audioRef.current) audioRef.current.volume = curVol;
                    }
                  }, stepMs);
                })
                .catch((err) => {
                  if (playRequestSeqRef.current !== requestId) return;
                  console.warn('Playback error:', err);
                  setIsLoading(false);
                });
            } else {
              activeHtmlAudio.volume = curVol;
              activeHtmlAudio
                .play()
                .then(() => {
                  if (playRequestSeqRef.current !== requestId || signal.aborted) return;
                  setIsPlaying(true);
                  setIsLoading(false);
                  if ('mediaSession' in navigator) {
                    navigator.mediaSession.playbackState = 'playing';
                  }
                })
                .catch((err) => {
                  if (playRequestSeqRef.current !== requestId || signal.aborted) return;
                  console.warn('Playback error, retrying once:', err);
                  setTimeout(() => {
                    if (
                      playRequestSeqRef.current === requestId &&
                      !signal.aborted &&
                      audioRef.current &&
                      currentTrackRef.current?.id === track.id
                    ) {
                      audioRef.current
                        .play()
                        .then(() => {
                          if (playRequestSeqRef.current !== requestId) return;
                          setIsPlaying(true);
                          setIsLoading(false);
                        })
                        .catch(() => {
                          if (playRequestSeqRef.current !== requestId) return;
                          setIsPlaying(false);
                          setIsLoading(false);
                        });
                    } else if (playRequestSeqRef.current === requestId) {
                      setIsLoading(false);
                    }
                  }, 250);
                });
            }
          } else {
            if (activeHtmlAudio.paused) {
              activeHtmlAudio.play().catch(() => { });
            }
            setIsPlaying(true);
            setIsLoading(false);
          }
        }

        if (playRequestSeqRef.current === requestId && !signal.aborted) {
          setCurrentTrack((prev) => (prev?.id === track.id ? { ...prev, audioUrl: finalUrl } : prev));
        }
      } catch (err) {
        if (playRequestSeqRef.current === requestId && !signal.aborted) {
          console.warn('Stream resolution error:', err);
          setIsLoading(false);
        }
      }
    },
    [playlistQueue, triggerAutoQueue, togglePlayPause, currentTrack, flushListeningStats]
  );

  // Next Track with Smart Auto-Queue trigger
  const handleNextTrack = useCallback(
    (fromEnded = false) => {
      const curTrack = currentTrackRef.current || currentTrack;
      if (!curTrack) return;
      const liveQueue = playlistQueueRef.current || playlistQueue;
      const queue = liveQueue.length > 0 ? liveQueue : [curTrack];
      const currentIndex = queue.findIndex((t) => t.id === curTrack.id);
      const shuffle = isShuffleRef.current;
      const repMode = repeatModeRef.current;

      // Shuffle mode
      if (shuffle) {
        const remaining = queue.filter((t, idx) => idx > currentIndex);
        if (remaining.length > 0) {
          const next = remaining[Math.floor(Math.random() * remaining.length)];
          playTrack(next, undefined, fromEnded);
          if (!isFinitePlaylistRef.current && remaining.length < 3) {
            triggerAutoQueue(next, false);
          }
        } else if (repMode === 'all') {
          const randomTrack = queue[Math.floor(Math.random() * queue.length)];
          playTrack(randomTrack, undefined, fromEnded);
        } else {
          // End of queue without repeat: NEVER loop back to played tracks.
          triggerAutoQueue(curTrack, true, true);
        }
        return;
      }

      // Normal Sequential Progression
      if (currentIndex >= 0 && currentIndex < queue.length - 1) {
        const nextSong = queue[currentIndex + 1];
        playTrack(nextSong, undefined, fromEnded);

        if (!isFinitePlaylistRef.current && queue.length - (currentIndex + 2) < 3) {
          triggerAutoQueue(nextSong, false);
        }
      } else if (repMode === 'all') {
        playTrack(queue[0], undefined, fromEnded);
      } else {
        // Reached end of queue with repeat OFF: strictly advance to Infinite Radio, zero loop back!
        triggerAutoQueue(curTrack, true, true);
      }
    },
    [playlistQueue, currentTrack, playTrack, triggerAutoQueue]
  );

  // Insert track as next in queue
  const playNextInQueue = useCallback((track) => {
    if (!track) return;
    setPlaylistQueue((prev) => {
      const filtered = prev.filter((t) => t.id !== track.id);
      const currIdx = currentTrack ? filtered.findIndex((t) => t.id === currentTrack.id) : -1;
      if (currIdx === -1) {
        return currentTrack ? [currentTrack, track, ...filtered] : [track, ...filtered];
      }
      const updated = [...filtered];
      updated.splice(currIdx + 1, 0, track);
      return updated;
    });
  }, [currentTrack]);

  const moveQueueTrack = useCallback((fromIndex, toIndex) => {
    setPlaylistQueue((prev) => {
      if (fromIndex < 0 || fromIndex >= prev.length || toIndex < 0 || toIndex >= prev.length) {
        return prev;
      }
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  }, []);

  const removeQueueTrack = useCallback((trackId) => {
    setPlaylistQueue((prev) => prev.filter((t) => t.id !== trackId));
  }, []);

  const clearQueue = useCallback(() => {
    setPlaylistQueue((prev) => prev.filter((t) => t.id === currentTrack?.id));
  }, [currentTrack?.id]);

  // Previous Track
  const handlePrevTrack = useCallback(() => {
    const audio = audioRef.current;
    if (!currentTrack) return;
    const activeTime =
      activeEngineRef.current === 'youtube'
        ? Number(ytPlayerRef.current?.getCurrentTime?.() || 0)
        : Number(audio?.currentTime || 0);
    if (activeTime > 3) {
      if (activeEngineRef.current === 'youtube') {
        ytPlayerRef.current?.seekTo?.(0, true);
      } else if (audio) {
        audio.currentTime = 0;
      }
      setCurrentTime(0);
      return;
    }

    const queue = playlistQueue.length > 0 ? playlistQueue : [currentTrack];
    const currentIndex = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIndex = (currentIndex - 1 + queue.length) % queue.length;
    const prevTrack = queue[prevIndex] || queue[0];
    if (prevTrack) playTrack(prevTrack);
  }, [playlistQueue, currentTrack, playTrack]);

  // Seek
  const seekTo = useCallback(
    (seconds) => {
      if (activeEngineRef.current === 'youtube' && ytPlayerRef.current) {
        const ytDur = Number(ytPlayerRef.current.getDuration?.() || duration || 0);
        const clamped = Math.max(0, Math.min(seconds, ytDur || seconds));
        ytPlayerRef.current.seekTo?.(clamped, true);
        setCurrentTime(clamped);
        return;
      }
      const audio = audioRef.current;
      if (audio) {
        const clamped = Math.max(0, Math.min(seconds, audio.duration || duration));
        audio.currentTime = clamped;
        setCurrentTime(clamped);
      }
    },
    [duration]
  );

  useEffect(() => {
    togglePlayPauseRef.current = togglePlayPause;
    playTrackRef.current = playTrack;
    handleNextTrackRef.current = handleNextTrack;
    handlePrevTrackRef.current = handlePrevTrack;
    seekToRef.current = seekTo;
  }, [togglePlayPause, playTrack, handleNextTrack, handlePrevTrack, seekTo]);

  // Playback Speed with Strict Pitch-Locking
  const setPlaybackSpeed = useCallback((speed) => {
    const val = Number(speed) || 1.0;
    setPlaybackSpeedState(val);
    if (audioRef.current) {
      audioRef.current.preservesPitch = true;
      audioRef.current.mozPreservesPitch = true;
      audioRef.current.webkitPreservesPitch = true;
      audioRef.current.playbackRate = val;
    }
    try {
      ytPlayerRef.current?.setPlaybackRate?.(val);
    } catch { }
  }, []);

  // A-B Looper Controls
  const setLoopA = useCallback((time) => {
    const liveCur =
      activeEngineRef.current === 'youtube'
        ? Number(ytPlayerRef.current?.getCurrentTime?.() || 0)
        : Number(audioRef.current?.currentTime || 0);
    const target = time !== undefined ? time : liveCur;
    setLoopAState(Math.floor(target * 10) / 10);
    setIsLooping(true);
  }, []);

  const setLoopB = useCallback((time) => {
    const liveCur =
      activeEngineRef.current === 'youtube'
        ? Number(ytPlayerRef.current?.getCurrentTime?.() || 0)
        : Number(audioRef.current?.currentTime || 0);
    const target = time !== undefined ? time : liveCur;
    setLoopBState(Math.floor(target * 10) / 10);
    setIsLooping(true);
  }, []);

  const clearLoop = useCallback(() => {
    setLoopAState(null);
    setLoopBState(null);
    setIsLooping(false);
  }, []);

  const toggleLooping = useCallback(() => {
    setIsLooping((prev) => !prev);
  }, []);

  // Web Audio Isolator Mode Switcher
  const setIsolatorMode = useCallback((mode) => {
    setIsolatorModeState(mode);
    audioEqualizer.setIsolatorMode(mode);
  }, []);

  // Volume
  const setVolume = useCallback((val) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
    try {
      if (clamped === 0) ytPlayerRef.current?.mute?.();
      else {
        ytPlayerRef.current?.unMute?.();
        ytPlayerRef.current?.setVolume?.(Math.round(clamped * 100));
      }
    } catch { }
    setIsMuted(clamped === 0);
  }, []);

  const toggleMute = useCallback(() => {
    if (isMuted) {
      setIsMuted(false);
      if (audioRef.current) audioRef.current.volume = volume || 0.8;
      try {
        ytPlayerRef.current?.unMute?.();
        ytPlayerRef.current?.setVolume?.(Math.round((volume || 0.8) * 100));
      } catch { }
    } else {
      setIsMuted(true);
      if (audioRef.current) audioRef.current.volume = 0;
      try {
        ytPlayerRef.current?.mute?.();
      } catch { }
    }
  }, [isMuted, volume]);

  // Toggle Like with Full Track Object Persistence (never stores placeholder ghost entries)
  const toggleLike = useCallback(
    (trackOrId) => {
      const targetId = typeof trackOrId === 'object' ? trackOrId?.id : trackOrId;
      if (!targetId) return;

      const resolvedTrack =
        typeof trackOrId === 'object'
          ? trackOrId
          : currentTrack?.id === targetId
            ? currentTrack
            : playlistQueue.find((t) => t.id === targetId) ||
            recentlyPlayed.find((t) => t.id === targetId) ||
            null;

      setLikedTracks((prev) => {
        const exists = prev.some((t) => t.id === targetId);
        if (exists) {
          return prev.filter((t) => t.id !== targetId);
        }
        if (!resolvedTrack || !resolvedTrack.title) {
          return prev;
        }
        return [resolvedTrack, ...prev];
      });
    },
    [currentTrack, playlistQueue, recentlyPlayed]
  );

  // Time formatters
  const formatTime = (seconds) => {
    if (isNaN(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const formatRemainingTime = (current, total) => {
    const remaining = Math.max(0, (total || 0) - (current || 0));
    return `-${formatTime(remaining)}`;
  };

  // Native Lockscreen Controls via MediaSession API (iOS & Android System Media Center)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    try {
      const coverUrl = currentTrack.cover || '';
      const artworkList = coverUrl
        ? [
          { src: coverUrl, sizes: '96x96', type: 'image/jpeg' },
          { src: coverUrl, sizes: '128x128', type: 'image/jpeg' },
          { src: coverUrl, sizes: '192x192', type: 'image/jpeg' },
          { src: coverUrl, sizes: '256x256', type: 'image/jpeg' },
          { src: coverUrl, sizes: '384x384', type: 'image/jpeg' },
          { src: coverUrl, sizes: '512x512', type: 'image/jpeg' },
        ]
        : [];

      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title || 'Unknown Track',
        artist: currentTrack.artist || 'Unknown Artist',
        album: currentTrack.album || 'Octav',
        artwork: artworkList,
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      if ('setPositionState' in navigator.mediaSession && duration > 0) {
        try {
          const livePos =
            activeEngineRef.current === 'youtube'
              ? Number(ytPlayerRef.current?.getCurrentTime?.() || 0)
              : Number(audioRef.current?.currentTime || 0);
          navigator.mediaSession.setPositionState({
            duration: Math.max(0, duration),
            playbackRate: playbackSpeedRef.current || 1.0,
            position: Math.min(Math.max(0, livePos), duration),
          });
        } catch { }
      }
    } catch (e) {
      console.warn('MediaSession metadata error:', e);
    }
  }, [currentTrack, isPlaying, duration]);

  // Persistent MediaSession action handlers (registered once on mount for iOS & Android lockscreen resilience)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        togglePlayPauseRef.current?.();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        togglePlayPauseRef.current?.();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        handlePrevTrackRef.current?.();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        handleNextTrackRef.current?.(false);
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime != null) {
          seekToRef.current?.(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const skip = details.seekOffset || 10;
        const cur =
          activeEngineRef.current === 'youtube'
            ? Number(ytPlayerRef.current?.getCurrentTime?.() || 0)
            : Number(audioRef.current?.currentTime || 0);
        seekToRef.current?.(Math.max(0, cur - skip));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const skip = details.seekOffset || 10;
        const cur =
          activeEngineRef.current === 'youtube'
            ? Number(ytPlayerRef.current?.getCurrentTime?.() || 0)
            : Number(audioRef.current?.currentTime || 0);
        const dur =
          activeEngineRef.current === 'youtube'
            ? Number(ytPlayerRef.current?.getDuration?.() || 0)
            : Number(audioRef.current?.duration || 0);
        seekToRef.current?.(Math.min(dur, cur + skip));
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        isManualPauseRef.current = true;
        audioRef.current?.pause();
        try { ytPlayerRef.current?.pauseVideo?.(); } catch { }
        setIsPlaying(false);
      });
    } catch (e) {
      console.warn('MediaSession handler registration error:', e);
    }
  }, []);

  const setLyricsOffset = useCallback(
    (nextOffset) => {
      const clamped = Math.max(-15, Math.min(15, Math.round(Number(nextOffset || 0) * 10) / 10));
      setLyricsOffsetState(clamped);
      const cur = currentTrackRef.current;
      if (cur) {
        writeStoredLyricOffset(getTrackDedupeKey(cur) || cur.id, clamped);
      }
    },
    []
  );

  return {
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    lyricsOffset,
    setLyricsOffset,
    progress: duration > 0 ? currentTime / duration : 0,
    volume,
    isMuted,
    isShuffle,
    setIsShuffle,
    repeatMode,
    setRepeatMode,
    playbackSpeed,
    setPlaybackSpeed,
    playlistQueue,
    moveQueueTrack,
    removeQueueTrack,
    clearQueue,
    isLiked,
    likedTracks,
    likedTrackIds,
    recentlyPlayed,
    togglePlayPause,
    playTrack,
    playNextInQueue,
    nextTrack: handleNextTrack,
    prevTrack: handlePrevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleLike,
    formatTime,
    formatRemainingTime,

    // Jam Studio Looper & Isolators
    loopA,
    loopB,
    isLooping,
    setLoopA,
    setLoopB,
    clearLoop,
    toggleLooping,
    isolatorMode,
    setIsolatorMode,

    // Crossfade & Auto-queue
    crossfadeDuration,
    setCrossfadeDuration,
    triggerAutoQueue,
  };
}
