import React, { useState, useRef } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, Heart, ListMusic } from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SmartArtwork } from './SmartArtwork';
import { DROPLET_SPRING } from '../utils/motionConfig';

/**
 * Floating Smoked Liquid Glass Mini-Player Island
 * - Smooth finger-tracking pull-up gesture (drag="y", no broken layoutId).
 * - Protected right-side action buttons (stopPropagation on pointerDown & click).
 * - Triggers Full-Screen Player sheet when dragged past -35px or flicked (velocity.y < -250).
 */
export function MiniPlayerIsland({
  currentTrack,
  isPlaying,
  isHidden = false,
  progress = 0,
  isLiked,
  onTogglePlayPause,
  onToggleLike,
  onExpandSheet,
  onOpenQueue,
  isLight = false,
}) {
  const [heartBump, setHeartBump] = useState(0);
  const dragMovedRef = useRef(false);

  const handleLikeClick = (e) => {
    e.stopPropagation();
    onToggleLike(currentTrack);
    setHeartBump((c) => c + 1);
  };

  const handlePlayClick = (e) => {
    e.stopPropagation();
    onTogglePlayPause();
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
      drag="y"
      dragConstraints={{ top: -90, bottom: 0 }}
      dragElastic={{ top: 0.3, bottom: 0.05 }}
      dragSnapToOrigin={true}
      dragMomentum={false}
      style={{
        touchAction: 'none',
        bottom: 'calc(max(0.75rem, env(safe-area-inset-bottom)) + 72px)',
      }}
      onPointerDown={() => {
        dragMovedRef.current = false;
      }}
      onDragStart={() => {
        dragMovedRef.current = false;
      }}
      onDrag={(_e, info) => {
        if (Math.abs(info.offset.y) >= 6) {
          dragMovedRef.current = true;
        }
      }}
      onDragEnd={(_e, info) => {
        if (info.offset.y < -35 || info.velocity.y < -250) {
          onExpandSheet?.();
        }
        requestAnimationFrame(() => {
          dragMovedRef.current = false;
        });
      }}
      className={`absolute inset-x-3 z-40 select-none touch-none cursor-grab active:cursor-grabbing transition-opacity duration-200 ${
        isHidden ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
    >
      <div
        onClick={handleMetadataClick}
        className="relative h-14 cursor-pointer active:scale-[0.99] transition-transform duration-150"
      >
        {/* Solid Smoked / Frosted Liquid Glass Container Shell (zero bleed-through) */}
        <div
          className="absolute inset-0 overflow-hidden rounded-[22px] pointer-events-none"
          style={
            isLight
              ? {
                  background:
                    'linear-gradient(135deg, rgba(255, 255, 255, 0.90) 0%, rgba(242, 245, 251, 0.86) 100%)',
                  backdropFilter: 'blur(28px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(28px) saturate(180%)',
                  boxShadow:
                    'inset 0 1.5px 1px rgba(255,255,255,1), inset 0 -1px 0.8px rgba(15,20,30,0.08), 0 12px 30px rgba(15,20,35,0.16)',
                  border: '1px solid rgba(15,20,30,0.08)',
                }
              : {
                  background:
                    'linear-gradient(135deg, rgba(24, 24, 30, 0.84) 0%, rgba(12, 12, 16, 0.90) 100%)',
                  backdropFilter: 'blur(28px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(28px) saturate(180%)',
                  boxShadow:
                    'inset 0 1px 0.5px rgba(255,255,255,0.38), inset 0 -1px 0.5px rgba(255,255,255,0.08), 0 12px 32px rgba(0,0,0,0.65)',
                }
          }
        >
          {/* Subtle Blurred Album Artwork Color Tint Layer */}
          <div className="absolute inset-0 overflow-hidden rounded-[22px] pointer-events-none">
            {currentTrack.cover && (
              <img
                src={currentTrack.cover}
                alt=""
                aria-hidden="true"
                className={`w-full h-full object-cover scale-150 blur-xl ${
                  isLight ? 'opacity-15' : 'opacity-20'
                }`}
              />
            )}
            <div
              className={`absolute inset-0 blur-xl ${isLight ? 'opacity-15' : 'opacity-20'}`}
              style={{
                background: `radial-gradient(circle at 20% 50%, ${
                  currentTrack?.palette?.primary || '#1ed760'
                }, transparent 70%)`,
              }}
            />
          </div>

          {/* Clean inner-edge progress bar */}
          <div
            className={`absolute bottom-0 inset-x-3 h-[2px] overflow-hidden z-20 pointer-events-none rounded-full ${
              isLight ? 'bg-black/10' : 'bg-white/10'
            }`}
          >
            <div
              className="h-full bg-[#1ED760] transition-[width] duration-100 ease-linear"
              style={{
                width: `${Math.min(100, Math.max(0, (progress || 0) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="relative z-10 w-full h-full px-2.5 flex items-center justify-between">
          {/* Left Tap / Drag Track Metadata Zone */}
          <div
            onClick={handleMetadataClick}
            className="flex items-center gap-2.5 min-w-0 flex-1 pr-2 cursor-pointer group active:opacity-85 transition-opacity"
            title="Tap or drag up to expand Now Playing view"
          >
            <div className="relative w-10 h-10 rounded-[10px] overflow-hidden flex-shrink-0 bg-neutral-900 border border-white/[0.12] shadow-md group-hover:scale-105 transition-transform duration-300">
              <SmartArtwork
                src={currentTrack.cover}
                title={currentTrack.title}
                artist={currentTrack.artist}
                className="w-full h-full object-cover"
                alt={currentTrack.title}
              />
            </div>

            <div className="min-w-0 flex-1 overflow-hidden">
              <p
                className={`text-xs font-bold truncate leading-tight transition-colors ${
                  isLight
                    ? 'text-[#0f141e] group-hover:text-[#0c9e44]'
                    : 'text-[#FFFFFF] drop-shadow-sm group-hover:text-[#1ED760]'
                }`}
              >
                {currentTrack.title}
              </p>
              <p
                className={`text-[11px] font-medium truncate leading-tight mt-0.5 ${
                  isLight ? 'text-[#0f141e]/70' : 'text-white/75'
                }`}
              >
                {currentTrack.artist}
              </p>
            </div>
          </div>

          {/* Right Controls Row (Protected against accidental drag/expand) */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 flex-shrink-0"
          >
            <LiquidGlassButton
              variant="glass"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleQueueClick}
              className={`w-8 h-8 rounded-full ${isLight ? 'text-[#0f141e]' : 'text-white'}`}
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
                    isLiked
                      ? 'fill-[#1ED760] text-[#1ED760]'
                      : isLight
                      ? 'text-[#0f141e]/80'
                      : 'text-white/85'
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
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default MiniPlayerIsland;
