import React from 'react';
import { motion } from 'motion/react';
import { ACTIVE_CARD_SPRING } from '../utils/motionConfig';

/**
 * Full-bleed blurred album artwork backlight rendered inside overflow-hidden glass cards/rows
 * so translucent Apple Liquid Glass catches warm chromatic refraction from the active song.
 */
export function LiquidAmbientBacklight({ cover, variant = 'track' }) {
  if (!cover) return null;
  const isHero = variant === 'hero';
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none z-0"
      style={{
        backgroundImage: `url(${cover})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        opacity: isHero ? 0.38 : 0.28,
        filter: isHero ? 'blur(42px) saturate(150%)' : 'blur(28px) saturate(180%)',
        transform: isHero ? 'scale(1.25)' : 'scale(1.3)',
      }}
    />
  );
}

/**
 * High-contrast dark glass artwork scrim + 3-bar emerald equalizer (#1ED760).
 */
export function ActiveEqualizerOverlay({ isPlaying = false, compact = false }) {
  const barWidth = compact ? 'w-[2px]' : 'w-[2.5px]';
  const heightClass = compact ? 'h-3' : 'h-3.5';

  return (
    <div
      className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center pointer-events-none z-10"
      aria-label={isPlaying ? 'Now playing' : 'Paused'}
    >
      <div className={`flex items-end gap-[2.5px] ${heightClass}`}>
        <span
          className={`${barWidth} h-full bg-[#1ED760] rounded-full eq-bar`}
          style={{
            animation: isPlaying ? 'eq-bar-dance 0.65s ease-in-out infinite' : 'none',
            transform: isPlaying ? undefined : 'scaleY(0.45)',
          }}
        />
        <span
          className={`${barWidth} h-full bg-[#1ED760] rounded-full eq-bar`}
          style={{
            animation: isPlaying ? 'eq-bar-dance 0.8s ease-in-out 0.15s infinite' : 'none',
            transform: isPlaying ? undefined : 'scaleY(0.85)',
          }}
        />
        <span
          className={`${barWidth} h-full bg-[#1ED760] rounded-full eq-bar`}
          style={{
            animation: isPlaying ? 'eq-bar-dance 0.55s ease-in-out 0.3s infinite' : 'none',
            transform: isPlaying ? undefined : 'scaleY(0.55)',
          }}
        />
      </div>
    </div>
  );
}

/**
 * Tiny glowing emerald live dot next to an active title for instant 0.1s recognition.
 */
export function ActiveLiveDot({ isPlaying = false }) {
  return (
    <span
      className={`inline-block w-1.5 h-1.5 rounded-full bg-[#1ED760] flex-shrink-0 ${
        isPlaying ? 'shadow-[0_0_8px_rgba(30,215,96,0.75)]' : 'opacity-70'
      }`}
    />
  );
}

/**
 * Reusable Liquid Glass Track Row / Card container.
 * Animates smoothly between inactive obsidian surface and luminous refractive Liquid Glass when active.
 */
export function LiquidTrackSurface({
  isActive = false,
  cover = '',
  className = '',
  activeClassName = 'liquid-glass-active-track',
  inactiveClassName = '',
  onClick,
  children,
}) {
  return (
    <motion.div
      layout={false}
      onClick={onClick}
      whileTap={{ scale: 0.98 }}
      animate={{ scale: isActive ? 1 : 1 }}
      transition={ACTIVE_CARD_SPRING}
      className={`relative overflow-hidden cursor-pointer ${
        isActive ? activeClassName : inactiveClassName
      } ${className}`}
    >
      {isActive && <LiquidAmbientBacklight cover={cover} variant="track" />}
      {children}
    </motion.div>
  );
}
