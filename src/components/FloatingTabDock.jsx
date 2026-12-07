import React, { useRef, useState, useLayoutEffect, useEffect, useCallback } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { Home, Search, Library, TrendingUp } from 'lucide-react';
import { LIQUID_SPRING, DROPLET_SPRING } from '../utils/motionConfig';

const DOCK_TABS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'charts', label: 'Top Charts', icon: TrendingUp },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Your Library', icon: Library },
];

const HOLD_DELAY_MS = 110;
const DRAG_THRESHOLD_PX = 5;

/**
 * Bottom Floating Apple iOS 26 Liquid Glass Navigation Dock
 * - Tap any tab to glide the glass lens bubble elastically (LIQUID_SPRING).
 * - Hold or scrub horizontally to slide the clear refractive lens left/right across tabs,
 *   morphing cleanly with clear glass specular highlights (DROPLET_SPRING).
 */
export function FloatingTabDock({ activeTab, onSelectTab, interactive = true, isLight = false }) {
  const trackRef = useRef(null);
  const holdTimerRef = useRef(null);
  const pointerStateRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    scrubbing: false,
    suppressNextClick: false,
  });

  const activeIndex = Math.max(
    0,
    DOCK_TABS.findIndex((t) => t.id === activeTab)
  );

  const [trackWidth, setTrackWidth] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverIndex, setHoverIndex] = useState(null);
  const hasInitializedRef = useRef(false);

  const slotWidth = trackWidth > 0 ? trackWidth / DOCK_TABS.length : 0;

  // Continuous spring-driven horizontal lens position for seamless tap + scrub handoff
  const targetX = useMotionValue(0);
  const springX = useSpring(targetX, LIQUID_SPRING);

  const measureTrack = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const width = el.getBoundingClientRect().width;
    if (width > 0) setTrackWidth(width);
  }, []);

  useLayoutEffect(() => {
    measureTrack();
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measureTrack());
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureTrack]);

  // Keep lens locked to active tab slot whenever not scrubbing or on resize
  useEffect(() => {
    if (!isScrubbing && slotWidth > 0) {
      const nextX = activeIndex * slotWidth;
      if (!hasInitializedRef.current) {
        hasInitializedRef.current = true;
        targetX.jump(nextX);
        springX.jump(nextX);
      } else {
        targetX.set(nextX);
      }
    }
  }, [activeIndex, slotWidth, isScrubbing, targetX, springX]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    };
  }, []);

  const updateScrubFromClientX = useCallback(
    (clientX) => {
      const el = trackRef.current;
      if (!el) return activeIndex;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return activeIndex;

      const sWidth = rect.width / DOCK_TABS.length;
      const localX = clientX - rect.left;
      // Allow subtle 5px elastic overhang at left/right edges during scrub
      const clampedX = Math.min(rect.width - sWidth + 5, Math.max(-5, localX - sWidth / 2));
      targetX.set(clampedX);

      const nextIdx = Math.min(
        DOCK_TABS.length - 1,
        Math.max(0, Math.floor(localX / sWidth))
      );
      setHoverIndex(nextIdx);
      return nextIdx;
    },
    [activeIndex, targetX]
  );

  const startHoldScrub = useCallback(
    (clientX, pointerId) => {
      pointerStateRef.current.scrubbing = true;
      pointerStateRef.current.suppressNextClick = true;
      setIsScrubbing(true);
      if (trackRef.current && pointerId != null) {
        try {
          trackRef.current.setPointerCapture(pointerId);
        } catch {}
      }
      const nextIdx = updateScrubFromClientX(clientX);
      if (DOCK_TABS[nextIdx] && DOCK_TABS[nextIdx].id !== activeTab) {
        onSelectTab(DOCK_TABS[nextIdx].id);
      }
    },
    [activeTab, onSelectTab, updateScrubFromClientX]
  );

  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);

    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      scrubbing: false,
      suppressNextClick: false,
    };

    const startClientX = e.clientX;
    const pointerId = e.pointerId;
    holdTimerRef.current = setTimeout(() => {
      if (pointerStateRef.current.active && !pointerStateRef.current.scrubbing) {
        startHoldScrub(startClientX, pointerId);
      }
    }, HOLD_DELAY_MS);
  };

  const handlePointerMove = (e) => {
    const st = pointerStateRef.current;
    if (!st.active) return;

    const dx = Math.abs(e.clientX - st.startX);
    if (!st.scrubbing && dx >= DRAG_THRESHOLD_PX) {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      startHoldScrub(e.clientX, st.pointerId);
      return;
    }

    if (st.scrubbing) {
      const nextIdx = updateScrubFromClientX(e.clientX);
      if (DOCK_TABS[nextIdx] && DOCK_TABS[nextIdx].id !== activeTab) {
        onSelectTab(DOCK_TABS[nextIdx].id);
      }
    }
  };

  const finishPointer = (e) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const st = pointerStateRef.current;
    if (!st.active) return;

    try {
      if (e?.pointerId != null) e.currentTarget?.releasePointerCapture?.(e.pointerId);
    } catch {}

    if (st.scrubbing) {
      const finalIdx = updateScrubFromClientX(e.clientX);
      setIsScrubbing(false);
      setHoverIndex(null);
      if (slotWidth > 0) {
        targetX.set(finalIdx * slotWidth);
      }
      if (DOCK_TABS[finalIdx] && DOCK_TABS[finalIdx].id !== activeTab) {
        onSelectTab(DOCK_TABS[finalIdx].id);
      }
      setTimeout(() => {
        pointerStateRef.current.suppressNextClick = false;
      }, 60);
    }

    pointerStateRef.current.active = false;
    pointerStateRef.current.scrubbing = false;
  };

  const handleTabClick = (tabId) => {
    if (pointerStateRef.current.suppressNextClick) {
      pointerStateRef.current.suppressNextClick = false;
      return;
    }
    onSelectTab(tabId);
  };

  const focusedIndex = isScrubbing && hoverIndex !== null ? hoverIndex : activeIndex;

  return (
    <div
      className={`absolute inset-x-3 z-40 select-none transition-opacity duration-200 ${
        interactive ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      style={{
        bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <nav
        aria-label="Primary Navigation"
        className={`backdrop-blur-2xl rounded-full p-1.5 h-16 ${
          isLight ? 'bg-white/85' : 'bg-[#0E0E13]/88'
        }`}
        style={{
          WebkitBackdropFilter: 'blur(40px)',
          boxShadow: isLight
            ? 'inset 0 1.5px 1px rgba(255,255,255,1), inset 0 -1px 0.8px rgba(15,20,30,0.08), 0 14px 36px rgba(15,20,35,0.14)'
            : 'inset 0 1px 0.5px rgba(255,255,255,0.28), 0 14px 40px rgba(0,0,0,0.55)',
          border: isLight ? '1px solid rgba(15,20,30,0.08)' : undefined,
        }}
      >
        <div
          ref={trackRef}
          role="tablist"
          aria-label="Octav tabs"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          className="relative w-full h-full grid grid-cols-4 items-center touch-none cursor-pointer"
        >
          {/* Draggable & Tap-Glide Liquid Glass Lens Bubble */}
          <motion.div
            aria-hidden="true"
            data-testid="bottom-nav-lens"
            style={{
              width: `${100 / DOCK_TABS.length}%`,
              x: slotWidth > 0 ? springX : `${activeIndex * 100}%`,
              backdropFilter: isScrubbing
                ? 'blur(26px) saturate(220%) brightness(1.16)'
                : 'blur(24px) saturate(205%) brightness(1.08)',
              WebkitBackdropFilter: isScrubbing
                ? 'blur(26px) saturate(220%) brightness(1.16)'
                : 'blur(24px) saturate(205%) brightness(1.08)',
              boxShadow: isLight
                ? 'inset 0 1.5px 1px rgba(255,255,255,1), inset 0 -1px 1px rgba(15,20,30,0.06), 0 4px 12px rgba(15,20,35,0.08)'
                : isScrubbing
                ? 'inset 0 1.5px 1px rgba(255,255,255,0.85), inset 0 -1.5px 1.5px rgba(255,255,255,0.34), inset 1.5px 0 1px rgba(255,255,255,0.28), 0 10px 28px rgba(0,0,0,0.48)'
                : 'inset 0 1.5px 1px rgba(255,255,255,0.65), inset 0 -1px 1.2px rgba(255,255,255,0.18), inset 1px 0 0.5px rgba(255,255,255,0.18), 0 6px 20px rgba(0,0,0,0.36)',
            }}
            animate={{
              scaleX: isScrubbing ? 1.08 : 1,
              scaleY: isScrubbing ? 1.15 : 1,
            }}
            transition={DROPLET_SPRING}
            className={`absolute top-0 bottom-0 left-0 rounded-full pointer-events-none z-10 overflow-hidden ${
              isLight
                ? isScrubbing
                  ? 'bg-[#0f141e]/[0.12]'
                  : 'bg-[#0f141e]/[0.08]'
                : isScrubbing
                ? 'bg-white/[0.20]'
                : 'bg-white/[0.15]'
            }`}
          >
            {/* Internal Liquid Glass Top Specular Crescent */}
            <motion.div
              animate={{ opacity: isScrubbing ? 0.95 : 0.45 }}
              transition={DROPLET_SPRING}
              className="absolute inset-0 rounded-full pointer-events-none"
              style={{
                background:
                  'linear-gradient(145deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.04) 36%, transparent 65%, rgba(255, 255, 255, 0.12) 100%)',
              }}
            />
          </motion.div>

          {DOCK_TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = focusedIndex === idx;

            return (
              <motion.button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeIndex === idx}
                onClick={() => handleTabClick(tab.id)}
                whileTap={{ scale: 0.9 }}
                animate={{ scale: isScrubbing && isActive ? 1.07 : 1 }}
                transition={DROPLET_SPRING}
                className="relative z-20 w-full h-full flex flex-col items-center justify-center gap-0.5 rounded-full cursor-pointer select-none outline-none"
              >
                <Icon
                  className={`w-5 h-5 transition-colors duration-150 ${
                    isLight
                      ? isActive
                        ? 'text-[#0f141e]'
                        : 'text-[#0f141e]/55 hover:text-[#0f141e]/85'
                      : isActive
                      ? 'text-white'
                      : 'text-white/55 hover:text-white/85'
                  }`}
                  strokeWidth={isActive ? 2.4 : 1.8}
                />
                <span
                  className={`text-[10px] font-bold tracking-tight transition-colors duration-150 ${
                    isLight
                      ? isActive
                        ? 'text-[#0f141e]'
                        : 'text-[#0f141e]/60'
                      : isActive
                      ? 'text-white'
                      : 'text-white/55'
                  }`}
                >
                  {tab.label}
                </span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default FloatingTabDock;
