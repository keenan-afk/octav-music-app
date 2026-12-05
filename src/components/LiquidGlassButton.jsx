import React, { useState, useRef } from 'react';
import { motion } from 'motion/react';
import { DROPLET_SPRING } from '../utils/motionConfig';

/**
 * Reusable Tactile Liquid Glass Button
 * Uses motion.button spring physics and a localized specular flash at the pointer press coordinate.
 */
export function LiquidGlassButton({
  children,
  variant = 'glass',
  className = '',
  style = {},
  disabled = false,
  onClick,
  onPointerDown: userOnPointerDown,
  type = 'button',
  title,
  ariaLabel,
  ...props
}) {
  const btnRef = useRef(null);
  const [flash, setFlash] = useState({ active: false, x: '50%', y: '50%' });

  const updatePointerCoords = (e) => {
    const el = btnRef.current;
    if (!el) return { x: '50%', y: '50%' };
    const rect = el.getBoundingClientRect();
    const px = rect.width > 0 ? `${Math.round(((e.clientX - rect.left) / rect.width) * 100)}%` : '50%';
    const py = rect.height > 0 ? `${Math.round(((e.clientY - rect.top) / rect.height) * 100)}%` : '50%';
    return { x: px, y: py };
  };

  const handlePointerDown = (e) => {
    userOnPointerDown?.(e);
    if (disabled) return;
    const { x, y } = updatePointerCoords(e);
    setFlash({ active: true, x, y });
  };

  const clearFlash = () => {
    setFlash((prev) => (prev.active ? { ...prev, active: false } : prev));
  };

  const variantClasses =
    variant === 'emerald'
      ? 'lg-glass-pill-emerald text-black font-extrabold'
      : variant === 'pill'
        ? 'liquid-glass-pill text-white'
        : variant === 'solid'
          ? 'bg-white text-black specular-rim-button font-extrabold'
          : variant === 'ghost'
            ? 'bg-transparent text-white/75 hover:text-white'
            : 'lg-glass-btn text-white';

  return (
    <motion.button
      {...props}
      ref={btnRef}
      type={type}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      onClick={onClick}
      onPointerDown={handlePointerDown}
      onPointerUp={clearFlash}
      onPointerLeave={clearFlash}
      onPointerCancel={clearFlash}
      whileHover={disabled ? undefined : { scale: 1.04 }}
      whileTap={disabled ? undefined : { scale: 0.91 }}
      transition={DROPLET_SPRING}
      className={`relative flex-shrink-0 inline-flex items-center justify-center overflow-hidden cursor-pointer select-none disabled:opacity-45 disabled:pointer-events-none ${variantClasses} ${className}`}
      style={style}
    >
      {/* Internal pointer specular flash on press */}
      <motion.span
        aria-hidden="true"
        animate={{ opacity: flash.active ? 1 : 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className="absolute inset-0 rounded-[inherit] pointer-events-none z-0"
        style={{
          background: `radial-gradient(90px circle at ${flash.x} ${flash.y}, rgba(255, 255, 255, 0.38), transparent 72%)`,
        }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {children}
      </span>
    </motion.button>
  );
}

export default LiquidGlassButton;
