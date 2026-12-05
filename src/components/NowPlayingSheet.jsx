import React, { useRef, useEffect, useState } from 'react';
import {
  ChevronDown,
  MoreVertical,
  Heart,
  Shuffle,
  SkipBack,
  Play,
  Pause,
  SkipForward,
  Repeat,
  Repeat1,
  Share2,
  Sparkles,
  Sliders,
  Zap,
  ListMusic,
  Volume2,
  Volume1,
  VolumeX,
} from 'lucide-react';
import { motion, useDragControls, useMotionValue, useMotionValueEvent } from 'motion/react';
import { LiquidSurface } from './LiquidGlassFilter';
import { SmartArtwork } from './SmartArtwork';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SHEET_SPRING, DROPLET_SPRING, PLAYER_MORPH_SPRING } from '../utils/motionConfig';

/**
 * Full-Screen "Now Playing" Sheet
 * Replicates Spotify iOS 1:1 Now Playing experience elevated with Apple iOS 26 Liquid Glass:
 * - Motion spring slide up/down + swipe-to-dismiss gesture (SHEET_SPRING)
 * - Cover art spring breathing: scale 1 when playing, 0.9 when paused
 * - Custom LiquidGlassSlider with morphing clear glass droplet thumb while scrubbing
 * - Tactile LiquidGlassButton transport & action controls
 * - Time-synced lyrics card with active line highlight and click-to-seek
 */
export function NowPlayingSheet({
  isOpen,
  isExpanded,
  onClose,
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  isShuffle,
  setIsShuffle,
  repeatMode,
  setRepeatMode,
  onTogglePlayPause,
  onNextTrack,
  onPrevTrack,
  onSeekTo,
  onToggleLike,
  onOpenSpatialAudio,
  onOpenEQ,
  onOpenStudio,
  onOpenLyricsShare,
  onOpenArtist,
  onOpenQueue,
  loopA,
  loopB,
  onOpenActionSheet,
  onShowToast,
  formatTime,
  formatRemainingTime,
  volume = 0.85,
  isMuted = false,
  onChangeVolume,
  onToggleMute,
  activePlaylistTitle = 'Now Playing',
  isFollowingArtist,
  onToggleFollowArtist,
  onDragProgress,
}) {
  const dragControls = useDragControls();
  const sheetDragY = useMotionValue(0);
  const isDraggingRef = useRef(false);
  const [isDesktopShell, setIsDesktopShell] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 640
  );
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);
  const lyricsScrollRef = useRef(null);
  const isFollowing = isFollowingArtist ? isFollowingArtist(currentTrack?.artist) : false;

  const activeOpen = Boolean(isOpen ?? isExpanded);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktopShell(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useMotionValueEvent(sheetDragY, 'change', (latestY) => {
    if (!onDragProgress) return;
    if (isDraggingRef.current || latestY > 0) {
      const nextProgress = Math.max(0, Math.min(1, 1 - latestY / 340));
      onDragProgress(nextProgress);
    }
  });

  // Auto-scroll lyrics to active line
  useEffect(() => {
    if (!lyricsScrollRef.current || !currentTrack?.lyrics) return;
    const activeIndex = currentTrack.lyrics.findIndex((l, i) => {
      const nextTime = currentTrack.lyrics[i + 1]?.time ?? Infinity;
      return currentTime >= l.time && currentTime < nextTime;
    });

    if (activeIndex !== -1) {
      const element = lyricsScrollRef.current.children[activeIndex];
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [currentTime, currentTrack]);

  const handleLikeClick = (e) => {
    e.stopPropagation();
    if (!currentTrack) return;
    onToggleLike(currentTrack.id);
  };

  const handleShareClick = async () => {
    if (!currentTrack) return;
    const shareText = `🎵 Listening to "${currentTrack.title}" by ${currentTrack.artist} on Octav`;
    if (navigator.share) {
      try {
        await navigator.share({ title: currentTrack.title, text: shareText, url: window.location.href });
        onShowToast?.('Shared successfully');
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
      onShowToast?.('Song link copied to clipboard');
    } catch {
      onShowToast?.(`Shared: ${currentTrack.title}`);
    }
  };

  const displayTime = isScrubbing ? scrubValue : currentTime;
  const loopMarkers = [];
  if (loopA !== null && duration > 0) {
    loopMarkers.push({
      ratio: Math.min(1, Math.max(0, loopA / duration)),
      label: 'A',
      colorClass: 'bg-amber-400',
      title: `Loop A: ${formatTime(loopA)}`,
    });
  }
  if (loopB !== null && duration > 0) {
    loopMarkers.push({
      ratio: Math.min(1, Math.max(0, loopB / duration)),
      label: 'B',
      colorClass: 'bg-[#1ed760]',
      title: `Loop B: ${formatTime(loopB)}`,
    });
  }

  if (!activeOpen || !currentTrack) return null;

  return (
    <motion.div
      key="now-playing-sheet"
      data-testid="full-screen-player"
      drag="y"
      dragListener={false}
      dragControls={dragControls}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.05, bottom: 0.52 }}
      dragSnapToOrigin
      dragMomentum={false}
      style={{ y: sheetDragY }}
      transition={PLAYER_MORPH_SPRING}
      onDragStart={() => {
        isDraggingRef.current = true;
      }}
      onDragEnd={(_event, info) => {
        isDraggingRef.current = false;
        const shouldClose = info.offset.y > 100 || info.velocity.y > 450;
        if (shouldClose) {
          onDragProgress?.(0);
          onClose?.();
        } else {
          onDragProgress?.(1);
        }
      }}
      className="absolute inset-0 z-50 flex flex-col overflow-hidden select-none will-change-transform"
    >
      {/* Morphing Liquid Glass Sheet Backdrop (shared layoutId with Mini-Player pill) */}
      <motion.div
        layoutId="octav-player-surface"
        transition={PLAYER_MORPH_SPRING}
        style={{ borderRadius: isDesktopShell ? 36 : 0 }}
        className="absolute inset-0 overflow-hidden bg-[#050507] border border-white/[0.1] shadow-[0_-12px_40px_rgba(0,0,0,0.75)] pointer-events-none z-0"
      >
        {/* Background Liquid Ambient Color Bleed */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.65 }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
          transition={{ duration: 0.25 }}
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 50% 30%, ${
              currentTrack?.palette?.primary || '#104e38'
            } 0%, ${currentTrack?.palette?.secondary || '#07241a'} 60%, #050507 100%)`,
            filter: 'blur(60px)',
          }}
        />
      </motion.div>

      {/* Grab handle & Top Header Bar (Drag Zone for Swipe-to-Dismiss) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, transition: { duration: 0.08 } }}
        transition={{ ...PLAYER_MORPH_SPRING, delay: 0.04 }}
        onPointerDown={(e) => dragControls.start(e)}
        className="relative z-10 w-full touch-none cursor-grab active:cursor-grabbing"
      >
        <div
          onClick={onClose}
          className="w-full flex justify-center pt-2.5 pb-1 cursor-pointer active:opacity-60 transition-opacity"
          title="Swipe or tap down to close"
        >
          <div className="w-10 h-1 bg-white/30 rounded-full hover:bg-white/50 transition-colors" />
        </div>

        <div className="pt-1 pb-2 px-5 flex items-center justify-between">
          <LiquidGlassButton
            variant="glass"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-white/90"
            title="Minimize"
            ariaLabel="Minimize player"
          >
            <ChevronDown className="w-5 h-5" />
          </LiquidGlassButton>

          <div className="flex flex-col items-center text-center pointer-events-none">
            <span className="text-[10px] uppercase font-bold tracking-widest text-white/50">
              Playing from playlist
            </span>
            <span className="text-xs font-bold text-white tracking-tight line-clamp-1 max-w-[220px]">
              {activePlaylistTitle}
            </span>
          </div>

          <LiquidGlassButton
            variant="glass"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onOpenActionSheet?.(currentTrack)}
            className="w-9 h-9 rounded-full flex items-center justify-center text-white/90"
            title="More options"
            ariaLabel="Track options"
          >
            <MoreVertical className="w-4 h-4" />
          </LiquidGlassButton>
        </div>
      </motion.div>

      {/* Main Scrollable Sheet Content */}
      <div className="relative z-10 flex-1 overflow-y-auto scrollbar-none px-6 pt-2 pb-16 flex flex-col items-center">
        {/* Cover Art Hero Stage (shared layoutId with Mini-Player thumbnail) */}
        <div className="w-full max-w-[340px] aspect-square my-4 flex items-center justify-center">
          <motion.div
            layoutId="octav-active-artwork"
            transition={PLAYER_MORPH_SPRING}
            style={{ borderRadius: 16 }}
            className="relative w-full h-full overflow-hidden border border-white/[0.14]"
          >
            <motion.div
              animate={{ scale: isPlaying ? 1 : 0.9 }}
              transition={SHEET_SPRING}
              className="relative w-full h-full"
              style={{
                boxShadow: isPlaying
                  ? 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.42), 0 28px 56px rgba(0, 0, 0, 0.88)'
                  : 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.28), 0 18px 36px rgba(0, 0, 0, 0.78)',
              }}
            >
              <SmartArtwork
                src={currentTrack?.cover}
                title={currentTrack?.title}
                artist={currentTrack?.artist}
                className="w-full h-full object-cover"
                alt={currentTrack?.title}
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, transparent 60%)',
                }}
              />
            </motion.div>
          </motion.div>
        </div>

        {/* Staggered Fade/Slide Wrapper for Metadata, Seekbar & Controls (prevents text squish) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8, transition: { duration: 0.09 } }}
          transition={{ ...PLAYER_MORPH_SPRING, delay: 0.08 }}
          className="w-full flex flex-col items-center"
        >

            {/* Track Title, Artist & Like Button */}
            <div className="w-full max-w-[340px] flex items-center justify-between mb-4 mt-1">
              <div className="min-w-0 flex-1 pr-3">
                <h1 className="text-xl font-extrabold text-white truncate tracking-tight">
                  {currentTrack?.title}
                </h1>
                <p
                  onClick={() => onOpenArtist?.(currentTrack?.artist)}
                  className="text-sm font-semibold text-white/60 hover:text-white hover:underline truncate mt-0.5 cursor-pointer transition-colors inline-block"
                  title={`View ${currentTrack?.artist} profile`}
                >
                  {currentTrack?.artist}
                </p>
              </div>

              <LiquidGlassButton
                variant="ghost"
                onClick={handleLikeClick}
                className="p-2 rounded-full"
                title="Like this song"
                ariaLabel={isLiked ? 'Unlike song' : 'Like song'}
              >
                <motion.span
                  key={isLiked ? 'liked' : 'unliked'}
                  initial={{ scale: 0.7 }}
                  animate={{ scale: 1 }}
                  transition={DROPLET_SPRING}
                  className="inline-flex"
                >
                  <Heart
                    className={`w-6 h-6 ${
                      isLiked ? 'fill-[#1ed760] text-[#1ed760]' : 'text-white/80'
                    }`}
                  />
                </motion.span>
              </LiquidGlassButton>
            </div>

            {/* Morphing Liquid Glass Seek Bar */}
            <div className="w-full max-w-[340px] mb-4">
              <LiquidGlassSlider
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                value={displayTime}
                fillColor="white"
                markers={loopMarkers}
                onChange={(val) => {
                  setIsScrubbing(true);
                  setScrubValue(val);
                }}
                onChangeEnd={(val) => {
                  setIsScrubbing(false);
                  onSeekTo(val);
                }}
                ariaLabel="Track progress"
              />

              {/* Timestamps */}
              <div className="flex items-center justify-between text-[11px] font-semibold text-white/50 -mt-0.5 tracking-tight">
                <span>{formatTime(displayTime)}</span>
                <span>{formatRemainingTime(displayTime, duration)}</span>
              </div>
            </div>

            {/* Primary Playback Controls Row */}
            <div className="w-full max-w-[340px] flex items-center justify-between mb-5 px-1">
              <LiquidGlassButton
                variant={isShuffle ? 'pill' : 'ghost'}
                onClick={() => {
                  setIsShuffle((prev) => !prev);
                  onShowToast?.(!isShuffle ? 'Shuffle enabled' : 'Shuffle disabled');
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  isShuffle ? 'text-[#1ed760]' : 'text-white/65 hover:text-white'
                }`}
                title="Shuffle"
                ariaLabel="Shuffle"
              >
                <div className="flex flex-col items-center">
                  <Shuffle className="w-5 h-5" />
                  {isShuffle && <span className="w-1 h-1 bg-[#1ed760] rounded-full mt-0.5" />}
                </div>
              </LiquidGlassButton>

              <LiquidGlassButton
                variant="glass"
                onClick={onPrevTrack}
                className="w-11 h-11 rounded-full flex items-center justify-center text-white"
                title="Previous"
                ariaLabel="Previous track"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </LiquidGlassButton>

              <LiquidGlassButton
                variant="solid"
                onClick={onTogglePlayPause}
                className="w-16 h-16 rounded-full text-black flex items-center justify-center"
                title={isPlaying ? 'Pause' : 'Play'}
                ariaLabel={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current ml-1" />
                )}
              </LiquidGlassButton>

              <LiquidGlassButton
                variant="glass"
                onClick={onNextTrack}
                className="w-11 h-11 rounded-full flex items-center justify-center text-white"
                title="Next"
                ariaLabel="Next track"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </LiquidGlassButton>

              <LiquidGlassButton
                variant={repeatMode !== 'off' ? 'pill' : 'ghost'}
                onClick={() => {
                  if (repeatMode === 'off') {
                    setRepeatMode('all');
                    onShowToast?.('Repeat playlist enabled');
                  } else if (repeatMode === 'all') {
                    setRepeatMode('one');
                    onShowToast?.('Repeat track enabled');
                  } else {
                    setRepeatMode('off');
                    onShowToast?.('Repeat disabled');
                  }
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  repeatMode !== 'off' ? 'text-[#1ed760]' : 'text-white/65 hover:text-white'
                }`}
                title="Repeat"
                ariaLabel="Repeat mode"
              >
                <div className="flex flex-col items-center">
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-5 h-5" />
                  ) : (
                    <Repeat className="w-5 h-5" />
                  )}
                  {repeatMode !== 'off' && <span className="w-1 h-1 bg-[#1ed760] rounded-full mt-0.5" />}
                </div>
              </LiquidGlassButton>
            </div>

            {/* Volume Control Row with Morphing Liquid Glass Slider */}
            <div className="w-full max-w-[340px] flex items-center gap-3 mb-5 px-0.5">
              <LiquidGlassButton
                variant="ghost"
                onClick={onToggleMute}
                className="w-7 h-7 rounded-full text-white/60 hover:text-white flex items-center justify-center"
                title={isMuted ? 'Unmute' : 'Mute'}
                ariaLabel={isMuted ? 'Unmute volume' : 'Mute volume'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-white/70" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-4 h-4 text-white/75" />
                ) : (
                  <Volume2 className="w-4 h-4 text-white/75" />
                )}
              </LiquidGlassButton>

              <LiquidGlassSlider
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                fillColor="white"
                onChange={(val) => onChangeVolume?.(val)}
                ariaLabel="Volume"
                className="flex-1"
              />

              <LiquidGlassButton
                variant="ghost"
                onClick={() => onChangeVolume?.(1)}
                className="w-7 h-7 rounded-full text-white/60 hover:text-white flex items-center justify-center"
                title="Max volume"
                ariaLabel="Set volume to max"
              >
                <Volume2 className="w-4 h-4" />
              </LiquidGlassButton>
            </div>

            {/* Secondary Bar: Equalizer, Jam Studio & Queue/Share */}
            <div className="w-full max-w-[340px] flex items-center justify-between pb-6 text-white/60 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <LiquidGlassButton
                  variant="pill"
                  onClick={onOpenEQ || onOpenSpatialAudio}
                  className="text-xs font-bold px-3 py-1.5 rounded-full text-[#1ed760]"
                  title="Equalizer"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Equalizer</span>
                </LiquidGlassButton>

                <LiquidGlassButton
                  variant="pill"
                  onClick={onOpenStudio}
                  className="text-[11px] font-bold px-3 py-1.5 rounded-full text-[#1ed760]"
                  title="Open Musician Jam Practice Studio"
                >
                  <Zap className="w-3 h-3 fill-current" />
                  <span>Jam Studio</span>
                </LiquidGlassButton>
              </div>

              <div className="flex items-center gap-2">
                <LiquidGlassButton
                  variant="glass"
                  onClick={onOpenQueue}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/80"
                  title="Up Next Queue"
                  ariaLabel="Open queue"
                >
                  <ListMusic className="w-3.5 h-3.5" />
                </LiquidGlassButton>
                <LiquidGlassButton
                  variant="glass"
                  onClick={handleShareClick}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/80"
                  title="Share"
                  ariaLabel="Share song"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </LiquidGlassButton>
              </div>
            </div>

        {/* Lyrics Card (Frosted Tinted Glass) */}
        <div className="w-full max-w-[340px] mt-6">
          <LiquidSurface
            className="p-5 rounded-2xl"
            style={{
              background:
                'linear-gradient(145deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.02) 100%)',
              backdropFilter: 'blur(32px) saturate(190%)',
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                Lyrics
              </span>
              <div className="flex items-center gap-2">
                <LiquidGlassButton
                  variant="pill"
                  onClick={onOpenLyricsShare}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full text-white/90"
                  title="Share lyrics"
                >
                  <Sparkles className="w-3 h-3 text-[#1ed760]" />
                  <span>Share</span>
                </LiquidGlassButton>
              </div>
            </div>

            <div
              ref={lyricsScrollRef}
              className="max-h-[190px] overflow-y-auto scrollbar-none flex flex-col gap-3.5 py-2"
            >
              {currentTrack?.lyrics && currentTrack.lyrics.length > 0 ? (
                currentTrack.lyrics.map((line, idx) => {
                  const nextTime = currentTrack.lyrics[idx + 1]?.time ?? Infinity;
                  const isLineActive = currentTime >= line.time && currentTime < nextTime;

                  return (
                    <p
                      key={idx}
                      onClick={() => onSeekTo(line.time)}
                      className={`text-base font-bold transition-all duration-300 cursor-pointer ${
                        isLineActive
                          ? 'text-white text-lg scale-[1.02] origin-left drop-shadow-[0_2px_10px_rgba(255,255,255,0.4)]'
                          : 'text-white/30 hover:text-white/60'
                      }`}
                    >
                      {line.text}
                    </p>
                  );
                })
              ) : (
                <p className="text-sm text-white/40 italic py-4 text-center">
                  Loading lyrics...
                </p>
              )}
            </div>
          </LiquidSurface>
        </div>

        {/* About the Artist Glass Card (Clickable to Artist Profile) */}
        <div
          onClick={() => onOpenArtist?.(currentTrack?.artist)}
          className="w-full max-w-[340px] mt-4 mb-8 cursor-pointer group active:scale-[0.99] transition-transform"
          title={`View ${currentTrack?.artist} profile`}
        >
          <LiquidSurface className="rounded-2xl overflow-hidden border border-white/10 group-hover:border-white/20 transition-colors">
            <div className="relative h-28 w-full overflow-hidden">
              <SmartArtwork
                src={currentTrack?.cover}
                title={currentTrack?.title}
                artist={currentTrack?.artist}
                className="w-full h-full object-cover filter brightness-75 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-transparent to-transparent" />
              <span className="absolute top-3 left-3 text-[11px] font-extrabold uppercase tracking-wider text-white">
                About the artist
              </span>
            </div>

            <div className="p-4 pt-1">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="text-sm font-extrabold text-white group-hover:text-[#1ed760] transition-colors">{currentTrack?.artist}</h3>
                  <p className="text-xs text-white/50 font-medium">
                    {currentTrack?.genre || 'Artist Catalog'}
                  </p>
                </div>
                <LiquidGlassButton
                  variant={isFollowing ? 'emerald' : 'glass'}
                  onClick={(e) => {
                    e.stopPropagation();
                    const nowFollowing = onToggleFollowArtist?.(currentTrack?.artist);
                    onShowToast?.(
                      nowFollowing ? `Following ${currentTrack?.artist}` : `Unfollowed ${currentTrack?.artist}`
                    );
                  }}
                  className={`px-3.5 py-1 text-xs font-bold rounded-full ${
                    isFollowing ? 'text-black' : 'text-white'
                  }`}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </LiquidGlassButton>
              </div>
              <p className="text-xs text-white/60 leading-relaxed font-medium line-clamp-3">
                {currentTrack?.artistBio ||
                  `Explore full discography, top hits, and albums by ${currentTrack?.artist} on Octav.`}
              </p>
            </div>
          </LiquidSurface>
        </div>

        {/* Footer & Copyright by Keenan */}
        <div className="w-full max-w-[340px] pt-6 pb-12 flex flex-col items-center justify-center gap-1 opacity-40 hover:opacity-80 transition-opacity">
          <p className="text-[10px] font-semibold text-white/60 tracking-wider">
            Octav Music • Designed & Engineered by Keenan
          </p>
        </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default NowPlayingSheet;
