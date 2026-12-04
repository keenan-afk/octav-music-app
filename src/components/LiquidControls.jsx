import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { DROPLET_SPRING } from '../utils/motionConfig';

/**
 * Apple iOS 26 Liquid Glass Capsule Switch powered by motion spring physics.
 * Supports tap and horizontal drag across ON/OFF states with refractive clear-lens press morph.
 */
export function LiquidToggle({ checked = false, onChange, ariaLabel = 'Toggle' }) {
  const switchRef = useRef(null);
  const dragStateRef = useRef({ active: false, startX: 0, moved: false });
  const [isPressed, setIsPressed] = useState(false);
  const [dragChecked, setDragChecked] = useState(null);

  const effectiveChecked = dragChecked !== null ? dragChecked : checked;

  const handlePointerDown = (e) => {
    dragStateRef.current = { active: true, startX: e.clientX, moved: false };
    setIsPressed(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current.active || !switchRef.current) return;
    if (Math.abs(e.clientX - dragStateRef.current.startX) > 6) {
      dragStateRef.current.moved = true;
    }
    if (dragStateRef.current.moved) {
      const rect = switchRef.current.getBoundingClientRect();
      setDragChecked(e.clientX - rect.left >= rect.width / 2);
    }
  };

  const handlePointerUp = (e) => {
    if (!dragStateRef.current.active) return;
    const wasMoved = dragStateRef.current.moved;
    const nextState = dragChecked;
    dragStateRef.current.active = false;
    setIsPressed(false);
    setDragChecked(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (wasMoved && nextState !== null) {
      if (nextState !== checked) onChange?.();
    } else {
      onChange?.();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange?.();
    }
  };

  return (
    <button
      ref={switchRef}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className="relative w-14 h-8 rounded-full transition-colors duration-200 cursor-pointer p-[3px] flex items-center touch-none select-none"
      style={{
        background: effectiveChecked
          ? 'linear-gradient(155deg, #2ee872 0%, #1ED760 55%, #16b14e 100%)'
          : 'rgba(255, 255, 255, 0.14)',
        boxShadow: effectiveChecked
          ? 'inset 0 1px 1px rgba(255,255,255,0.55), inset 0 -1px 1px rgba(0,0,0,0.22)'
          : 'inset 0 1.5px 2px rgba(0,0,0,0.45), inset 0 -1px 0.5px rgba(255,255,255,0.18)',
      }}
    >
      <motion.div
        animate={{
          x: effectiveChecked ? (isPressed ? 16 : 20) : 0,
          width: isPressed ? 34 : 30,
        }}
        transition={DROPLET_SPRING}
        className="h-[26px] rounded-full pointer-events-none"
        style={{
          background: isPressed ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.96)',
          backdropFilter: isPressed ? 'blur(12px) saturate(190%)' : 'none',
          WebkitBackdropFilter: isPressed ? 'blur(12px) saturate(190%)' : 'none',
          boxShadow: isPressed
            ? 'inset 0 1.5px 1px rgba(255,255,255,0.9), inset 0 -1.5px 2px rgba(255,255,255,0.35), 0 4px 14px rgba(0,0,0,0.4)'
            : 'inset 0 1.5px 1px rgba(255,255,255,1), 0 3px 8px rgba(0,0,0,0.35)',
        }}
      />
    </button>
  );
}
