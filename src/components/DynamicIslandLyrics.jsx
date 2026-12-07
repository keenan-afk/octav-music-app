import React, { useState, useMemo, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Play, Pause, SkipBack, SkipForward, ChevronUp, Maximize2, Music } from 'lucide-react';
import { SmartArtwork } from './SmartArtwork';
import { LIQUID_SPRING, DROPLET_SPRING } from '../utils/motionConfig';

/**
 * In-App Dynamic Island Live Lyrics (Auvalys-inspired)
 * - Persistent top floating Liquid Glass pill synced line-by-line to active playback.
 * - Tap pill to expand compact 3-line blurred-context lyrics stage & mini controls.
 * - Tap outside or swipe upward on expanded island to collapse smoothly.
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

  // Auto-collapse when hidden (e.g., Full-Screen Player opened) or switched off in Settings
  const effectiveOpen = Boolean(enabled && visible && currentTrack && isOpen);

  useEffect(() => {
    if (!visible || !enabled) {
      queueMicrotask(() => setIsOpen(false));
    }
  }, [visible, enabled]);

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
    : currentTrack?.title || 'Now Playing';

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  if (!enabled || !visible || !currentTrack) return null;

  const glassStyle = isLight
    ? {
        background:
          'linear-gradient(145deg, rgba(255, 255, 255, 0.92) 0%, rgba(242, 246, 252, 0.86) 100%)',
        backdropFilter: 'blur(26px) saturate(190%)',
        WebkitBackdropFilter: 'blur(26px) saturate(190%)',
        boxShadow:
          'inset 0 1.5px 1px rgba(255,255,255,1), inset 0 -1px 0.8px rgba(15,20,30,0.08), 0 12px 32px rgba(15,20,35,0.16)',
        border: '1px solid rgba(15,20,30,0.10)',
      }
    : {
        background:
          'linear-gradient(145deg, rgba(16, 17, 23, 0.92) 0%, rgba(9, 10, 14, 0.95) 100%)',
        backdropFilter: 'blur(26px) saturate(190%)',
        WebkitBackdropFilter: 'blur(26px) saturate(190%)',
        boxShadow:
          'inset 0 1px 0.6px rgba(255,255,255,0.34), inset 0 -1px 0.6px rgba(255,255,255,0.08), 0 14px 36px rgba(0,0,0,0.68)',
        border: '1px solid rgba(255,255,255,0.12)',
      };

  const primaryInk = isLight ? 'text-[#0f141e]' : 'text-white';
  const secondaryInk = isLight ? 'text-[#0f141e]/65' : 'text-white/65';
  const mutedBlurInk = isLight ? 'text-[#0f141e]/45' : 'text-white/45';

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
            className="absolute inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      {/* Top Safe-Area Anchored Island Shell */}
      <div
        data-testid="dynamic-island-lyrics"
        className="absolute inset-x-0 z-40 flex justify-center px-3 pointer-events-none select-none"
        style={{
          top: 'max(0.45rem, env(safe-area-inset-top))',
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {!effectiveOpen ? (
            <motion.button
              key="island-compact"
              type="button"
              onClick={() => setIsOpen(true)}
              initial={{ opacity: 0, y: -10, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.92 }}
              whileTap={{ scale: 0.96 }}
              transition={LIQUID_SPRING}
              style={glassStyle}
              className="pointer-events-auto relative h-9 max-w-[min(324px,calc(100%-8px))] rounded-full pl-1.5 pr-3 flex items-center gap-2 overflow-hidden cursor-pointer"
              title="Tap for Live Lyrics preview"
              aria-label="Dynamic Island Live Lyrics"
            >
              {/* Artwork Mini Badge */}
              <div className="relative w-6 h-6 rounded-full overflow-hidden flex-shrink-0 border border-white/15">
                <SmartArtwork
                  src={currentTrack.cover}
                  title={currentTrack.title}
                  artist={currentTrack.artist}
                  className="w-full h-full object-cover"
                  alt={currentTrack.title}
                />
              </div>

              {/* Animated Synced Lyric Line */}
              <div className="min-w-0 flex-1 overflow-hidden text-left">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={`${currentTrack.id}-${activeIndex}-${pillHeadline}`}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className={`text-[11.5px] font-bold truncate leading-none ${primaryInk}`}
                  >
                    {pillHeadline}
                  </motion.p>
                </AnimatePresence>
              </div>

              {/* Micro Animated Spectrum / Music Cue */}
              <div className="flex items-end gap-[2px] h-3 flex-shrink-0">
                {[0.55, 0.95, 0.65].map((h, i) => (
                  <span
                    key={i}
                    className={`w-[2.5px] rounded-full bg-[#1ed760] eq-bar`}
                    style={{
                      height: '10px',
                      transform: isPlaying ? undefined : `scaleY(${h * 0.45})`,
                      animation: isPlaying
                        ? `eq-bar-dance ${0.55 + i * 0.14}s ease-in-out ${i * 0.1}s infinite`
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
              onDragEnd={(_e, info) => {
                if (info.offset.y < -25 || info.velocity.y < -200) {
                  setIsOpen(false);
                }
              }}
              initial={{ opacity: 0, y: -12, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.9 }}
              transition={DROPLET_SPRING}
              style={{ ...glassStyle, touchAction: 'none' }}
              className="pointer-events-auto relative w-full max-w-[388px] rounded-[28px] p-4 overflow-hidden"
            >
              {/* Track Header */}
              <div className="flex items-center justify-between gap-2.5 mb-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 border border-white/15 shadow-md">
                    <SmartArtwork
                      src={currentTrack.cover}
                      title={currentTrack.title}
                      artist={currentTrack.artist}
                      className="w-full h-full object-cover"
                      alt={currentTrack.title}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-extrabold truncate leading-tight ${primaryInk}`}>
                      {currentTrack.title}
                    </p>
                    <p className={`text-[11px] font-semibold truncate mt-0.5 ${secondaryInk}`}>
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
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isLight ? 'bg-black/5 hover:bg-black/10 text-[#0f141e]' : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                    title="Open Full Player"
                    aria-label="Open Full Player"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isLight ? 'bg-black/5 hover:bg-black/10 text-[#0f141e]' : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                    title="Collapse Dynamic Island"
                    aria-label="Collapse Dynamic Island"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 3-Line Context Lyrics Stage (Blurred Context + Focused Active Line) */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className={`rounded-2xl px-3.5 py-3 mb-3 flex flex-col gap-1.5 ${
                  isLight ? 'bg-black/[0.04]' : 'bg-white/[0.05]'
                }`}
              >
                {syncedLyrics.length > 0 ? (
                  <>
                    {prevLine && (
                      <p
                        onClick={() => onSeekTo?.(prevLine.time)}
                        className={`text-[11px] font-semibold truncate blur-[0.4px] cursor-pointer transition-opacity hover:opacity-80 ${mutedBlurInk}`}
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
                        onClick={() => activeLine && onSeekTo?.(activeLine.time)}
                        className={`text-sm font-extrabold leading-snug cursor-pointer ${primaryInk}`}
                      >
                        {activeLine?.text || syncedLyrics[0]?.text}
                      </motion.p>
                    </AnimatePresence>

                    {nextLine && (
                      <p
                        onClick={() => onSeekTo?.(nextLine.time)}
                        className={`text-[11px] font-semibold truncate blur-[0.3px] cursor-pointer transition-opacity hover:opacity-80 ${mutedBlurInk}`}
                      >
                        {nextLine.text}
                      </p>
                    )}
                  </>
                ) : currentTrack.plainLyrics ? (
                  <p className={`text-xs font-semibold leading-relaxed line-clamp-3 ${secondaryInk}`}>
                    {currentTrack.plainLyrics}
                  </p>
                ) : (
                  <div className={`flex items-center gap-2 py-1 text-xs font-medium ${secondaryInk}`}>
                    <Music className="w-3.5 h-3.5 text-[#1ed760]" />
                    <span>Live synced lyrics unavailable for this track</span>
                  </div>
                )}
              </div>

              {/* Progress Bar + Mini Transport Controls */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="flex flex-col gap-2"
              >
                <div className={`w-full h-1 rounded-full overflow-hidden ${isLight ? 'bg-black/10' : 'bg-white/15'}`}>
                  <div
                    className="h-full bg-[#1ED760] rounded-full transition-[width] duration-150 linear"
                    style={{ width: `${progressRatio * 100}%` }}
                  />
                </div>

                <div className="flex items-center justify-center gap-5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onPrevTrack?.()}
                    className={`p-1.5 rounded-full active:scale-90 transition-transform cursor-pointer ${primaryInk}`}
                    aria-label="Previous track"
                  >
                    <SkipBack className="w-4 h-4 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onTogglePlayPause?.()}
                    className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer shadow-md ${
                      isLight ? 'bg-[#0f141e] text-white' : 'bg-white text-black'
                    }`}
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
                    onClick={() => onNextTrack?.(false)}
                    className={`p-1.5 rounded-full active:scale-90 transition-transform cursor-pointer ${primaryInk}`}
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
