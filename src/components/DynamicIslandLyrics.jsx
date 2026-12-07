import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Play, Pause, SkipBack, SkipForward, ChevronUp, Maximize2, Music } from 'lucide-react';
import { SmartArtwork } from './SmartArtwork';
import { LIQUID_SPRING, DROPLET_SPRING } from '../utils/motionConfig';

/**
 * In-App Dynamic Island Live Lyrics (Faithful to Auvalys Island UX)
 * - Authentic OLED pitch-black capsule anchored below safe-area-top with cover-derived
 *   ambient rim glow (`island_glow_cover`), spinning cover disc (`island_spin_cover`),
 *   scrolling/crossfading synced lyric line (`COVER_LYRIC`), and live EQ wave (`island_eq_wave`).
 * - Tap capsule to morph into Auvalys Island Card with blurred inactive lines (`blur_other_lines`),
 *   progress bar, transport controls, auto-close timer, tap-outside & swipe-up collapse.
 */
export function DynamicIslandLyrics({
  enabled = true,
  visible = true,
  currentTrack,
  isPlaying = false,
  currentTime = 0,
  duration = 0,
  isLight = false,
  onTogglePlayPause,
  onPrevTrack,
  onNextTrack,
  onSeekTo,
  onOpenFullPlayer,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const autoCloseTimerRef = useRef(null);

  const effectiveOpen = Boolean(enabled && visible && currentTrack && isOpen);

  useEffect(() => {
    if (!visible || !enabled) {
      queueMicrotask(() => setIsOpen(false));
    }
  }, [visible, enabled]);

  // Auvalys `island_auto_close`: collapse expanded card after 9s of inactivity
  useEffect(() => {
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    if (!effectiveOpen) return undefined;
    autoCloseTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 9000);
    return () => {
      if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
    };
  }, [effectiveOpen, currentTime]);

  const bumpAutoClose = () => {
    if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
    autoCloseTimerRef.current = setTimeout(() => setIsOpen(false), 9000);
  };

  const rawLyrics = currentTrack?.lyrics;
  const syncedLyrics = useMemo(
    () => (Array.isArray(rawLyrics) ? rawLyrics : []),
    [rawLyrics]
  );

  const activeIndex = useMemo(() => {
    if (syncedLyrics.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < syncedLyrics.length; i += 1) {
      const nextTime = syncedLyrics[i + 1]?.time ?? Infinity;
      if (currentTime >= syncedLyrics[i].time && currentTime < nextTime) {
        found = i;
        break;
      }
    }
    return found;
  }, [syncedLyrics, currentTime]);

  const activeLine = activeIndex >= 0 ? syncedLyrics[activeIndex] : null;
  const prevLine = activeIndex > 0 ? syncedLyrics[activeIndex - 1] : null;
  const nextLine =
    activeIndex >= 0 && activeIndex + 1 < syncedLyrics.length
      ? syncedLyrics[activeIndex + 1]
      : syncedLyrics.length > 0 && activeIndex === -1
      ? syncedLyrics[0]
      : null;

  const pillHeadline = activeLine?.text
    ? activeLine.text
    : syncedLyrics.length > 0 && syncedLyrics[0]?.text
    ? syncedLyrics[0].text
    : `${currentTrack?.title || 'Now Playing'}`;

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const accentGlow = currentTrack?.palette?.primary || '#1ed760';

  if (!enabled || !visible || !currentTrack) return null;

  // Auvalys Dynamic Island stays pitch-black OLED hardware style with subtle cover rim glow
  const islandCapsuleStyle = {
    background: 'linear-gradient(180deg, #0b0c10 0%, #030305 100%)',
    boxShadow: isLight
      ? `inset 0 1px 0.6px rgba(255,255,255,0.22), 0 10px 26px rgba(15,20,35,0.28), 0 0 18px ${accentGlow}33`
      : `inset 0 1px 0.6px rgba(255,255,255,0.22), 0 12px 32px rgba(0,0,0,0.82), 0 0 20px ${accentGlow}38`,
    border: `1px solid rgba(255,255,255,0.14)`,
  };

  return (
    <>
      {/* Tap-outside backdrop when expanded */}
      <AnimatePresence>
        {effectiveOpen && (
          <motion.div
            key="dynamic-island-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setIsOpen(false)}
            className="absolute inset-0 z-40 bg-black/45 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      {/* Top Camera-Cutout Centered Island Shell */}
      <div
        data-testid="dynamic-island-lyrics"
        className="octav-on-media absolute inset-x-0 z-40 flex justify-center px-3 pointer-events-none select-none"
        style={{
          top: 'max(0.4rem, env(safe-area-inset-top))',
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {!effectiveOpen ? (
            <motion.button
              key="island-compact"
              type="button"
              onClick={() => setIsOpen(true)}
              initial={{ opacity: 0, y: -10, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.9 }}
              whileTap={{ scale: 0.96 }}
              transition={LIQUID_SPRING}
              style={islandCapsuleStyle}
              className="pointer-events-auto relative h-9 max-w-[min(332px,calc(100%-8px))] rounded-full pl-1.5 pr-3 flex items-center gap-2 overflow-hidden cursor-pointer text-white"
              title="Tap for Auvalys-style Dynamic Island Lyrics"
              aria-label="Dynamic Island Live Lyrics"
            >
              {/* Left Wing: Spinning Circular Cover Disc (island_spin_cover) */}
              <motion.div
                animate={isPlaying ? { rotate: 360 } : { rotate: 0 }}
                transition={
                  isPlaying
                    ? { duration: 10, repeat: Infinity, ease: 'linear' }
                    : { duration: 0.4 }
                }
                className="relative w-6 h-6 rounded-full overflow-hidden flex-shrink-0 border border-white/20 shadow-sm"
              >
                <SmartArtwork
                  src={currentTrack.cover}
                  title={currentTrack.title}
                  artist={currentTrack.artist}
                  className="w-full h-full object-cover"
                  alt={currentTrack.title}
                />
                <span className="absolute inset-[9px] rounded-full bg-black/80 border border-white/30 pointer-events-none" />
              </motion.div>

              {/* Center: Live Synced Lyric Line (`COVER_LYRIC`) */}
              <div className="min-w-0 flex-1 overflow-hidden text-left">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={`${currentTrack.id}-${activeIndex}-${pillHeadline}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="text-[11.5px] font-bold truncate leading-none text-white"
                  >
                    {pillHeadline}
                  </motion.p>
                </AnimatePresence>
              </div>

              {/* Right Wing: Animated Cover-Tinted Waveform Bars (`island_eq_wave`) */}
              <div className="flex items-center gap-[2px] h-3.5 flex-shrink-0">
                {[0.55, 1, 0.72, 0.9].map((h, i) => (
                  <span
                    key={i}
                    className="w-[2.5px] rounded-full eq-bar"
                    style={{
                      height: '11px',
                      backgroundColor: i % 2 === 0 ? '#1ed760' : '#ffffff',
                      transform: isPlaying ? undefined : `scaleY(${h * 0.4})`,
                      animation: isPlaying
                        ? `eq-bar-dance ${0.48 + i * 0.12}s ease-in-out ${i * 0.09}s infinite`
                        : 'none',
                    }}
                  />
                ))}
              </div>
            </motion.button>
          ) : (
            <motion.div
              key="island-expanded"
              drag="y"
              dragConstraints={{ top: -70, bottom: 0 }}
              dragElastic={{ top: 0.3, bottom: 0.08 }}
              dragSnapToOrigin
              dragMomentum={false}
              onPointerDown={bumpAutoClose}
              onDragEnd={(_e, info) => {
                if (info.offset.y < -25 || info.velocity.y < -200) {
                  setIsOpen(false);
                }
              }}
              initial={{ opacity: 0, y: -12, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.88 }}
              transition={DROPLET_SPRING}
              style={{ ...islandCapsuleStyle, touchAction: 'none' }}
              className="pointer-events-auto relative w-full max-w-[388px] rounded-[28px] p-4 overflow-hidden text-white"
            >
              {/* Subtle Cover-Derived Inner Ambient Glow (`island_glow_cover`) */}
              <div
                aria-hidden="true"
                className="absolute -top-10 inset-x-6 h-24 rounded-full blur-2xl opacity-30 pointer-events-none"
                style={{ background: accentGlow }}
              />

              {/* Track Header */}
              <div className="relative z-10 flex items-center justify-between gap-2.5 mb-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 border border-white/20 shadow-md">
                    <SmartArtwork
                      src={currentTrack.cover}
                      title={currentTrack.title}
                      artist={currentTrack.artist}
                      className="w-full h-full object-cover"
                      alt={currentTrack.title}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold truncate leading-tight text-white">
                      {currentTrack.title}
                    </p>
                    <p className="text-[11px] font-semibold truncate mt-0.5 text-white/65">
                      {currentTrack.artist}
                    </p>
                  </div>
                </div>

                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="flex items-center gap-1.5 flex-shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenFullPlayer?.();
                    }}
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Open Full Player"
                    aria-label="Open Full Player"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Collapse Dynamic Island"
                    aria-label="Collapse Dynamic Island"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 3-Line Context Lyrics Stage (`lyrics_blur_other_lines`) */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-10 rounded-2xl px-3.5 py-3 mb-3 bg-white/[0.06] border border-white/[0.06] flex flex-col gap-1.5"
              >
                {syncedLyrics.length > 0 ? (
                  <>
                    {prevLine && (
                      <p
                        onClick={() => {
                          bumpAutoClose();
                          onSeekTo?.(prevLine.time);
                        }}
                        className="text-[11px] font-semibold truncate text-white/45 blur-[0.75px] cursor-pointer transition-opacity hover:opacity-80"
                      >
                        {prevLine.text}
                      </p>
                    )}

                    <AnimatePresence mode="wait" initial={false}>
                      <motion.p
                        key={`${currentTrack.id}-${activeIndex}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        onClick={() => {
                          bumpAutoClose();
                          if (activeLine) onSeekTo?.(activeLine.time);
                        }}
                        className="text-sm font-extrabold leading-snug text-white cursor-pointer"
                      >
                        {activeLine?.text || syncedLyrics[0]?.text}
                      </motion.p>
                    </AnimatePresence>

                    {nextLine && (
                      <p
                        onClick={() => {
                          bumpAutoClose();
                          onSeekTo?.(nextLine.time);
                        }}
                        className="text-[11px] font-semibold truncate text-white/50 blur-[0.65px] cursor-pointer transition-opacity hover:opacity-80"
                      >
                        {nextLine.text}
                      </p>
                    )}
                  </>
                ) : currentTrack.plainLyrics ? (
                  <p className="text-xs font-semibold leading-relaxed line-clamp-3 text-white/75">
                    {currentTrack.plainLyrics}
                  </p>
                ) : (
                  <div className="flex items-center gap-2 py-1 text-xs font-medium text-white/70">
                    <Music className="w-3.5 h-3.5 text-[#1ed760]" />
                    <span>Live synced lyrics unavailable for this track</span>
                  </div>
                )}
              </div>

              {/* Progress Bar + Mini Transport Controls */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-10 flex flex-col gap-2"
              >
                <div className="w-full h-1 rounded-full overflow-hidden bg-white/15">
                  <div
                    className="h-full bg-[#1ED760] rounded-full transition-[width] duration-150 linear"
                    style={{ width: `${progressRatio * 100}%` }}
                  />
                </div>

                <div className="flex items-center justify-center gap-6 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      bumpAutoClose();
                      onPrevTrack?.();
                    }}
                    className="p-1.5 rounded-full text-white/90 hover:text-white active:scale-90 transition-transform cursor-pointer"
                    aria-label="Previous track"
                  >
                    <SkipBack className="w-4 h-4 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      bumpAutoClose();
                      onTogglePlayPause?.();
                    }}
                    className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center active:scale-90 transition-transform cursor-pointer shadow-md"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      bumpAutoClose();
                      onNextTrack?.(false);
                    }}
                    className="p-1.5 rounded-full text-white/90 hover:text-white active:scale-90 transition-transform cursor-pointer"
                    aria-label="Next track"
                  >
                    <SkipForward className="w-4 h-4 fill-current" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

export default DynamicIslandLyrics;
