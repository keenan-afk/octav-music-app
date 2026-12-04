import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, Heart, Sliders, ListMusic } from 'lucide-react';
import { LiquidSurface } from './LiquidGlassFilter';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SmartArtwork } from './SmartArtwork';
import { DROPLET_SPRING } from '../utils/motionConfig';

/**
 * Floating Liquid Mini-Player Island
 * Powered cleanly by motion/react springs with zero GSAP conflict.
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
}) {
  const [heartBump, setHeartBump] = useState(0);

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

  if (!currentTrack) return null;

  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={DROPLET_SPRING}
      className="absolute inset-x-3 z-40 select-none pointer-events-auto"
      style={{ bottom: 'calc(max(0.75rem, env(safe-area-inset-bottom)) + 72px)' }}
    >
      <LiquidSurface
        onClick={onExpandSheet}
        className="h-14 rounded-2xl cursor-pointer active:scale-[0.99] transition-transform duration-150"
      >
        <div className="relative w-full h-full px-2.5 flex items-center justify-between">
          {/* Click-to-Expand Track Metadata Zone */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              onExpandSheet();
            }}
            className="flex items-center gap-2.5 min-w-0 flex-1 pr-2 cursor-pointer group active:opacity-85 transition-opacity"
            title="Tap to expand Now Playing view"
          >
            <div className="relative w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-neutral-900 border border-white/[0.12] shadow-md group-hover:scale-105 transition-transform duration-300">
              <SmartArtwork
                src={currentTrack.cover}
                title={currentTrack.title}
                artist={currentTrack.artist}
                className="w-full h-full object-cover"
                alt={currentTrack.title}
              />
            </div>

            <div className="min-w-0 flex-1 overflow-hidden">
              <p className="text-xs font-bold text-white truncate leading-tight drop-shadow-sm group-hover:text-[#1ED760] transition-colors">
                {currentTrack.title}
              </p>
              <p className="text-[11px] font-medium text-white/70 truncate leading-tight mt-0.5">
                {currentTrack.artist}
              </p>
            </div>
          </div>

          {/* Right Controls Row */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <LiquidGlassButton
              variant="glass"
              onClick={handleCastClick}
              className="w-8 h-8 rounded-full text-white/80"
              title="Spatial Audio & EQ"
              ariaLabel="Spatial Audio and EQ"
            >
              <Sliders className="w-3.5 h-3.5" />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="glass"
              onClick={(e) => {
                e.stopPropagation();
                onOpenQueue?.();
              }}
              className="w-8 h-8 rounded-full text-white/80"
              title="Open Up Next Queue"
              ariaLabel="Open Up Next Queue"
            >
              <ListMusic className="w-3.5 h-3.5" />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="glass"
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
          </div>
        </div>

        {/* Clean inner-edge progress bar (zero neon halo) */}
        <div className="absolute bottom-0 inset-x-0 h-[2px] overflow-hidden bg-white/10 z-20 pointer-events-none rounded-b-2xl">
          <div
            className="h-full bg-[#1ED760] transition-[width] duration-100 ease-linear"
            style={{
              width: `${Math.min(100, Math.max(0, (progress || 0) * 100))}%`,
            }}
          />
        </div>
      </LiquidSurface>
    </motion.div>
  );
}

export default MiniPlayerIsland;
