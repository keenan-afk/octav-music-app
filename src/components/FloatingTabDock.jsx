import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Home, Search, Library, TrendingUp } from 'lucide-react';
import { LiquidSurface } from './LiquidGlassFilter';
import gsap from 'gsap';

const DOCK_TABS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'charts', label: 'Top Charts', icon: TrendingUp },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Your Library', icon: Library },
];

/**
 * Bottom Floating Liquid Tab Dock
 * 4-Tab Liquid Glass Dock with drag-across lens slider + elastic spring snap.
 */
export function FloatingTabDock({ activeTab, onSelectTab }) {
  const trackRef = useRef(null);
  const indicatorRef = useRef(null);
  const dragStartRef = useRef({ active: false, pointerX: 0, moved: false });
  const [isDraggingLens, setIsDraggingLens] = useState(false);

  const activeIndex = Math.max(0, DOCK_TABS.findIndex((t) => t.id === activeTab));

  useEffect(() => {
    if (indicatorRef.current && !isDraggingLens) {
      gsap.killTweensOf(indicatorRef.current);
      gsap.to(indicatorRef.current, {
        xPercent: activeIndex * 100,
        scaleX: 1,
        scaleY: 1,
        duration: 0.42,
        ease: 'back.out(1.25)',
      });
    }
  }, [activeIndex, isDraggingLens]);

  const computeDragXPercent = useCallback((clientX) => {
    const track = trackRef.current;
    const pill = indicatorRef.current;
    if (!track || !pill) return 0;
    const trackRect = track.getBoundingClientRect();
    const pillWidth = pill.offsetWidth || trackRect.width / DOCK_TABS.length;
    const maxOffsetPx = Math.max(1, trackRect.width - pillWidth - 12);
    const desiredLeftPx = Math.min(maxOffsetPx, Math.max(0, clientX - trackRect.left - 6 - pillWidth / 2));
    return (desiredLeftPx / Math.max(1, pillWidth)) * 100;
  }, []);

  const handlePointerDown = (e) => {
    dragStartRef.current = { active: true, pointerX: e.clientX, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e) => {
    if (!dragStartRef.current.active) return;
    const dx = Math.abs(e.clientX - dragStartRef.current.pointerX);
    if (dx > 8 && !dragStartRef.current.moved) {
      dragStartRef.current.moved = true;
      setIsDraggingLens(true);
    }
    if (dragStartRef.current.moved && indicatorRef.current) {
      const xPct = computeDragXPercent(e.clientX);
      gsap.set(indicatorRef.current, {
        xPercent: xPct,
        scaleX: 1.07,
        scaleY: 1.12,
      });
    }
  };

  const finishDragOrTap = (e) => {
    if (!dragStartRef.current.active) return;
    const wasDragged = dragStartRef.current.moved;
    dragStartRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (wasDragged && trackRef.current) {
      const rect = trackRef.current.getBoundingClientRect();
      const rel = Math.min(0.999, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const targetIdx = Math.min(DOCK_TABS.length - 1, Math.floor(rel * DOCK_TABS.length));
      setIsDraggingLens(false);
      onSelectTab(DOCK_TABS[targetIdx].id);
    } else {
      setIsDraggingLens(false);
    }
  };

  return (
    <div
      className="absolute inset-x-3 z-40 select-none pointer-events-auto"
      style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <LiquidSurface
        rounded="rounded-full"
        className="h-16"
        contentClassName="relative w-full h-full"
        style={{
          background:
            'linear-gradient(145deg, rgba(28, 30, 38, 0.72) 0%, rgba(12, 13, 18, 0.62) 100%)',
          backdropFilter: 'blur(32px) saturate(210%) brightness(1.08)',
          boxShadow:
            'inset 0 1.5px 1px 0 rgba(255, 255, 255, 0.52), inset 0 -1px 1px 0 rgba(255, 255, 255, 0.08), 0 22px 48px rgba(0, 0, 0, 0.88)',
        }}
      >
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDragOrTap}
          onPointerCancel={finishDragOrTap}
          className="relative w-full h-full touch-none"
        >
          {/* Sliding Refractive Liquid Lens Pill Indicator */}
          <div className="absolute inset-y-1.5 left-1.5 w-[calc(25%-3px)] pointer-events-none z-0">
            <div
              ref={indicatorRef}
              className={`w-full h-full rounded-full lg-glass-lens transition-shadow duration-200 ${
                isDraggingLens ? 'lg-glass-lens-active' : ''
              }`}
            />
          </div>

          {/* 4-Column Grid for Perfectly Centered Tabs */}
          <div className="grid grid-cols-4 items-center justify-items-center w-full h-full relative z-10 px-1">
            {DOCK_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    if (!dragStartRef.current.moved) onSelectTab(tab.id);
                  }}
                  className="w-full h-full flex flex-col items-center justify-center gap-1 active:scale-90 transition-transform duration-150 cursor-pointer"
                >
                  <Icon
                    className={`w-5 h-5 transition-colors duration-200 ${
                      isActive ? 'text-white' : 'text-white/55 hover:text-white/85'
                    }`}
                    strokeWidth={isActive ? 2.4 : 1.8}
                  />
                  <span
                    className={`text-[10px] font-bold tracking-tight transition-colors duration-200 ${
                      isActive ? 'text-white' : 'text-white/55'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </LiquidSurface>
    </div>
  );
}

export default FloatingTabDock;
