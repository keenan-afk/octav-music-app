import React, { useRef, useState, useCallback, useMemo } from 'react';

function isDesktopChromiumEngine() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAppleWebKitMobile = /iPhone|iPad|iPod/i.test(ua) || (/Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua));
  return !isAppleWebKitMobile && /Chrome|Chromium|Edg/i.test(ua);
}

/**
 * Optical Liquid Glass Filter Engine
 * Mounts subtle edge-refraction SVG filter (#liquid-refract) ONLY on desktop Chromium
 * and cleanly skips on WebKit/iOS to keep frame rates locked at 60fps.
 */
export function LiquidGlassFilter() {
  const mountFilter = useMemo(() => isDesktopChromiumEngine(), []);
  if (!mountFilter) return null;

  return (
    <svg
      className="absolute top-0 left-0 w-0 h-0 pointer-events-none opacity-0 select-none overflow-hidden"
      aria-hidden="true"
      style={{ position: 'absolute', width: 0, height: 0 }}
    >
      <defs>
        <filter
          id="liquid-refract"
          x="-8%"
          y="-8%"
          width="116%"
          height="116%"
          filterUnits="objectBoundingBox"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.015"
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
 * Applies Apple iOS 26 optical Liquid Glass properties (.liquid-glass-dock / .lg-rim).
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
      className={`relative overflow-hidden transition-colors duration-200 ${rounded} ${
        border ? 'liquid-glass-dock lg-rim' : 'liquid-glass-dock'
      } ${className}`}
      style={style}
      {...props}
    >
      {/* Specular Interactive Cursor/Touch Sheen Layer */}
      {interactiveSheen && (
        <div
          className="absolute inset-0 pointer-events-none rounded-[inherit] transition-opacity duration-300 z-0"
          style={{
            opacity: isInteracting ? 1 : 0,
            background:
              'radial-gradient(280px circle at var(--mouse-x, -200px) var(--mouse-y, -200px), rgba(255, 255, 255, 0.14), transparent 65%)',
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
