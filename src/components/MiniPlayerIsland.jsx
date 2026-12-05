import React, { useState, useRef } from 'react';
import { motion, useMotionValue, useMotionValueEvent } from 'motion/react';
import { Play, Pause, Heart, Sliders, ListMusic } from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SmartArtwork } from './SmartArtwork';
import { DROPLET_SPRING, PLAYER_MORPH_SPRING } from '../utils/motionConfig';

/**
 * Floating Liquid Mini-Player Island
 * - Interactive drag-up gesture (-45px or velocity < -300) to morph continuously into Full-Screen Player.
 * - Protected right-side action buttons (stopPropagation on pointerDown & click).
 * - Shared layoutId="octav-player-surface" + layoutId="octav-active-artwork".
 */
export function MiniPlayerIsland({
  currentTrack,
  isPlaying,
  progress = 0,
  isLiked,
  onTogglePlayPause,
  onToggleLike,
  onExpandSheet,
  onOpenSpatialAudio,
  onOpenQueue,
  onDragProgress,
}) {
  const [heartBump, setHeartBump] = useState(0);
  const miniDragY = useMotionValue(0);
  const isDraggingRef = useRef(false);
  const dragMovedRef = useRef(false);

  useMotionValueEvent(miniDragY, 'change', (latestY) => {
    if (!onDragProgress) return;
    if (isDraggingRef.current || latestY < 0) {
      const ratio = Math.min(1, Math.max(0, -latestY / 160));
      onDragProgress(ratio);
    }
  });

  const handleLikeClick = (e) => {
    e.stopPropagation();
    onToggleLike(currentTrack);
    setHeartBump((c) => c + 1);
  };

  const handlePlayClick = (e) => {
    e.stopPropagation();
    onTogglePlayPause();
  };

  const handleCastClick = (e) => {
    e.stopPropagation();
    if (onOpenSpatialAudio) onOpenSpatialAudio();
  };

  const handleQueueClick = (e) => {
    e.stopPropagation();
    onOpenQueue?.();
  };

  const handleMetadataClick = (e) => {
    e.stopPropagation();
    if (dragMovedRef.current) return;
    onExpandSheet?.();
  };

  if (!currentTrack) return null;

  return (
    <motion.div
      data-testid="mini-player-island"
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={PLAYER_MORPH_SPRING}
      drag="y"
      dragConstraints={{ top: -180, bottom: 0 }}
      dragElastic={{ top: 0.35, bottom: 0.08 }}
      dragSnapToOrigin
      dragMomentum={false}
      style={{
        y: miniDragY,
        bottom: 'calc(max(0.75rem, env(safe-area-inset-bottom)) + 72px)',
      }}
      onDragStart={() => {
        isDraggingRef.current = true;
        dragMovedRef.current = false;
      }}
      onDrag={(_e, info) => {
        if (Math.abs(info.offset.y) > 6) {
          dragMovedRef.current = true;
        }
      }}
      onDragEnd={(_e, info) => {
        isDraggingRef.current = false;
        const shouldExpand = info.offset.y < -45 || info.velocity.y < -300;
        if (shouldExpand) {
          onDragProgress?.(1);
          onExpandSheet?.();
        } else {
          onDragProgress?.(0);
        }
        requestAnimationFrame(() => {
          dragMovedRef.current = false;
        });
      }}
      className="absolute inset-x-3 z-40 select-none pointer-events-auto touch-none cursor-grab active:cursor-grabbing will-change-transform"
    >
      <div
        onClick={handleMetadataClick}
        className="relative h-14 cursor-pointer active:scale-[0.99] transition-transform duration-150"
      >
        {/* Morphing Liquid Glass Container Shell */}
        <motion.div
          layoutId="octav-player-surface"
          transition={PLAYER_MORPH_SPRING}
          style={{ borderRadius: 24 }}
          className="liquid-glass-dock lg-rim absolute inset-0 overflow-hidden pointer-events-none"
        >
          {/* Clean inner-edge progress bar (zero neon halo) */}
          <div className="absolute bottom-0 inset-x-3 h-[2px] overflow-hidden bg-white/10 z-20 pointer-events-none rounded-full">
            <div
              className="h-full bg-[#1ED760] transition-[width] duration-100 ease-linear"
              style={{
                width: `${Math.min(100, Math.max(0, (progress || 0) * 100))}%`,
              }}
            />
          </div>
        </motion.div>

        <div className="relative z-10 w-full h-full px-2.5 flex items-center justify-between">
          {/* Left Tap / Drag Track Metadata Zone */}
          <div
            onClick={handleMetadataClick}
            className="flex items-center gap-2.5 min-w-0 flex-1 pr-2 cursor-pointer group active:opacity-85 transition-opacity"
            title="Tap or drag up to expand Now Playing view"
          >
            <motion.div
              layoutId="octav-active-artwork"
              transition={PLAYER_MORPH_SPRING}
              style={{ borderRadius: 10 }}
              className="relative w-10 h-10 overflow-hidden flex-shrink-0 bg-neutral-900 border border-white/[0.12] shadow-md group-hover:scale-105 transition-transform duration-300"
            >
              <SmartArtwork
                src={currentTrack.cover}
                title={currentTrack.title}
                artist={currentTrack.artist}
                className="w-full h-full object-cover"
                alt={currentTrack.title}
              />
            </motion.div>

            <motion.div
              initial={false}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              className="min-w-0 flex-1 overflow-hidden"
            >
              <p className="text-xs font-bold text-white truncate leading-tight drop-shadow-sm group-hover:text-[#1ED760] transition-colors">
                {currentTrack.title}
              </p>
              <p className="text-[11px] font-medium text-white/70 truncate leading-tight mt-0.5">
                {currentTrack.artist}
              </p>
            </motion.div>
          </div>

          {/* Right Controls Row (Protected against accidental drag/expand) */}
          <motion.div
            initial={false}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 flex-shrink-0"
          >
            <LiquidGlassButton
              variant="glass"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleCastClick}
              className="w-8 h-8 rounded-full text-white/80"
              title="Spatial Audio & EQ"
              ariaLabel="Spatial Audio and EQ"
            >
              <Sliders className="w-3.5 h-3.5" />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="glass"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleQueueClick}
              className="w-8 h-8 rounded-full text-white/80"
              title="Open Up Next Queue"
              ariaLabel="Open Up Next Queue"
            >
              <ListMusic className="w-3.5 h-3.5" />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="glass"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleLikeClick}
              className="w-8 h-8 rounded-full"
              title={isLiked ? 'Remove from your Library' : 'Save to your Library'}
              ariaLabel={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            >
              <motion.span
                key={heartBump}
                initial={heartBump > 0 ? { scale: 0.72, rotate: -14 } : false}
                animate={{ scale: 1, rotate: 0 }}
                transition={DROPLET_SPRING}
                className="inline-flex"
              >
                <Heart
                  className={`w-3.5 h-3.5 transition-colors ${
                    isLiked ? 'fill-[#1ED760] text-[#1ED760]' : 'text-white/85'
                  }`}
                />
              </motion.span>
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="solid"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handlePlayClick}
              className="w-9 h-9 rounded-full"
              title={isPlaying ? 'Pause' : 'Play'}
              ariaLabel={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </LiquidGlassButton>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}

export default MiniPlayerIsland;
