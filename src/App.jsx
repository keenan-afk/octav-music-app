import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { WifiOff } from 'lucide-react';
import { LiquidGlassFilter } from './components/LiquidGlassFilter';
import { AmbientCanvas } from './components/AmbientCanvas';
import { MiniPlayerIsland } from './components/MiniPlayerIsland';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { FloatingTabDock } from './components/FloatingTabDock';
import { DynamicIslandLyrics } from './components/DynamicIslandLyrics';
import { HomeView } from './components/HomeView';
import { Toast } from './components/Toast';
import { useAuth } from './context/useAuth';
import { useAudioController } from './hooks/useAudioController';
import { usePlaylists } from './hooks/usePlaylists';
import { useFollowedArtists } from './hooks/useFollowedArtists';
import { useRegion } from './hooks/useRegion';
import { useTheme } from './hooks/useTheme';
import {
  getStoredAppIcon,
  setStoredAppIcon,
  applyAppIconToDocument,
} from './services/appIconService';
import { loadIslandConfig, saveIslandConfig } from './services/dynamicIslandConfig';
import { getSyncedLyricState } from './services/lyricsApi';
import {
  syncNativePlaybackState,
  addNativeMediaCommandListener,
  requestNotificationPermissionIfNeeded,
} from './services/androidNativeService';

const PlaylistDetailView = lazy(() => import('./components/PlaylistDetailView'));
const SearchView = lazy(() => import('./components/SearchView'));
const LibraryView = lazy(() => import('./components/LibraryView'));
const TopChartsView = lazy(() => import('./components/TopChartsView'));
const ActionSheet = lazy(() => import('./components/ActionSheet'));
const CreatePlaylistModal = lazy(() => import('./components/CreatePlaylistModal'));
const ArtistProfileSheet = lazy(() => import('./components/ArtistProfileSheet'));
const ProfileDrawer = lazy(() => import('./components/ProfileDrawer'));
const SettingsDrawer = lazy(() => import('./components/SettingsDrawer'));
const QueueSheet = lazy(() => import('./components/QueueSheet'));
const PracticeStudioModal = lazy(() => import('./components/PracticeStudioModal'));
const AudioEQModal = lazy(() => import('./components/AudioEQModal'));
const LyricsShareModal = lazy(() => import('./components/LyricsShareModal'));
const PosterModal = lazy(() => import('./components/PosterModal'));
const StatsModal = lazy(() => import('./components/StatsModal'));
const AuthModal = lazy(() => import('./components/AuthModal'));

export function App() {
  const { user } = useAuth();
  const { region, toggleRegion } = useRegion();
  const { themeMode, setThemeMode, isLight } = useTheme();
  const [appIconId, setAppIconId] = useState(() => getStoredAppIcon());
  const [islandConfig, setIslandConfig] = useState(() => loadIslandConfig());

  useEffect(() => {
    applyAppIconToDocument(appIconId);
  }, [appIconId]);

  const handleChangeAppIcon = useCallback((nextId) => {
    const applied = setStoredAppIcon(nextId);
    setAppIconId(applied.id);
  }, []);

  const handleUpdateIslandConfig = useCallback((patch) => {
    setIslandConfig((prev) => saveIslandConfig({ ...prev, ...patch }));
  }, []);

  // Single-Instance Toast State (Strictly one toast, never loops or auto-refires)
  const [toast, setToast] = useState(null);
  const showToast = useCallback((message) => {
    if (!message) return;
    setToast({ id: Date.now(), message });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const audio = useAudioController(user, region, showToast);
  const playlistsManager = usePlaylists(user);
  const followedManager = useFollowedArtists(user);

  const [activeTab, setActiveTab] = useState('home');
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [libraryFilter, setLibraryFilter] = useState('Playlists');
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  // Artist Discography Sheet
  const [selectedArtist, setSelectedArtist] = useState(null);
  const [isArtistSheetOpen, setIsArtistSheetOpen] = useState(false);

  // Left Account Drawer & Right Settings Drawer
  const [isProfileDrawerOpen, setIsProfileDrawerOpen] = useState(false);
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);

  // Modals & Sheets
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [actionTrack, setActionTrack] = useState(null);
  const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState(false);
  const [isPracticeStudioOpen, setIsPracticeStudioOpen] = useState(false);
  const [isAudioEQOpen, setIsAudioEQOpen] = useState(false);
  const [isLyricsShareOpen, setIsLyricsShareOpen] = useState(false);
  const [isPosterModalOpen, setIsPosterModalOpen] = useState(false);
  const [posterTrack, setPosterTrack] = useState(null);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isRecapModalOpen, setIsRecapModalOpen] = useState(false);

  // Sleep Timer State
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState(0);
  const [sleepTimerEndTime, setSleepTimerEndTime] = useState(null);
  const [sleepTimerRemainingText, setSleepTimerRemainingText] = useState(null);

  const openActionSheet = useCallback((track) => {
    setActionTrack(track || audio.currentTrack);
    setIsActionSheetOpen(true);
  }, [audio.currentTrack]);

  const handleToggleRegion = useCallback(() => {
    toggleRegion();
    showToast(region === 'ID' ? 'Switched to Global Catalog (US)' : 'Switched to Indonesian Catalog (ID)');
  }, [region, toggleRegion, showToast]);

  const handleOpenArtist = useCallback((artist) => {
    setSelectedArtist(artist);
    setIsArtistSheetOpen(true);
  }, []);

  // Stable refs for audio controller in interval/timeout effects
  const isAudioPlayingRef = useRef(audio.isPlaying);
  const togglePlayPauseRef = useRef(audio.togglePlayPause);
  useEffect(() => {
    isAudioPlayingRef.current = audio.isPlaying;
    togglePlayPauseRef.current = audio.togglePlayPause;
  }, [audio.isPlaying, audio.togglePlayPause]);

  // Handle sleep timer setup
  const handleSetSleepTimer = useCallback((minutes) => {
    if (minutes === 0 || !minutes) {
      setSleepTimerMinutes(0);
      setSleepTimerEndTime(null);
      setSleepTimerRemainingText(null);
    } else if (minutes === 'end') {
      setSleepTimerMinutes('end');
      setSleepTimerEndTime(null);
      setSleepTimerRemainingText('End of track');
    } else {
      setSleepTimerMinutes(minutes);
      const endTime = Date.now() + minutes * 60 * 1000;
      setSleepTimerEndTime(endTime);
    }
  }, []);

  // Sleep timer countdown effect (Guarded: strictly runs on sleepTimerEndTime, no loops)
  useEffect(() => {
    if (!sleepTimerEndTime) return;

    const interval = setInterval(() => {
      const remainingMs = sleepTimerEndTime - Date.now();
      if (remainingMs <= 0) {
        clearInterval(interval);
        setSleepTimerMinutes(0);
        setSleepTimerEndTime(null);
        setSleepTimerRemainingText(null);
        if (isAudioPlayingRef.current) {
          togglePlayPauseRef.current();
        }
        showToast('Sleep timer finished: audio paused');
      } else {
        const remainingSec = Math.ceil(remainingMs / 1000);
        const mins = Math.floor(remainingSec / 60);
        const secs = remainingSec % 60;
        setSleepTimerRemainingText(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [sleepTimerEndTime, showToast]);

  // Handle end-of-track sleep timer (Guarded)
  useEffect(() => {
    if (sleepTimerMinutes === 'end' && audio.duration > 0 && audio.currentTime >= audio.duration - 0.5) {
      const timer = setTimeout(() => {
        if (isAudioPlayingRef.current) {
          togglePlayPauseRef.current();
        }
        setSleepTimerMinutes(0);
        setSleepTimerRemainingText(null);
        showToast('Track ended: audio paused');
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [sleepTimerMinutes, audio.currentTime, audio.duration, showToast]);

  const handleOpenPlaylist = (playlist) => {
    setSelectedPlaylist(playlist);
  };

  const handleBackFromPlaylist = () => {
    setSelectedPlaylist(null);
  };

  const handleCreatePlaylist = (title, desc) => {
    const created = playlistsManager.createPlaylist(title, desc);
    showToast(`Created playlist "${created.title}"`);
    setSelectedPlaylist(created);
    setActiveTab('library');
  };

  // Find active playlist if custom or Liked Songs collection
  const currentActivePlaylist = useMemo(() => {
    if (!selectedPlaylist) return null;
    if (selectedPlaylist.isLikedCollection) {
      return {
        ...selectedPlaylist,
        tracks: audio.likedTracks,
        cover: audio.likedTracks[0]?.cover || '',
        trackCount: audio.likedTracks.length,
        subtitle: `Playlist • ${audio.likedTracks.length} songs`,
      };
    }
    if (selectedPlaylist.isCustom) {
      return (
        playlistsManager.customPlaylists.find((p) => p.id === selectedPlaylist.id) ||
        selectedPlaylist
      );
    }
    return selectedPlaylist;
  }, [selectedPlaylist, playlistsManager.customPlaylists, audio.likedTracks]);

  const showDynamicIsland = Boolean(islandConfig.enabled && audio.currentTrack && !isExpanded);

  // Sync live playback + active lyric line to Android Foreground Service & System Dynamic Island
  const requestedNotifPermRef = useRef(false);
  const lastNativeSigRef = useRef('');
  const nativeLyricState = useMemo(
    () =>
      getSyncedLyricState(
        audio.currentTrack?.lyrics,
        audio.currentTime,
        audio.lyricsOffset
      ),
    [audio.currentTrack?.lyrics, audio.currentTime, audio.lyricsOffset]
  );

  useEffect(() => {
    const track = audio.currentTrack;
    if (!track) return;
    if (audio.isPlaying && !requestedNotifPermRef.current) {
      requestedNotifPermRef.current = true;
      requestNotificationPermissionIfNeeded();
    }
    const activeLyricText = nativeLyricState.activeLine?.text
      ? nativeLyricState.activeLine.text
      : nativeLyricState.isIntro
      ? `${track.title} • Intro`
      : track.title || '';

    const lyricsList = Array.isArray(track.lyrics) ? track.lyrics : [];
    const sig = [
      track.id,
      track.title,
      track.artist,
      audio.isPlaying ? '1' : '0',
      activeLyricText,
      lyricsList.length,
      Number(audio.lyricsOffset || 0).toFixed(2),
      Number(audio.playbackSpeed || 1).toFixed(2),
      islandConfig.enabled && islandConfig.outsideApp ? '1' : '0',
      islandConfig.fitCamera ? '1' : '0',
      islandConfig.content || 'cover_lyric',
      islandConfig.style,
      islandConfig.cameraGap,
    ].join('|');

    if (sig === lastNativeSigRef.current) return;
    lastNativeSigRef.current = sig;

    syncNativePlaybackState({
      title: track.title,
      artist: track.artist,
      cover: track.cover,
      lyric: activeLyricText,
      lyrics: lyricsList,
      lyricsOffset: audio.lyricsOffset,
      playbackRate: audio.playbackSpeed,
      isPlaying: audio.isPlaying,
      duration: audio.duration,
      currentTime: audio.currentTime,
      overlayEnabled: Boolean(islandConfig.enabled && islandConfig.outsideApp),
      fitCamera: islandConfig.fitCamera !== false,
      contentMode: islandConfig.content || 'cover_lyric',
      pillStyle: islandConfig.style,
      cameraGap: islandConfig.cameraGap,
    });
  }, [
    audio.currentTrack,
    audio.isPlaying,
    audio.duration,
    audio.currentTime,
    audio.lyricsOffset,
    audio.playbackSpeed,
    nativeLyricState,
    islandConfig.enabled,
    islandConfig.outsideApp,
    islandConfig.fitCamera,
    islandConfig.content,
    islandConfig.style,
    islandConfig.cameraGap,
  ]);

  const audioActionsRef = useRef(audio);
  useEffect(() => {
    audioActionsRef.current = audio;
  }, [audio]);

  useEffect(() => {
    return addNativeMediaCommandListener((action) => {
      const ctrl = audioActionsRef.current;
      if (!ctrl) return;
      if (action === 'toggle') ctrl.togglePlayPause?.();
      else if (action === 'play' && !ctrl.isPlaying) ctrl.togglePlayPause?.();
      else if ((action === 'pause' || action === 'stop') && ctrl.isPlaying) ctrl.togglePlayPause?.();
      else if (action === 'next') ctrl.nextTrack?.();
      else if (action === 'prev') ctrl.prevTrack?.();
    });
  }, []);

  return (
    <div className="octav-outer-canvas w-full h-full min-h-[100dvh] bg-[#020204] flex items-center justify-center p-0 sm:p-4 overflow-hidden select-none">
      {/* Hidden Global Optical Liquid Glass Engine */}
      <LiquidGlassFilter />

      {/* Outer Desktop Canvas Ambient Aura */}
      <div className="fixed inset-0 pointer-events-none opacity-40 z-0 hidden sm:block">
        <div
          className="absolute w-[640px] h-[640px] rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{
            background: audio.currentTrack?.palette?.primary || '#104e38',
            filter: 'blur(160px)',
            opacity: isLight ? 0.16 : 0.28,
          }}
        />
      </div>

      {/* Mobile Shell: Edge-to-edge 100dvh on mobile/APK, crisp device frame on desktop */}
      <div
        className="octav-mobile-shell relative w-full max-w-full sm:max-w-[430px] h-[100dvh] sm:h-[94dvh] max-h-none sm:max-h-[920px] bg-[#050507] sm:rounded-[52px] sm:border-[10px] sm:border-[#16161c] sm:ring-1 sm:ring-white/10 sm:shadow-[0_30px_90px_rgba(0,0,0,0.95)] overflow-hidden flex flex-col z-10"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        {/* In-App Dynamic Island Live Lyrics (Auvalys camera-fit capsule) */}
        <DynamicIslandLyrics
          config={islandConfig}
          visible={Boolean(audio.currentTrack && !isExpanded)}
          currentTrack={audio.currentTrack}
          isPlaying={audio.isPlaying}
          currentTime={audio.currentTime}
          duration={audio.duration}
          lyricsOffset={audio.lyricsOffset}
          isLight={isLight}
          onTogglePlayPause={audio.togglePlayPause}
          onPrevTrack={audio.prevTrack}
          onNextTrack={audio.nextTrack}
          onSeekTo={audio.seekTo}
          onOpenFullPlayer={() => setIsExpanded(true)}
        />

        {/* Transform-free Main Background Layer (keeps Chromium backdrop-filter active 100%) */}
        <div
          className={`octav-theme-scope relative flex-1 flex flex-col overflow-hidden bg-[#050507] transition-[padding-top] duration-200 ${
            showDynamicIsland ? 'pt-11' : ''
          }`}
        >
          {/* Dynamic Ambient Color Bleed Canvas behind UI (z-0) */}
          <AmbientCanvas currentTrack={audio.currentTrack} isLight={isLight} />

          {/* Offline Mode Status Banner */}
          <AnimatePresence>
            {isOffline && (
              <motion.div
                key="offline-banner"
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className={`relative z-30 mx-3 mt-2 px-3 py-2 rounded-2xl backdrop-blur-xl border flex items-center justify-between gap-2 text-xs shadow-lg ${
                  isLight
                    ? 'bg-amber-50/95 border-amber-400/50 text-[#0f141e]'
                    : 'octav-on-media bg-[#161822]/90 border-amber-400/25 text-white'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <WifiOff className={`w-3.5 h-3.5 flex-shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                  <span className="font-semibold truncate">
                    Offline Mode • Cached audio ready
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlaylist(null);
                    setLibraryFilter('Downloaded');
                    setActiveTab('library');
                  }}
                  className="px-2.5 py-1 rounded-full bg-amber-400 text-black text-[11px] font-bold flex-shrink-0 active:scale-95 transition-transform cursor-pointer"
                >
                  Downloads
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Content Area */}
          <div className="relative z-10 flex-1 overflow-hidden flex flex-col">
            <Suspense fallback={null}>
              {currentActivePlaylist ? (
                /* Playlist Detail View */
                <PlaylistDetailView
                  playlist={currentActivePlaylist}
                  region={region}
                  onBack={handleBackFromPlaylist}
                  currentTrack={audio.currentTrack}
                  isPlaying={audio.isPlaying}
                  onSelectTrack={audio.playTrack}
                  onTogglePlayPause={audio.togglePlayPause}
                  likedTrackIds={audio.likedTrackIds}
                  onToggleLike={audio.toggleLike}
                  tracks={currentActivePlaylist.tracks || []}
                  onOpenActionSheet={openActionSheet}
                  onDeletePlaylist={playlistsManager.deletePlaylist}
                  onRemoveTrackFromPlaylist={playlistsManager.removeTrackFromPlaylist}
                  onShowToast={showToast}
                  onOpenArtist={handleOpenArtist}
                  isShuffle={audio.isShuffle}
                  onToggleShuffle={() => audio.setIsShuffle((p) => !p)}
                  onUpdatePlaylistCover={playlistsManager.updatePlaylistCover}
                />
              ) : activeTab === 'charts' ? (
                /* Top Charts View */
                <TopChartsView
                  region={region}
                  currentTrack={audio.currentTrack}
                  isPlaying={audio.isPlaying}
                  likedTrackIds={audio.likedTrackIds}
                  onSelectTrack={audio.playTrack}
                  onTogglePlayPause={audio.togglePlayPause}
                  onToggleLike={audio.toggleLike}
                  onOpenActionSheet={openActionSheet}
                  onOpenArtist={handleOpenArtist}
                />
              ) : activeTab === 'search' ? (
                /* Search View */
                <SearchView
                  region={region}
                  onToggleRegion={handleToggleRegion}
                  currentTrack={audio.currentTrack}
                  isPlaying={audio.isPlaying}
                  likedTrackIds={audio.likedTrackIds}
                  onSelectTrack={audio.playTrack}
                  onTogglePlayPause={audio.togglePlayPause}
                  onToggleLike={audio.toggleLike}
                  onOpenPlaylist={handleOpenPlaylist}
                  onOpenActionSheet={openActionSheet}
                  onOpenArtist={handleOpenArtist}
                />
              ) : activeTab === 'library' ? (
                /* Your Library View */
                <LibraryView
                  playlists={[]}
                  customPlaylists={playlistsManager.customPlaylists}
                  likedTracks={audio.likedTracks}
                  recentlyPlayed={audio.recentlyPlayed}
                  followedArtists={followedManager.followedArtists}
                  currentTrack={audio.currentTrack}
                  isPlaying={audio.isPlaying}
                  onOpenPlaylist={handleOpenPlaylist}
                  onOpenArtist={handleOpenArtist}
                  onSelectTrack={audio.playTrack}
                  onTogglePlayPause={audio.togglePlayPause}
                  onOpenCreatePlaylist={() => setIsCreatePlaylistOpen(true)}
                  onProfileClick={() => setIsProfileDrawerOpen(true)}
                  onSettingsClick={() => setIsSettingsDrawerOpen(true)}
                  activeFilter={libraryFilter}
                  onFilterChange={setLibraryFilter}
                />
              ) : (
                /* Dynamic Personalized Home View */
                <HomeView
                  region={region}
                  onToggleRegion={handleToggleRegion}
                  currentTrack={audio.currentTrack}
                  isPlaying={audio.isPlaying}
                  likedTracks={audio.likedTracks}
                  recentlyPlayed={audio.recentlyPlayed}
                  onSelectTrack={audio.playTrack}
                  onTogglePlayPause={audio.togglePlayPause}
                  onOpenPlaylist={handleOpenPlaylist}
                  onProfileClick={() => setIsProfileDrawerOpen(true)}
                  onSettingsClick={() => setIsSettingsDrawerOpen(true)}
                  onOpenArtist={handleOpenArtist}
                  onOpenRecap={() => setIsRecapModalOpen(true)}
                />
              )}
            </Suspense>
          </div>

          {/* Separation Layer: Fixed Bottom Ambient Vignette behind floating bars */}
          <div className="octav-bottom-vignette pointer-events-none absolute bottom-0 inset-x-0 h-40 bg-gradient-to-t from-[#050507] via-[#050507]/85 to-transparent z-30" />
        </div>

        {/* Bottom Floating Liquid Tab Dock */}
        <FloatingTabDock
          activeTab={activeTab}
          interactive={!isExpanded}
          isLight={isLight}
          onSelectTab={(tab) => {
            setSelectedPlaylist(null);
            setActiveTab(tab);
          }}
        />

        {/* Persistent Smoked / Frosted Liquid Glass Mini-Player Island */}
        {audio.currentTrack && (
          <MiniPlayerIsland
            currentTrack={audio.currentTrack}
            isPlaying={audio.isPlaying}
            isHidden={isExpanded}
            progress={audio.progress}
            isLiked={audio.isLiked}
            isLight={isLight}
            onTogglePlayPause={audio.togglePlayPause}
            onToggleLike={audio.toggleLike}
            onExpandSheet={() => setIsExpanded(true)}
            onOpenQueue={() => setIsQueueOpen(true)}
          />
        )}

        {/* Dimmed Backdrop Scrim behind sliding Full-Screen Player Sheet */}
        <AnimatePresence>
          {audio.currentTrack && isExpanded && (
            <motion.div
              key="player-backdrop-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsExpanded(false)}
              className="absolute inset-0 z-40 bg-black/60"
            />
          )}
        </AnimatePresence>

        {/* Full-Screen Now Playing Sheet (Slide-Up / Pull-Down) */}
        {audio.currentTrack && (
          <NowPlayingSheet
            isOpen={isExpanded}
            isExpanded={isExpanded}
            onClose={() => setIsExpanded(false)}
            currentTrack={audio.currentTrack}
            isPlaying={audio.isPlaying}
            currentTime={audio.currentTime}
            duration={audio.duration}
            progress={audio.progress}
            isLiked={audio.isLiked}
            isShuffle={audio.isShuffle}
            setIsShuffle={audio.setIsShuffle}
            repeatMode={audio.repeatMode}
            setRepeatMode={audio.setRepeatMode}
            onTogglePlayPause={audio.togglePlayPause}
            onNextTrack={audio.nextTrack}
            onPrevTrack={audio.prevTrack}
            onSeekTo={audio.seekTo}
            onToggleLike={audio.toggleLike}
            onOpenStudio={() => setIsPracticeStudioOpen(true)}
            onOpenPoster={() => {
              setPosterTrack(audio.currentTrack);
              setIsPosterModalOpen(true);
            }}
            onOpenLyricsShare={() => setIsLyricsShareOpen(true)}
            onOpenArtist={handleOpenArtist}
            onOpenQueue={() => setIsQueueOpen(true)}
            loopA={audio.loopA}
            loopB={audio.loopB}
            onOpenActionSheet={openActionSheet}
            onShowToast={showToast}
            formatTime={audio.formatTime}
            formatRemainingTime={audio.formatRemainingTime}
            volume={audio.volume}
            isMuted={audio.isMuted}
            onChangeVolume={audio.setVolume}
            onToggleMute={audio.toggleMute}
            activePlaylistTitle={currentActivePlaylist?.title || "Now Playing"}
            isFollowingArtist={followedManager.isFollowingArtist}
            onToggleFollowArtist={followedManager.toggleFollowArtist}
            lyricsOffset={audio.lyricsOffset}
            onChangeLyricsOffset={audio.setLyricsOffset}
            isLight={isLight}
          />
        )}

        {/* iOS Home Indicator Bar (desktop device bezel preview only) */}
        <div className="hidden sm:flex relative z-40 pb-2 items-center justify-center pointer-events-none">
          <div className="w-32 h-1 bg-white/30 rounded-full" />
        </div>

        {/* Lazy-loaded Modals & Sheets for optimal mobile startup */}
        <Suspense fallback={null}>

          {/* Artist Profile & Discography Sheet */}
          <ArtistProfileSheet
            isOpen={isArtistSheetOpen}
            onClose={() => setIsArtistSheetOpen(false)}
            artist={selectedArtist}
            region={region}
            currentTrack={audio.currentTrack}
            isPlaying={audio.isPlaying}
            onSelectTrack={audio.playTrack}
            onTogglePlayPause={audio.togglePlayPause}
            likedTrackIds={audio.likedTrackIds}
            onToggleLike={audio.toggleLike}
            onOpenActionSheet={openActionSheet}
            onOpenPlaylist={handleOpenPlaylist}
            onShowToast={showToast}
            isFollowingArtist={followedManager.isFollowingArtist}
            onToggleFollowArtist={followedManager.toggleFollowArtist}
          />

        {/* Octav Action Sheet (Context Menu) */}
        {(actionTrack || audio.currentTrack) && (
          <ActionSheet
            isOpen={isActionSheetOpen}
            onClose={() => setIsActionSheetOpen(false)}
            track={actionTrack || audio.currentTrack}
            isLiked={actionTrack ? audio.likedTrackIds.has(actionTrack.id) : audio.isLiked}
            onToggleLike={audio.toggleLike}
            onOpenArtist={handleOpenArtist}
            onPlayNext={audio.playNextInQueue}
            onAddToPlaylist={playlistsManager.addTrackToPlaylist}
            onOpenCreatePlaylist={() => {
              setIsActionSheetOpen(false);
              setIsCreatePlaylistOpen(true);
            }}
            customPlaylists={playlistsManager.customPlaylists}
            sleepTimerRemaining={sleepTimerRemainingText}
            onSetSleepTimer={handleSetSleepTimer}
            playbackSpeed={audio.playbackSpeed}
            onChangePlaybackSpeed={audio.setPlaybackSpeed}
            onOpenPoster={(track) => {
              setPosterTrack(track || audio.currentTrack);
              setIsPosterModalOpen(true);
            }}
            onShowToast={showToast}
          />
        )}

        {/* Create Playlist Modal */}
        <CreatePlaylistModal
          isOpen={isCreatePlaylistOpen}
          onClose={() => setIsCreatePlaylistOpen(false)}
          onCreate={handleCreatePlaylist}
        />

        {/* Left Account Drawer (Strict Account & Profile Management) */}
        <ProfileDrawer
          isOpen={isProfileDrawerOpen}
          onClose={() => setIsProfileDrawerOpen(false)}
          likedTracksCount={audio.likedTracks.length}
          playlistsCount={playlistsManager.customPlaylists.length}
          recentlyPlayed={audio.recentlyPlayed}
          onSelectTrack={audio.playTrack}
          onShowToast={showToast}
          onOpenRecap={() => setIsRecapModalOpen(true)}
          onOpenSettings={() => setIsSettingsDrawerOpen(true)}
          appIconId={appIconId}
        />

        {/* Dedicated Settings Drawer (EQ, Crossfade, Dynamic Island, Theme, App Icon) */}
        <SettingsDrawer
          isOpen={isSettingsDrawerOpen}
          onClose={() => setIsSettingsDrawerOpen(false)}
          region={region}
          onToggleRegion={handleToggleRegion}
          onShowToast={showToast}
          crossfadeDuration={audio.crossfadeDuration}
          onSetCrossfadeDuration={audio.setCrossfadeDuration}
          onOpenEQ={() => setIsAudioEQOpen(true)}
          themeMode={themeMode}
          onChangeThemeMode={setThemeMode}
          islandConfig={islandConfig}
          onUpdateIslandConfig={handleUpdateIslandConfig}
          appIconId={appIconId}
          onChangeAppIcon={handleChangeAppIcon}
          onResetLibrary={() => {
            window.location.reload();
          }}
        />

        {/* Musician / Jam Practice Studio Modal */}
        <PracticeStudioModal
          isOpen={isPracticeStudioOpen}
          onClose={() => setIsPracticeStudioOpen(false)}
          currentTrack={audio.currentTrack}
          currentTime={audio.currentTime}
          duration={audio.duration}
          playbackSpeed={audio.playbackSpeed}
          onSetPlaybackSpeed={audio.setPlaybackSpeed}
          loopA={audio.loopA}
          loopB={audio.loopB}
          isLooping={audio.isLooping}
          onSetLoopA={audio.setLoopA}
          onSetLoopB={audio.setLoopB}
          onClearLoop={audio.clearLoop}
          onToggleLooping={audio.toggleLooping}
          isolatorMode={audio.isolatorMode}
          onSetIsolatorMode={audio.setIsolatorMode}
          formatTime={audio.formatTime}
        />

        {/* Unified Audio, Spatial 3D & Equalizer Modal */}
        <AudioEQModal
          isOpen={isAudioEQOpen}
          onClose={() => setIsAudioEQOpen(false)}
          onShowToast={showToast}
          isPlaying={audio.isPlaying}
        />

        {/* Interactive Up Next Queue Sheet */}
        <QueueSheet
          isOpen={isQueueOpen}
          onClose={() => setIsQueueOpen(false)}
          currentTrack={audio.currentTrack}
          isPlaying={audio.isPlaying}
          queue={audio.playlistQueue}
          onSelectTrack={audio.playTrack}
          onMoveTrack={audio.moveQueueTrack}
          onRemoveTrack={audio.removeQueueTrack}
          onClearQueue={audio.clearQueue}
        />

        {/* Lyrics Story Card Generator */}
        <LyricsShareModal
          isOpen={isLyricsShareOpen}
          onClose={() => setIsLyricsShareOpen(false)}
          currentTrack={audio.currentTrack}
          onShowToast={showToast}
        />

        {/* Song Poster & Motion Photo 3D Studio */}
        <PosterModal
          isOpen={isPosterModalOpen}
          onClose={() => setIsPosterModalOpen(false)}
          currentTrack={posterTrack || audio.currentTrack}
          currentTime={audio.currentTime}
          lyricsOffset={audio.lyricsOffset}
          onShowToast={showToast}
        />

        {/* Authentication Modal */}
        <AuthModal onShowToast={showToast} />

          {/* Octav Monthly Recap & Yearly Wrapped Modal */}
          <StatsModal
            isOpen={isRecapModalOpen}
            onClose={() => setIsRecapModalOpen(false)}
            onShowToast={showToast}
            onSelectTrack={(track) => {
              audio.playTrack(track);
              setIsRecapModalOpen(false);
            }}
          />
        </Suspense>

        {/* Single-Instance Liquid Glass Floating Toast (Strictly once, no infinite loops) */}
        <Toast toast={toast} onDismiss={dismissToast} />
      </div>
    </div>
  );
}

export default App;
