import React, { useRef, useState, useCallback } from 'react';

/**
 * Optical Liquid Glass Filter Engine
 * Global SVG filter providing microscopic liquid refraction displacement.
 */
export function LiquidGlassFilter() {
  return (
    <svg
      className="absolute top-0 left-0 w-0 h-0 pointer-events-none opacity-0 select-none overflow-hidden"
      aria-hidden="true"
      style={{ position: 'absolute', width: 0, height: 0 }}
    >
      <defs>
        <filter
          id="liquid-refraction"
          x="-10%"
          y="-10%"
          width="120%"
          height="120%"
          filterUnits="objectBoundingBox"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.018"
            numOctaves="2"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="5"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * Reusable LiquidSurface Component
 * Applies Apple iOS 26 / visionOS optical liquid glass properties:
 * - Edge-bending refraction + blur(36px) saturate(210%)
 * - Multi-stop specular rim lights
 * - Micro-interactive cursor / touch tracking sheen
 * - Precision border beveling
 */
export function LiquidSurface({
  children,
  className = '',
  contentClassName = '',
  style = {},
  interactiveSheen = true,
  rounded = 'rounded-2xl',
  border = true,
  onClick,
  as: Component = 'div',
  ...props
}) {
  const surfaceRef = useRef(null);
  const [isInteracting, setIsInteracting] = useState(false);

  const handlePointerMove = useCallback(
    (e) => {
      if (!interactiveSheen || !surfaceRef.current) return;
      const rect = surfaceRef.current.getBoundingClientRect();
      const clientX = e.clientX ?? (e.touches && e.touches[0]?.clientX);
      const clientY = e.clientY ?? (e.touches && e.touches[0]?.clientY);
      if (clientX != null && clientY != null) {
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        surfaceRef.current.style.setProperty('--mouse-x', `${x}px`);
        surfaceRef.current.style.setProperty('--mouse-y', `${y}px`);
      }
    },
    [interactiveSheen]
  );

  const handlePointerEnter = () => setIsInteracting(true);
  const handlePointerLeave = () => setIsInteracting(false);

  return (
    <Component
      ref={surfaceRef}
      onMouseMove={handlePointerMove}
      onTouchMove={handlePointerMove}
      onMouseEnter={handlePointerEnter}
      onMouseLeave={handlePointerLeave}
      onTouchStart={handlePointerEnter}
      onTouchEnd={handlePointerLeave}
      onClick={onClick}
      className={`relative overflow-hidden transition-all duration-300 ${rounded} ${
        border ? 'lg-rim' : ''
      } ${className}`}
      style={{
        background:
          'linear-gradient(145deg, rgba(28, 30, 38, 0.62) 0%, rgba(12, 13, 18, 0.52) 55%, rgba(20, 22, 30, 0.58) 100%)',
        backdropFilter:
          'blur(30px) saturate(200%) brightness(1.07) contrast(1.03)',
        WebkitBackdropFilter:
          'blur(30px) saturate(200%) brightness(1.07) contrast(1.03)',
        boxShadow:
          'inset 0 1px 1px 0 rgba(255, 255, 255, 0.48), inset 0 -1px 1px 0 rgba(0, 0, 0, 0.45), inset 0 0 24px rgba(255, 255, 255, 0.03), 0 20px 48px rgba(0, 0, 0, 0.72)',
        ...style,
      }}
      {...props}
    >
      {/* Top optical refraction dome reflection */}
      <div
        className="absolute inset-x-3 top-0 h-[1px] pointer-events-none z-10 opacity-70"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.65) 35%, rgba(56,189,248,0.35) 65%, transparent 100%)',
        }}
      />

      {/* Specular Interactive Cursor/Touch Sheen Layer */}
      {interactiveSheen && (
        <div
          className="absolute inset-0 pointer-events-none rounded-[inherit] transition-opacity duration-300 z-0"
          style={{
            opacity: isInteracting ? 1 : 0,
            background:
              'radial-gradient(280px circle at var(--mouse-x, -200px) var(--mouse-y, -200px), rgba(255, 255, 255, 0.14), rgba(56, 189, 248, 0.04) 40%, transparent 68%)',
          }}
        />
      )}

      {/* Surface content above reflection layer */}
      <div className={`relative z-10 w-full h-full ${contentClassName}`}>
        {children}
      </div>
    </Component>
  );
}

// Export both names for compatibility
export const LiquidPanel = LiquidSurface;

export default LiquidSurface;
