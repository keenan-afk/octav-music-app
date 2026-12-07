import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Play, Pause, SkipBack, SkipForward, ChevronUp, Maximize2, Music } from 'lucide-react';
import { SmartArtwork } from './SmartArtwork';
import { LIQUID_SPRING, DROPLET_SPRING } from '../utils/motionConfig';
import { DEFAULT_ISLAND_CONFIG } from '../services/dynamicIslandConfig';

/**
 * Auvalys-style Dynamic Island Live Lyrics
 * - Supports "Fit to the front camera" split capsule around a center camera cutout gap (`cameraGap`),
 *   plus unified compact pill mode when `fitCamera` is false.
 * - Styles: `oled` (pitch black), `smoked` (smoked glass with sheen), `frosted` (light/frosted adaptive).
 * - Contents: `cover_lyric` (Cover + Lyric line), `cover_eq` (Cover + Wave EQ), `lyric_only`.
 * - Spinning circular cover (`spinCover`), album-derived edge glow (`showGlow`), blurred context lyrics
 *   (`blurOtherLines`), progress bar (`showProgress`), and inactivity auto-close (`autoClose`).
 */
export function DynamicIslandLyrics({
  config = DEFAULT_ISLAND_CONFIG,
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
  const cfg = { ...DEFAULT_ISLAND_CONFIG, ...(config || {}) };
  const [isOpen, setIsOpen] = useState(false);
  const autoCloseTimerRef = useRef(null);

  const effectiveOpen = Boolean(cfg.enabled && visible && currentTrack && isOpen);

  useEffect(() => {
    if (!visible || !cfg.enabled) {
      queueMicrotask(() => setIsOpen(false));
    }
  }, [visible, cfg.enabled]);

  useEffect(() => {
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    if (!effectiveOpen || !cfg.autoClose) return undefined;
    autoCloseTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 8500);
    return () => {
      if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
    };
  }, [effectiveOpen, cfg.autoClose, currentTime]);

  const bumpAutoClose = () => {
    if (!cfg.autoClose) return;
    if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
    autoCloseTimerRef.current = setTimeout(() => setIsOpen(false), 8500);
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
    : currentTrack?.title || 'Now Playing';

  // When splitting around the front camera cutout, divide the active lyric line cleanly left/right
  const [leftSplitText, rightSplitText] = useMemo(() => {
    const words = String(pillHeadline || '').trim().split(/\s+/).filter(Boolean);
    if (words.length <= 1) return [pillHeadline, currentTrack?.artist || ''];
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }, [pillHeadline, currentTrack?.artist]);

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const accentGlow = currentTrack?.palette?.primary || '#1ed760';

  if (!cfg.enabled || !visible || !currentTrack) return null;

  const isFrostedLight = cfg.style === 'frosted' && isLight;
  const islandStyle = (() => {
    const glowShadow = cfg.showGlow ? `, 0 0 22px ${accentGlow}44` : '';
    if (cfg.style === 'smoked') {
      return {
        background:
          'linear-gradient(155deg, rgba(22, 24, 34, 0.88) 0%, rgba(10, 11, 16, 0.92) 100%)',
        backdropFilter: 'blur(28px) saturate(190%)',
        WebkitBackdropFilter: 'blur(28px) saturate(190%)',
        boxShadow: `inset 0 1px 0.8px rgba(255,255,255,0.34), inset 0 -1px 0.6px rgba(255,255,255,0.08), 0 12px 32px rgba(0,0,0,0.72)${glowShadow}`,
        border: '1px solid rgba(255,255,255,0.16)',
      };
    }
    if (isFrostedLight) {
      return {
        background:
          'linear-gradient(155deg, rgba(255, 255, 255, 0.92) 0%, rgba(240, 244, 252, 0.88) 100%)',
        backdropFilter: 'blur(28px) saturate(190%)',
        WebkitBackdropFilter: 'blur(28px) saturate(190%)',
        boxShadow: `inset 0 1.5px 1px rgba(255,255,255,1), 0 10px 28px rgba(15,20,35,0.18)${glowShadow}`,
        border: '1px solid rgba(15,20,30,0.10)',
      };
    }
    return {
      background: 'linear-gradient(180deg, #07080c 0%, #010102 100%)',
      boxShadow: `inset 0 1px 0.6px rgba(255,255,255,0.2), 0 12px 32px rgba(0,0,0,0.85)${glowShadow}`,
      border: '1px solid rgba(255,255,255,0.12)',
    };
  })();

  const primaryInk = isFrostedLight ? 'text-[#0f141e]' : 'text-white';
  const secondaryInk = isFrostedLight ? 'text-[#0f141e]/65' : 'text-white/65';
  const mutedInk = isFrostedLight ? 'text-[#0f141e]/45' : 'text-white/45';

  const renderCoverBadge = () => (
    <motion.div
      animate={cfg.spinCover && isPlaying ? { rotate: 360 } : { rotate: 0 }}
      transition={
        cfg.spinCover && isPlaying
          ? { duration: 10, repeat: Infinity, ease: 'linear' }
          : { duration: 0.35 }
      }
      className={`relative w-6 h-6 ${
        cfg.spinCover ? 'rounded-full' : 'rounded-md'
      } overflow-hidden flex-shrink-0 border border-white/25 shadow-sm`}
    >
      <SmartArtwork
        src={currentTrack.cover}
        title={currentTrack.title}
        artist={currentTrack.artist}
        className="w-full h-full object-cover"
        alt={currentTrack.title}
      />
      {cfg.spinCover && (
        <span className="absolute inset-[9px] rounded-full bg-black/80 border border-white/30 pointer-events-none" />
      )}
    </motion.div>
  );

  const renderWaveBars = () => (
    <div className="flex items-center gap-[2px] h-3.5 flex-shrink-0">
      {[0.55, 1, 0.72, 0.9].map((h, i) => (
        <span
          key={i}
          className="w-[2.5px] rounded-full eq-bar"
          style={{
            height: '11px',
            backgroundColor: i % 2 === 0 ? '#1ed760' : isFrostedLight ? '#0f141e' : '#ffffff',
            transform: isPlaying ? undefined : `scaleY(${h * 0.4})`,
            animation: isPlaying
              ? `eq-bar-dance ${0.48 + i * 0.12}s ease-in-out ${i * 0.09}s infinite`
              : 'none',
          }}
        />
      ))}
    </div>
  );

  return (
    <>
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

      {/* Camera-Centered Dynamic Island Shell */}
      <div
        data-testid="dynamic-island-lyrics"
        className={`${isFrostedLight ? '' : 'octav-on-media'} absolute inset-x-0 z-40 flex justify-center px-3 pointer-events-none select-none`}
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
              initial={{ opacity: 0, y: -10, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.92 }}
              whileTap={{ scale: 0.97 }}
              transition={LIQUID_SPRING}
              style={islandStyle}
              className={`pointer-events-auto relative h-9 max-w-[min(350px,calc(100%-8px))] rounded-full px-2 flex items-center gap-2 overflow-hidden cursor-pointer ${primaryInk}`}
              title="Tap to expand Dynamic Island"
              aria-label="Dynamic Island Live Lyrics"
            >
              {cfg.fitCamera ? (
                /* Fit around front camera cutout: Left Wing | Camera Hole Gap | Right Wing */
                <div className="flex items-center min-w-0 w-full justify-between">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 pr-1">
                    {cfg.content !== 'lyric_only' && renderCoverBadge()}
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={`${currentTrack.id}-${activeIndex}-L`}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.16 }}
                        className={`text-[11px] font-bold truncate leading-none ${primaryInk}`}
                      >
                        {cfg.content === 'cover_eq' ? currentTrack.title : leftSplitText}
                      </motion.span>
                    </AnimatePresence>
                  </div>

                  {/* Physical Camera Cutout Gap (`cameraGap`) */}
                  <div
                    aria-hidden="true"
                    className="flex-shrink-0 flex items-center justify-center"
                    style={{ width: `${cfg.cameraGap}px` }}
                  >
                    <span className="w-4 h-4 rounded-full bg-black border border-white/15 shadow-inner flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#18212f]" />
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0 flex-1 pl-1 justify-end">
                    {cfg.content !== 'cover_eq' ? (
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                          key={`${currentTrack.id}-${activeIndex}-R`}
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -5 }}
                          transition={{ duration: 0.16 }}
                          className={`text-[11px] font-bold truncate leading-none text-right ${
                            rightSplitText ? primaryInk : secondaryInk
                          }`}
                        >
                          {rightSplitText || currentTrack.artist}
                        </motion.span>
                      </AnimatePresence>
                    ) : (
                      <span className={`text-[10px] font-semibold truncate ${secondaryInk}`}>
                        {currentTrack.artist}
                      </span>
                    )}
                    {renderWaveBars()}
                  </div>
                </div>
              ) : (
                /* Standard Unified Dynamic Island Capsule */
                <>
                  {cfg.content !== 'lyric_only' && renderCoverBadge()}
                  <div className="min-w-0 flex-1 overflow-hidden text-left">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.p
                        key={`${currentTrack.id}-${activeIndex}-${pillHeadline}`}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.16 }}
                        className={`text-[11.5px] font-bold truncate leading-none ${primaryInk}`}
                      >
                        {cfg.content === 'cover_eq' ? `${currentTrack.title} • ${currentTrack.artist}` : pillHeadline}
                      </motion.p>
                    </AnimatePresence>
                  </div>
                  {renderWaveBars()}
                </>
              )}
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
              style={{ ...islandStyle, touchAction: 'none' }}
              className={`pointer-events-auto relative w-full max-w-[388px] rounded-[28px] p-4 overflow-hidden ${primaryInk}`}
            >
              {cfg.showGlow && (
                <div
                  aria-hidden="true"
                  className="absolute -top-10 inset-x-6 h-24 rounded-full blur-2xl opacity-30 pointer-events-none"
                  style={{ background: accentGlow }}
                />
              )}

              {/* Header */}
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
                      isFrostedLight ? 'bg-black/5 hover:bg-black/10 text-[#0f141e]' : 'bg-white/10 hover:bg-white/20 text-white'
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
                      isFrostedLight ? 'bg-black/5 hover:bg-black/10 text-[#0f141e]' : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                    title="Collapse Dynamic Island"
                    aria-label="Collapse Dynamic Island"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 3-Line Context Lyrics Stage (`blurOtherLines`) */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className={`relative z-10 rounded-2xl px-3.5 py-3 mb-3 flex flex-col gap-1.5 border ${
                  isFrostedLight ? 'bg-black/[0.04] border-black/[0.06]' : 'bg-white/[0.06] border-white/[0.06]'
                }`}
              >
                {syncedLyrics.length > 0 ? (
                  <>
                    {prevLine && (
                      <p
                        onClick={() => {
                          bumpAutoClose();
                          onSeekTo?.(prevLine.time);
                        }}
                        className={`text-[11px] font-semibold truncate cursor-pointer transition-opacity hover:opacity-80 ${mutedInk} ${
                          cfg.blurOtherLines ? 'blur-[0.85px]' : ''
                        }`}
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
                        transition={{ duration: 0.16 }}
                        onClick={() => {
                          bumpAutoClose();
                          if (activeLine) onSeekTo?.(activeLine.time);
                        }}
                        className={`text-sm font-extrabold leading-snug cursor-pointer ${primaryInk}`}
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
                        className={`text-[11px] font-semibold truncate cursor-pointer transition-opacity hover:opacity-80 ${mutedInk} ${
                          cfg.blurOtherLines ? 'blur-[0.75px]' : ''
                        }`}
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

              {/* Progress + Mini Transport */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-10 flex flex-col gap-2"
              >
                {cfg.showProgress && (
                  <div className={`w-full h-1 rounded-full overflow-hidden ${isFrostedLight ? 'bg-black/10' : 'bg-white/15'}`}>
                    <div
                      className="h-full bg-[#1ED760] rounded-full transition-[width] duration-150 linear"
                      style={{ width: `${progressRatio * 100}%` }}
                    />
                  </div>
                )}

                <div className="flex items-center justify-center gap-6 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      bumpAutoClose();
                      onPrevTrack?.();
                    }}
                    className={`p-1.5 rounded-full active:scale-90 transition-transform cursor-pointer ${primaryInk}`}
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
                    className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer shadow-md ${
                      isFrostedLight ? 'bg-[#0f141e] text-white' : 'bg-white text-black'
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
                    onClick={() => {
                      bumpAutoClose();
                      onNextTrack?.(false);
                    }}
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
