import React, { useRef, useState, useCallback } from 'react';

function clampSnap(raw, min, max, step) {
  const clamped = Math.min(max, Math.max(min, raw));
  if (!step || step <= 0) return clamped;
  const snapped = Math.round((clamped - min) / step) * step + min;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(4));
}

/**
 * Horizontal Liquid Glass Slider (Kyant0 / Auvalys Backdrop capsule aesthetic).
 * Supports standard (0..max) and bipolar (-12..+12) center-origin fills.
 */
export function LiquidSlider({
  value = 0,
  min = 0,
  max = 100,
  step = 1,
  bipolar = false,
  onChange,
  ariaLabel = 'Slider',
  className = '',
}) {
  const trackRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const range = Math.max(0.0001, max - min);
  const ratio = Math.min(1, Math.max(0, (Number(value) - min) / range));
  const zeroRatio = bipolar ? Math.min(1, Math.max(0, (0 - min) / range)) : 0;

  const updateFromClientX = useCallback(
    (clientX) => {
      const el = trackRef.current;
      if (!el || !onChange) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const nextVal = clampSnap(min + pct * range, min, max, step);
      onChange(nextVal);
    },
    [min, max, range, step, onChange]
  );

  const handlePointerDown = (e) => {
    e.preventDefault();
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleKeyDown = (e) => {
    if (!onChange) return;
    const s = step || 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(clampSnap(Number(value) + s, min, max, step));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(clampSnap(Number(value) - s, min, max, step));
    }
  };

  const fillStart = bipolar ? Math.min(zeroRatio, ratio) * 100 : 0;
  const fillWidth = bipolar ? Math.abs(ratio - zeroRatio) * 100 : ratio * 100;
  const isNegativeBipolar = bipolar && Number(value) < 0;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`group relative h-6 flex items-center cursor-pointer touch-none outline-none select-none ${className}`}
    >
      {/* Recessed glass groove */}
      <div
        className="relative w-full h-2 rounded-full overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, rgba(0,0,0,0.52) 0%, rgba(255,255,255,0.08) 100%)',
          boxShadow:
            'inset 0 1px 2px rgba(0, 0, 0, 0.7), inset 0 -0.5px 0 rgba(255, 255, 255, 0.16)',
        }}
      >
        {bipolar && (
          <div
            className="absolute top-0 bottom-0 w-[1.5px] bg-white/30 z-10 pointer-events-none"
            style={{ left: `${zeroRatio * 100}%` }}
          />
        )}
        <div
          className="absolute top-0 bottom-0 rounded-full transition-[background] duration-150"
          style={{
            left: `${fillStart}%`,
            width: `${fillWidth}%`,
            background: isNegativeBipolar
              ? 'linear-gradient(90deg, #38bdf8 0%, #22d3ee 100%)'
              : 'linear-gradient(90deg, #16a34a 0%, #1ed760 65%, #4ade80 100%)',
            boxShadow: isNegativeBipolar
              ? 'inset 0 1px 0.5px rgba(255,255,255,0.45), 0 0 10px rgba(34,211,238,0.45)'
              : 'inset 0 1px 0.5px rgba(255,255,255,0.55), 0 0 10px rgba(30,215,96,0.5)',
          }}
        />
      </div>

      {/* Refractive Liquid Glass Capsule Thumb */}
      <div
        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none transition-[transform,width,height,background,box-shadow] duration-200 ease-out rounded-full"
        style={{
          left: `${ratio * 100}%`,
          width: isDragging ? '28px' : '22px',
          height: isDragging ? '18px' : '13px',
          background: isDragging
            ? 'linear-gradient(155deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.22) 100%)'
            : 'linear-gradient(155deg, rgba(255,255,255,0.96) 0%, rgba(226,232,240,0.88) 100%)',
          backdropFilter: isDragging ? 'blur(10px) saturate(210%) brightness(1.25)' : 'none',
          WebkitBackdropFilter: isDragging ? 'blur(10px) saturate(210%) brightness(1.25)' : 'none',
          border: isDragging
            ? '1px solid rgba(255, 255, 255, 0.82)'
            : '1px solid rgba(255, 255, 255, 0.9)',
          boxShadow: isDragging
            ? 'inset 0 1.5px 1px rgba(255,255,255,0.85), inset 0 -1px 1px rgba(56,189,248,0.3), 0 0 16px rgba(30,215,96,0.45), 0 6px 14px rgba(0,0,0,0.6)'
            : 'inset 0 1px 0.8px rgba(255,255,255,1), 0 2px 8px rgba(0,0,0,0.55)',
        }}
      />
    </div>
  );
}

/**
 * Vertical Liquid Glass EQ Slider (Auvalys / Kyant0 Backdrop aesthetic).
 */
export function LiquidVerticalSlider({
  value = 0,
  min = -12,
  max = 12,
  step = 1,
  onChange,
  ariaLabel = 'EQ Band',
  className = '',
}) {
  const trackRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const range = Math.max(0.0001, max - min);
  const ratio = Math.min(1, Math.max(0, (Number(value) - min) / range));
  const zeroRatio = Math.min(1, Math.max(0, (0 - min) / range));

  const updateFromClientY = useCallback(
    (clientY) => {
      const el = trackRef.current;
      if (!el || !onChange) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return;
      const pct = Math.min(1, Math.max(0, (rect.bottom - clientY) / rect.height));
      const nextVal = clampSnap(min + pct * range, min, max, step);
      onChange(nextVal);
    },
    [min, max, range, step, onChange]
  );

  const handlePointerDown = (e) => {
    e.preventDefault();
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleKeyDown = (e) => {
    if (!onChange) return;
    const s = step || 1;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(clampSnap(Number(value) + s, min, max, step));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(clampSnap(Number(value) - s, min, max, step));
    }
  };

  const fillBottom = Math.min(zeroRatio, ratio) * 100;
  const fillHeight = Math.abs(ratio - zeroRatio) * 100;
  const isNegative = Number(value) < 0;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`relative w-8 h-[108px] flex items-center justify-center cursor-pointer touch-none outline-none select-none ${className}`}
    >
      {/* Center Zero Reference Tick */}
      <div
        className="absolute inset-x-1 h-[1.5px] bg-white/25 pointer-events-none z-0 rounded-full"
        style={{ bottom: `${zeroRatio * 100}%` }}
      />

      {/* Recessed Glass Vertical Groove */}
      <div
        className="relative w-2.5 h-full rounded-full overflow-hidden"
        style={{
          background: 'linear-gradient(90deg, rgba(0,0,0,0.6) 0%, rgba(255,255,255,0.08) 100%)',
          boxShadow:
            'inset 1px 0 2px rgba(0, 0, 0, 0.7), inset -0.5px 0 0 rgba(255, 255, 255, 0.16)',
        }}
      >
        <div
          className="absolute inset-x-0 rounded-full"
          style={{
            bottom: `${fillBottom}%`,
            height: `${fillHeight}%`,
            background: isNegative
              ? 'linear-gradient(0deg, #0ea5e9 0%, #22d3ee 100%)'
              : 'linear-gradient(0deg, #16a34a 0%, #1ed760 70%, #86efac 100%)',
            boxShadow: isNegative
              ? '0 0 12px rgba(34,211,238,0.5)'
              : '0 0 12px rgba(30,215,96,0.55)',
          }}
        />
      </div>

      {/* Horizontal Refractive Liquid Glass Knob */}
      <div
        className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 pointer-events-none transition-[transform,width,height,background,box-shadow] duration-200 ease-out rounded-full"
        style={{
          bottom: `${ratio * 100}%`,
          width: isDragging ? '28px' : '24px',
          height: isDragging ? '18px' : '14px',
          background: isDragging
            ? 'linear-gradient(155deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.12) 55%, rgba(255,255,255,0.22) 100%)'
            : 'linear-gradient(155deg, rgba(255,255,255,0.95) 0%, rgba(226,232,240,0.86) 100%)',
          backdropFilter: isDragging ? 'blur(10px) saturate(210%) brightness(1.25)' : 'none',
          WebkitBackdropFilter: isDragging ? 'blur(10px) saturate(210%) brightness(1.25)' : 'none',
          border: isDragging
            ? '1px solid rgba(255,255,255,0.85)'
            : '1px solid rgba(255,255,255,0.9)',
          boxShadow: isDragging
            ? 'inset 0 1.5px 1px rgba(255,255,255,0.85), inset 0 -1px 1px rgba(56,189,248,0.3), 0 0 16px rgba(30,215,96,0.48), 0 4px 12px rgba(0,0,0,0.6)'
            : 'inset 0 1px 0.8px rgba(255,255,255,1), 0 3px 10px rgba(0,0,0,0.6)',
        }}
      />
    </div>
  );
}

/**
 * Liquid Glass Capsule Switch (Kyant0 / Auvalys Backdrop Toggle).
 */
export function LiquidToggle({ checked = false, onChange, ariaLabel = 'Toggle' }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="relative w-12 h-7 rounded-full transition-all duration-300 cursor-pointer p-0.5 flex items-center active:scale-95"
      style={{
        background: checked
          ? 'linear-gradient(145deg, #2ee872 0%, #1ed760 55%, #139b43 100%)'
          : 'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.06) 100%)',
        boxShadow: checked
          ? 'inset 0 1px 1px rgba(255,255,255,0.55), inset 0 -1px 1px rgba(0,0,0,0.22), 0 0 16px rgba(30,215,96,0.45)'
          : 'inset 0 1.5px 3px rgba(0,0,0,0.55), inset 0 -1px 0.5px rgba(255,255,255,0.18)',
        border: checked ? '1px solid rgba(255,255,255,0.45)' : '1px solid rgba(255,255,255,0.12)',
      }}
    >
      <div
        className={`h-[22px] w-[26px] rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          checked ? 'translate-x-[17px]' : 'translate-x-0'
        }`}
        style={{
          background:
            'linear-gradient(160deg, rgba(255,255,255,0.98) 0%, rgba(235,242,248,0.88) 100%)',
          boxShadow:
            'inset 0 1.5px 1px rgba(255,255,255,1), inset 0 -1px 1px rgba(0,0,0,0.15), 0 3px 10px rgba(0,0,0,0.45)',
        }}
      />
    </button>
  );
}
