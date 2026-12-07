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
  Zap,
  ListMusic,
  Volume2,
  Volume1,
  VolumeX,
  Aperture,
} from 'lucide-react';
import { AnimatePresence, motion, useDragControls, useMotionValue, useSpring } from 'motion/react';
import { LiquidSurface } from './LiquidGlassFilter';
import { SmartArtwork } from './SmartArtwork';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SHEET_SPRING, DROPLET_SPRING } from '../utils/motionConfig';
import { getSyncedLyricState } from '../services/lyricsApi';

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
  onOpenStudio,
  onOpenPoster,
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
  lyricsOffset = 0,
  onChangeLyricsOffset,
  isLight = false,
}) {
  const dragControls = useDragControls();
  const sheetScrollRef = useRef(null);
  const lyricsScrollRef = useRef(null);
  const bodyPullGestureRef = useRef({ tracking: false, startY: 0, startX: 0 });
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);
  const [isMotionPhoto, setIsMotionPhoto] = useState(() => {
    try {
      const saved = localStorage.getItem('octav_motion_photo');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [isHoldingMotion, setIsHoldingMotion] = useState(false);
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const rawPanX = useMotionValue(0);
  const rawPanY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, { stiffness: 160, damping: 20 });
  const tiltY = useSpring(rawTiltY, { stiffness: 160, damping: 20 });
  const panX = useSpring(rawPanX, { stiffness: 160, damping: 20 });
  const panY = useSpring(rawPanY, { stiffness: 160, damping: 20 });
  const isFollowing = isFollowingArtist ? isFollowingArtist(currentTrack?.artist) : false;

  const activeOpen = Boolean(isOpen ?? isExpanded);

  // Mobile Gyroscope 3D tilt (Auvalys `tiltForward` / `tiltSide` Glass Card Motion)
  useEffect(() => {
    if (!activeOpen || !isMotionPhoto || typeof window === 'undefined') return undefined;
    const handleOrientation = (e) => {
      if (e.gamma == null && e.beta == null) return;
      const gx = Math.max(-25, Math.min(25, Number(e.gamma || 0))) / 25;
      const by = Math.max(-25, Math.min(25, Number((e.beta ?? 45) - 45))) / 25;
      rawTiltY.set(gx * 6);
      rawTiltX.set(-by * 6);
      rawPanX.set(-gx * 8);
      rawPanY.set(-by * 8);
    };
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => window.removeEventListener('deviceorientation', handleOrientation, true);
  }, [activeOpen, isMotionPhoto, rawTiltX, rawTiltY, rawPanX, rawPanY]);

  const toggleMotionPhoto = (e) => {
    e.stopPropagation();
    setIsMotionPhoto((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('octav_motion_photo', String(next));
      } catch {}
      onShowToast?.(next ? 'Motion Photo enabled' : 'Static cover mode');
      return next;
    });
  };

  const handleArtPointerMove = (e) => {
    if (!isMotionPhoto) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    rawTiltY.set(nx * 6);
    rawTiltX.set(-ny * 6);
    rawPanX.set(-nx * 8);
    rawPanY.set(-ny * 8);
  };

  const resetArtTilt = () => {
    setIsHoldingMotion(false);
    rawTiltX.set(0);
    rawTiltY.set(0);
    rawPanX.set(0);
    rawPanY.set(0);
  };

  // Force Full-Screen Player scroll back to top whenever it opens or switches track
  useEffect(() => {
    if (!activeOpen) return;
    if (sheetScrollRef.current) {
      sheetScrollRef.current.scrollTop = 0;
    }
    const raf = requestAnimationFrame(() => {
      if (sheetScrollRef.current) {
        sheetScrollRef.current.scrollTop = 0;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [activeOpen, currentTrack?.id]);

  const { activeIndex: activeLyricIdx, isIntro: isLyricsIntro } = getSyncedLyricState(
    currentTrack?.lyrics,
    currentTime,
    lyricsOffset
  );

  // Auto-scroll lyrics ONLY inside lyricsScrollRef (never scroll the outer sheet container!)
  useEffect(() => {
    const container = lyricsScrollRef.current;
    if (!container || !currentTrack?.lyrics) return;

    if (activeLyricIdx !== -1) {
      const element = container.children[activeLyricIdx];
      if (element) {
        const targetTop =
          element.offsetTop - container.offsetTop - container.clientHeight / 2 + element.clientHeight / 2;
        container.scrollTo({
          top: Math.max(0, targetTop),
          behavior: 'smooth',
        });
      }
    } else if (isLyricsIntro) {
      container.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeLyricIdx, isLyricsIntro, currentTrack]);

  // Start sheet drag-to-dismiss from scrollable body ONLY when scrolled to top and dragging down
  const handleBodyPointerDown = (e) => {
    const target = e.target;
    if (
      target instanceof Element &&
      target.closest('button, input, [role="slider"], a')
    ) {
      bodyPullGestureRef.current.tracking = false;
      return;
    }
    const atTop = !sheetScrollRef.current || sheetScrollRef.current.scrollTop <= 1;
    bodyPullGestureRef.current = {
      tracking: atTop,
      startY: e.clientY,
      startX: e.clientX,
    };
  };

  const handleBodyPointerMove = (e) => {
    const gesture = bodyPullGestureRef.current;
    if (!gesture.tracking) return;
    const dy = e.clientY - gesture.startY;
    const dx = Math.abs(e.clientX - gesture.startX);
    const atTop = !sheetScrollRef.current || sheetScrollRef.current.scrollTop <= 1;
    if (!atTop || dy < -4) {
      gesture.tracking = false;
      return;
    }
    if (dy > 8 && dy > dx) {
      gesture.tracking = false;
      dragControls.start(e);
    }
  };

  const handleBodyPointerUp = () => {
    bodyPullGestureRef.current.tracking = false;
  };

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

  return (
    <AnimatePresence initial={false}>
      {activeOpen && currentTrack && (
        <motion.div
          key="now-playing-sheet"
          data-testid="full-screen-player"
          initial={{ y: '100%', borderRadius: '28px' }}
          animate={{ y: '0%', borderRadius: '0px' }}
          exit={{ y: '100%', borderRadius: '28px' }}
          transition={{ type: 'spring', stiffness: 340, damping: 34, mass: 0.85 }}
          drag="y"
          dragDirectionLock
          dragListener={false}
          dragControls={dragControls}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          dragSnapToOrigin
          dragMomentum={false}
          onDragEnd={(_event, info) => {
            if (info.offset.y > 100 || info.velocity.y > 400) {
              onClose?.();
            }
          }}
          className={`absolute inset-0 z-50 flex flex-col overflow-hidden select-none octav-theme-scope border shadow-[0_-12px_40px_rgba(0,0,0,0.75)] will-change-transform ${
            isLight
              ? 'bg-[#eef2f7] border-black/10 text-[#0f141e]'
              : 'bg-[#050507] border-white/[0.1] text-white'
          }`}
        >
          {/* Background Liquid Ambient Color Bleed */}
          <div
            className={`absolute inset-0 pointer-events-none z-0 ${isLight ? 'opacity-35' : 'opacity-65'}`}
            style={{
              background: isLight
                ? `radial-gradient(circle at 50% 26%, ${
                    currentTrack?.palette?.primary || '#1ed760'
                  }55 0%, ${currentTrack?.palette?.secondary || '#a7f3d0'}33 56%, #eef2f7 100%)`
                : `radial-gradient(circle at 50% 28%, ${
                    currentTrack?.palette?.primary || '#104e38'
                  } 0%, ${currentTrack?.palette?.secondary || '#07241a'} 58%, #050507 100%)`,
              filter: 'blur(60px)',
            }}
          />

          {/* Grab handle & Top Header Bar (Drag Zone for Swipe-to-Dismiss) */}
          <div
            onPointerDown={(e) => dragControls.start(e)}
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
            className="relative z-10 w-full flex-shrink-0 touch-none cursor-grab active:cursor-grabbing"
          >
            <div
              onClick={onClose}
              className="w-full flex justify-center pt-2 pb-1 cursor-pointer active:opacity-60 transition-opacity"
              title="Swipe or tap down to close"
            >
              <div className="w-10 h-1 bg-white/35 rounded-full hover:bg-white/55 transition-colors" />
            </div>

            <div className="pt-0.5 pb-1.5 px-5 flex items-center justify-between">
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
                <span className="text-[10px] uppercase font-bold tracking-widest text-white/55">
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
          </div>

          {/* Main Scrollable Sheet Content (Pull-down dismiss when scrollTop === 0) */}
          <div
            ref={sheetScrollRef}
            onPointerDown={handleBodyPointerDown}
            onPointerMove={handleBodyPointerMove}
            onPointerUp={handleBodyPointerUp}
            onPointerCancel={handleBodyPointerUp}
            className="relative z-10 flex-1 overflow-y-auto scrollbar-none px-6 pt-1 pb-12 flex flex-col items-center"
          >
            {/* Cover Art Hero Stage (Auvalys-inspired 3D Motion Photo Glass Card + Soft Light) */}
            <div
              onPointerDown={() => {
                if (isMotionPhoto) setIsHoldingMotion(true);
              }}
              onPointerMove={handleArtPointerMove}
              onPointerLeave={resetArtTilt}
              onPointerUp={resetArtTilt}
              onPointerCancel={resetArtTilt}
              className="relative w-full max-w-[min(300px,36dvh)] aspect-square my-2 flex-shrink-0 flex items-center justify-center"
              style={{ perspective: 900 }}
            >
              {/* Soft light around the card (multi-plane backlit ambient bloom synced with pan/play) */}
              {isMotionPhoto && currentTrack?.cover && (
                <motion.div
                  aria-hidden="true"
                  style={{
                    x: panX,
                    y: panY,
                  }}
                  animate={
                    isHoldingMotion
                      ? { scale: 1.13, opacity: 0.72 }
                      : isPlaying
                      ? { scale: [1.03, 1.1, 1.03], opacity: [0.4, 0.62, 0.4] }
                      : { scale: 0.96, opacity: 0.25 }
                  }
                  transition={
                    isHoldingMotion
                      ? { duration: 0.28, ease: 'easeOut' }
                      : { duration: 5.5, repeat: Infinity, ease: 'easeInOut' }
                  }
                  className="absolute inset-1 rounded-[28px] overflow-hidden blur-2xl pointer-events-none"
                >
                  <img
                    src={currentTrack.cover}
                    alt=""
                    className="w-full h-full object-cover saturate-150"
                  />
                </motion.div>
              )}

              <motion.div
                animate={{
                  scale: isHoldingMotion ? 1.035 : isPlaying ? 1 : 0.92,
                }}
                transition={SHEET_SPRING}
                style={{
                  rotateX: isMotionPhoto ? tiltX : 0,
                  rotateY: isMotionPhoto ? tiltY : 0,
                  transformStyle: 'preserve-3d',
                  boxShadow: isPlaying
                    ? isLight
                      ? 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.75), 0 22px 46px rgba(15, 20, 35, 0.25)'
                      : 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.42), 0 24px 48px rgba(0, 0, 0, 0.85)'
                    : isLight
                    ? 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.65), 0 12px 26px rgba(15, 20, 35, 0.16)'
                    : 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.28), 0 14px 30px rgba(0, 0, 0, 0.75)',
                }}
                className="relative w-full h-full rounded-[20px] overflow-hidden border border-white/[0.16] will-change-transform"
              >
                {/* Parallax & Living Micro-Motion Photo Plane (60fps mobile orbital + gyro parallax) */}
                <motion.div
                  style={{
                    x: isMotionPhoto ? panX : 0,
                    y: isMotionPhoto ? panY : 0,
                  }}
                  animate={
                    isHoldingMotion && isMotionPhoto
                      ? { scale: 1.12, rotate: 0.6 }
                      : isMotionPhoto && isPlaying
                      ? { scale: [1.05, 1.11, 1.07, 1.05], rotate: [-0.4, 0.4, -0.2, -0.4] }
                      : { scale: isMotionPhoto ? 1.04 : 1, rotate: 0 }
                  }
                  transition={
                    isHoldingMotion
                      ? { duration: 0.35, ease: 'easeOut' }
                      : isMotionPhoto && isPlaying
                      ? { duration: 9, repeat: Infinity, ease: 'easeInOut' }
                      : SHEET_SPRING
                  }
                  className="w-full h-full will-change-transform"
                >
                  <SmartArtwork
                    src={currentTrack?.cover}
                    title={currentTrack?.title}
                    artist={currentTrack?.artist}
                    className="w-full h-full object-cover"
                    alt={currentTrack?.title}
                  />
                </motion.div>

                {/* Moving Ambient Specular Light Sweep (Motion Photo) */}
                {isMotionPhoto && isPlaying && (
                  <motion.div
                    aria-hidden="true"
                    animate={{ x: ['-120%', '140%'] }}
                    transition={{ duration: 6.5, repeat: Infinity, repeatDelay: 2.5, ease: 'easeInOut' }}
                    className="absolute inset-y-0 w-1/2 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(110deg, transparent 0%, rgba(255,255,255,0.16) 50%, transparent 100%)',
                    }}
                  />
                )}

                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, transparent 60%)',
                  }}
                />

                {/* Motion Photo / Static Quick Toggle Pill */}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={toggleMotionPhoto}
                  className="octav-on-media absolute bottom-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/75 backdrop-blur-md border border-white/25 text-white text-[10px] font-bold flex items-center gap-1 active:scale-95 transition-all cursor-pointer shadow-md"
                  title={isMotionPhoto ? 'Switch to static cover' : 'Enable Motion Photo'}
                  aria-label={isMotionPhoto ? 'Disable Motion Photo' : 'Enable Motion Photo'}
                >
                  <Aperture className={`w-3 h-3 ${isMotionPhoto ? 'text-[#1ed760]' : 'text-white/75'}`} />
                  <span className="text-white">{isMotionPhoto ? 'Motion' : 'Static'}</span>
                </button>
              </motion.div>
            </div>

            <div className="w-full flex flex-col items-center">

                {/* Track Title, Artist & Like Button */}
                <div className="w-full max-w-[340px] flex items-center justify-between mb-3 mt-1">
                  <div className="min-w-0 flex-1 pr-3">
                    <h1 className="text-xl font-extrabold text-white truncate tracking-tight">
                      {currentTrack?.title}
                    </h1>
                    <p
                      onClick={() => onOpenArtist?.(currentTrack?.artist)}
                      className="text-sm font-semibold text-white/65 hover:text-white hover:underline truncate mt-0.5 cursor-pointer transition-colors inline-block"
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
                <div className="w-full max-w-[340px] mb-3">
                  <LiquidGlassSlider
                    min={0}
                    max={Math.max(1, duration)}
                    step={0.1}
                    value={displayTime}
                    fillColor={isLight ? 'emerald' : 'white'}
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
                  <div className="flex items-center justify-between text-[11px] font-semibold text-white/55 -mt-0.5 tracking-tight">
                    <span>{formatTime(displayTime)}</span>
                    <span>{formatRemainingTime(displayTime, duration)}</span>
                  </div>
                </div>

                {/* Primary Playback Controls Row */}
                <div className="w-full max-w-[340px] flex items-center justify-between mb-3.5 px-1">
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
                fillColor={isLight ? 'emerald' : 'white'}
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

            {/* Secondary Bar: Jam Studio & Queue/Share */}
            <div className="w-full max-w-[340px] flex items-center justify-between pb-6 text-white/60 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <LiquidGlassButton
                  variant="pill"
                  onClick={onOpenStudio}
                  className="text-[11px] font-bold px-3 py-1.5 rounded-full text-[#1ed760]"
                  title="Open Musician Jam Practice Studio"
                >
                  <Zap className="w-3 h-3 fill-current" />
                  <span>Jam Studio</span>
                </LiquidGlassButton>

                <LiquidGlassButton
                  variant="pill"
                  onClick={onOpenPoster}
                  className="text-[11px] font-bold px-3 py-1.5 rounded-full text-white"
                  title="Open Song Poster & Motion Photo Studio"
                >
                  <Sparkles className="w-3 h-3 text-[#1ed760]" />
                  <span>Poster</span>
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
            style={
              isLight
                ? {
                    background:
                      'linear-gradient(145deg, rgba(255, 255, 255, 0.86) 0%, rgba(241, 245, 252, 0.78) 100%)',
                    backdropFilter: 'blur(28px) saturate(185%)',
                    border: '1px solid rgba(15, 20, 30, 0.08)',
                    boxShadow: '0 10px 28px rgba(15, 20, 35, 0.08)',
                  }
                : {
                    background:
                      'linear-gradient(145deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.02) 100%)',
                    backdropFilter: 'blur(32px) saturate(190%)',
                  }
            }
          >
            <div className="flex items-center justify-between mb-3 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                  Lyrics
                </span>
                {isLyricsIntro && currentTrack?.lyrics?.length > 0 && (
                  <span className="text-[10px] font-bold text-[#1ed760] bg-[#1ed760]/15 px-2 py-0.5 rounded-full">
                    Intro
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {currentTrack?.lyrics?.length > 0 && onChangeLyricsOffset && (
                  <div className="flex items-center rounded-full bg-white/[0.08] border border-white/10 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onChangeLyricsOffset((lyricsOffset || 0) - 0.5)}
                      className="px-2 py-1 text-[10px] font-bold text-white/80 hover:bg-white/15 cursor-pointer"
                      title="Delay/advance lyrics -0.5s"
                    >
                      -0.5s
                    </button>
                    {Math.abs(lyricsOffset || 0) >= 0.05 && (
                      <button
                        type="button"
                        onClick={() => onChangeLyricsOffset(0)}
                        className="px-1.5 py-1 text-[10px] font-mono font-bold text-[#1ed760] hover:bg-white/10 cursor-pointer"
                        title="Reset lyrics sync offset"
                      >
                        {lyricsOffset > 0 ? `+${lyricsOffset.toFixed(1)}s` : `${lyricsOffset.toFixed(1)}s`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onChangeLyricsOffset((lyricsOffset || 0) + 0.5)}
                      className="px-2 py-1 text-[10px] font-bold text-white/80 hover:bg-white/15 cursor-pointer"
                      title="Advance lyrics +0.5s"
                    >
                      +0.5s
                    </button>
                  </div>
                )}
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
                  const isLineActive = idx === activeLyricIdx;

                  return (
                    <p
                      key={idx}
                      onClick={() => onSeekTo(Math.max(0, line.time - (lyricsOffset || 0)))}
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
              ) : currentTrack?.plainLyrics ? (
                currentTrack.plainLyrics
                  .split(/\r?\n/)
                  .filter(Boolean)
                  .map((lineText, idx) => (
                    <p key={idx} className="text-sm font-semibold text-white/75 leading-relaxed">
                      {lineText}
                    </p>
                  ))
              ) : (
                <p className="text-sm text-white/40 italic py-4 text-center">
                  No synced lyrics available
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
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/25" />
              <span className="octav-on-media absolute top-3 left-3 text-[11px] font-extrabold uppercase tracking-wider text-white">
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
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default NowPlayingSheet;
