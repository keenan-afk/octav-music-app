import React from 'react';
import { motion } from 'motion/react';
import { Home, Search, Library, TrendingUp } from 'lucide-react';
import { LIQUID_SPRING, DROPLET_SPRING } from '../utils/motionConfig';

const DOCK_TABS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'charts', label: 'Top Charts', icon: TrendingUp },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Your Library', icon: Library },
];

/**
 * Bottom Floating Apple iOS 26 Liquid Glass Navigation Dock
 * Uses shared layoutId elastic glass pill transition (LIQUID_SPRING) with zero GSAP conflicts.
 */
export function FloatingTabDock({ activeTab, onSelectTab }) {
  return (
    <div
      className="absolute inset-x-3 z-40 select-none pointer-events-auto"
      style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <nav
        aria-label="Primary Navigation"
        className="liquid-glass-dock rounded-full p-1.5 h-16 grid grid-cols-4 items-center gap-1"
      >
        {DOCK_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <motion.button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              whileTap={{ scale: 0.88 }}
              transition={DROPLET_SPRING}
              className="isolate relative w-full h-full flex flex-col items-center justify-center gap-1 rounded-full cursor-pointer select-none outline-none"
            >
              {isActive && (
                <motion.div
                  layoutId="octav-active-nav-glass"
                  transition={LIQUID_SPRING}
                  className="liquid-glass-pill absolute inset-0 rounded-full -z-10"
                />
              )}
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
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
}

export default FloatingTabDock;
