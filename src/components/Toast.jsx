import React, { useEffect, useRef } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LiquidSurface } from './LiquidGlassFilter';
import { DROPLET_SPRING } from '../utils/motionConfig';

/**
 * Single-Instance Liquid Glass Floating Toast
 * - Auto-dismisses strictly after 2500ms using a single timer
 * - Motion spring entrance & exit with zero GSAP conflict
 */
export function Toast({ toast, onDismiss }) {
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!toast?.message) return;
    const timer = setTimeout(() => {
      onDismissRef.current?.();
    }, 2500);
    return () => clearTimeout(timer);
  }, [toast?.id, toast?.message]);

  const handleManualDismiss = (e) => {
    e.stopPropagation();
    onDismissRef.current?.();
  };

  return (
    <div className="absolute inset-x-0 top-4 sm:top-5 z-[70] flex justify-center px-4 pointer-events-none">
      <AnimatePresence mode="wait">
        {toast?.message && (
          <motion.div
            key={toast.id || toast.message}
            initial={{ y: -24, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -16, opacity: 0, scale: 0.94 }}
            transition={DROPLET_SPRING}
            whileTap={{ scale: 0.95 }}
            onClick={handleManualDismiss}
            className="pointer-events-auto cursor-pointer select-none max-w-full sm:max-w-[360px]"
            title="Tap to dismiss"
          >
            <LiquidSurface
              rounded="rounded-full"
              className="octav-theme-scope border border-white/[0.2]"
              contentClassName="px-4 py-2.5 flex items-center gap-2.5"
            >
              <div className="w-5 h-5 rounded-full bg-[#1ed760]/20 flex items-center justify-center text-[#1ed760] flex-shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-white tracking-tight truncate max-w-[230px] sm:max-w-[260px]">
                {toast.message}
              </span>
              <button
                type="button"
                onClick={handleManualDismiss}
                className="p-0.5 text-white/50 hover:text-white transition-colors ml-0.5 flex-shrink-0 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </LiquidSurface>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Toast;
