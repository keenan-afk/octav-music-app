import React, { useRef, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import { DROPLET_SPRING } from '../utils/motionConfig';

function clampSnap(raw, min, max, step) {
  const clamped = Math.min(max, Math.max(min, raw));
  if (!step || step <= 0) return clamped;
  const snapped = Math.round((clamped - min) / step) * step + min;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(4));
}

/**
 * Custom pointer-driven Apple iOS 26 Liquid Glass Slider.
 * Supports horizontal (seek bar, volume, spatial bands) and vertical (EQ faders).
 * Morphs its thumb into a crystal-clear refractive glass droplet while dragging.
 */
export function LiquidGlassSlider({
  value = 0,
  min = 0,
  max = 100,
  step = 1,
  orientation = 'horizontal',
  bipolar = false,
  fillColor = 'emerald',
  markers = [],
  onChange,
  onChangeEnd,
  ariaLabel = 'Slider',
  className = '',
}) {
  const trackRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const isVertical = orientation === 'vertical';
  const range = Math.max(0.0001, max - min);
  const numVal = Number(value) || 0;
  const ratio = Math.min(1, Math.max(0, (numVal - min) / range));
  const zeroRatio = bipolar ? Math.min(1, Math.max(0, (0 - min) / range)) : 0;

  const computeValueFromEvent = useCallback(
    (clientX, clientY) => {
      const el = trackRef.current;
      if (!el) return numVal;
      const rect = el.getBoundingClientRect();
      if (isVertical) {
        if (rect.height <= 0) return numVal;
        const pct = Math.min(1, Math.max(0, (rect.bottom - clientY) / rect.height));
        return clampSnap(min + pct * range, min, max, step);
      }
      if (rect.width <= 0) return numVal;
      const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return clampSnap(min + pct * range, min, max, step);
    },
    [isVertical, min, max, range, step, numVal]
  );

  const handlePointerDown = (e) => {
    e.preventDefault();
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const next = computeValueFromEvent(e.clientX, e.clientY);
    onChange?.(next);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const next = computeValueFromEvent(e.clientX, e.clientY);
    onChange?.(next);
  };

  const finishDrag = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const finalVal = computeValueFromEvent(e.clientX, e.clientY);
    onChangeEnd?.(finalVal);
  };

  const handleKeyDown = (e) => {
    const s = step || 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = clampSnap(numVal + s, min, max, step);
      onChange?.(next);
      onChangeEnd?.(next);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = clampSnap(numVal - s, min, max, step);
      onChange?.(next);
      onChangeEnd?.(next);
    }
  };

  const fillStart = bipolar ? Math.min(zeroRatio, ratio) * 100 : 0;
  const fillExtent = bipolar ? Math.abs(ratio - zeroRatio) * 100 : ratio * 100;
  const isNegativeCut = bipolar && numVal < 0;

  const activeFillBg = isNegativeCut
    ? 'rgba(56, 189, 248, 0.92)'
    : fillColor === 'white'
      ? 'rgba(255, 255, 255, 0.92)'
      : '#1ED760';

  const thumbRestBg =
    'linear-gradient(160deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.16) 52%, rgba(255, 255, 255, 0.3) 100%)';
  const thumbDropletBg =
    'linear-gradient(160deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.06) 50%, rgba(255, 255, 255, 0.18) 100%)';

  const thumbRestShadow =
    'inset 0 1.5px 1px rgba(255, 255, 255, 0.92), inset 0 -1px 1px rgba(255, 255, 255, 0.28), 0 0 0 0.5px rgba(255, 255, 255, 0.38), 0 4px 12px rgba(0, 0, 0, 0.45)';
  const thumbDropletShadow =
    'inset 0 1.8px 1.2px rgba(255, 255, 255, 0.96), inset 0 -1.5px 1.8px rgba(255, 255, 255, 0.4), inset 1.5px 0 1px rgba(255, 255, 255, 0.24), 0 0 0 0.75px rgba(255, 255, 255, 0.42), 0 8px 24px rgba(0, 0, 0, 0.5)';

  if (isVertical) {
    return (
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={numVal}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleKeyDown}
        className={`relative w-10 h-[112px] flex items-center justify-center cursor-pointer touch-none outline-none select-none ${className}`}
      >
        {/* Zero Center Reference Tick */}
        {bipolar && (
          <div
            className="absolute inset-x-1.5 h-[1.5px] bg-white/25 pointer-events-none rounded-full"
            style={{ bottom: `${zeroRatio * 100}%` }}
          />
        )}

        {/* Translucent Glass Track */}
        <motion.div
          animate={{ width: isDragging ? 11 : 7 }}
          transition={DROPLET_SPRING}
          className="octav-slider-track relative h-full rounded-full bg-white/[0.14] overflow-hidden"
          style={{
            boxShadow:
              'inset 1px 0 1.5px rgba(0,0,0,0.45), inset -0.5px 0 0 rgba(255,255,255,0.22)',
          }}
        >
          <div
            className="absolute inset-x-0 rounded-full"
            style={{
              bottom: `${fillStart}%`,
              height: `${fillExtent}%`,
              background: activeFillBg,
            }}
          />
        </motion.div>

        {/* Morphing Clear Liquid Glass Capsule Thumb */}
        <motion.div
          animate={{
            width: isDragging ? 40 : 28,
            height: isDragging ? 24 : 16,
            scale: isDragging ? 1.04 : 1,
          }}
          transition={DROPLET_SPRING}
          className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full pointer-events-none z-20"
          style={{
            bottom: `calc(${ratio * 100}% + ${(0.5 - ratio) * 14}px)`,
            background: isDragging ? thumbDropletBg : thumbRestBg,
            backdropFilter: isDragging ? 'blur(14px) saturate(210%) brightness(1.1)' : 'blur(10px) saturate(190%) brightness(1.06)',
            WebkitBackdropFilter: isDragging ? 'blur(14px) saturate(210%) brightness(1.1)' : 'blur(10px) saturate(190%) brightness(1.06)',
            boxShadow: isDragging ? thumbDropletShadow : thumbRestShadow,
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={numVal}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onKeyDown={handleKeyDown}
      className={`group relative h-9 flex items-center cursor-pointer touch-none outline-none select-none ${className}`}
    >
      {/* Translucent Glass Track */}
      <motion.div
        animate={{ height: isDragging ? 10 : 6 }}
        transition={DROPLET_SPRING}
        className="octav-slider-track relative w-full rounded-full bg-white/[0.14] overflow-hidden"
        style={{
          boxShadow:
            'inset 0 1px 1.5px rgba(0, 0, 0, 0.45), inset 0 -0.5px 0 rgba(255, 255, 255, 0.22)',
        }}
      >
        {bipolar && (
          <div
            className="absolute top-0 bottom-0 w-[1.5px] bg-white/30 pointer-events-none z-10"
            style={{ left: `${zeroRatio * 100}%` }}
          />
        )}
        <div
          className="absolute top-0 bottom-0 rounded-full transition-[background-color] duration-150"
          style={{
            left: `${fillStart}%`,
            width: `${fillExtent}%`,
            background: isDragging && fillColor === 'white' ? '#1ED760' : activeFillBg,
          }}
        />
      </motion.div>

      {/* Optional Loop / Range Markers */}
      {markers.map((marker, idx) => (
        <div
          key={`${marker.label || idx}-${idx}`}
          className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-3.5 rounded-sm z-20 pointer-events-none flex items-center justify-center shadow-sm ${
            marker.colorClass || 'bg-white'
          }`}
          style={{ left: `calc(${marker.ratio * 100}% - 5px)` }}
          title={marker.title || marker.label}
        >
          <span className="text-[7px] font-black text-black leading-none">{marker.label}</span>
        </div>
      ))}

      {/* Morphing Clear Liquid Glass Capsule Thumb */}
      <motion.div
        animate={{
          width: isDragging ? 42 : 26,
          height: isDragging ? 25 : 16,
          scale: isDragging ? 1.04 : 1,
        }}
        transition={DROPLET_SPRING}
        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full pointer-events-none z-30"
        style={{
          left: `calc(${ratio * 100}% + ${(0.5 - ratio) * 24}px)`,
          background: isDragging ? thumbDropletBg : thumbRestBg,
          backdropFilter: isDragging ? 'blur(14px) saturate(210%) brightness(1.1)' : 'blur(10px) saturate(190%) brightness(1.06)',
          WebkitBackdropFilter: isDragging ? 'blur(14px) saturate(210%) brightness(1.1)' : 'blur(10px) saturate(190%) brightness(1.06)',
          boxShadow: isDragging ? thumbDropletShadow : thumbRestShadow,
        }}
      />
    </div>
  );
}

export default LiquidGlassSlider;
