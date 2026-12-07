import React, { useState, useEffect, useRef } from 'react';
import { X, Music2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LiquidSurface } from './LiquidGlassFilter';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SHEET_SPRING } from '../utils/motionConfig';

export function CreatePlaylistModal({ isOpen, onClose, onCreate }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (isOpen) {
      queueMicrotask(() => {
        if (!active) return;
        setTitle('');
        setDescription('');
      });
      setTimeout(() => inputRef.current?.focus(), 100);
    }
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    const finalTitle = title.trim() || 'New Playlist';
    onCreate(finalTitle, description.trim());
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="create-playlist-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-0 z-50 flex items-center justify-center p-4 select-none"
          onKeyDown={handleKeyDown}
        >
          {/* Dimmed backdrop */}
          <div
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-md"
          />

          {/* Modal Surface */}
          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 18 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 14 }}
            transition={SHEET_SPRING}
            className="relative z-10 w-full max-w-[360px]"
          >
            <LiquidSurface
              className="octav-theme-scope rounded-[28px] p-6 overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#1ed760]/20 border border-[#1ed760]/30 flex items-center justify-center text-[#1ed760]">
                    <Music2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-white tracking-tight">New Playlist</h3>
                </div>
                <LiquidGlassButton
                  variant="glass"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/80"
                  ariaLabel="Close modal"
                >
                  <X className="w-4 h-4" />
                </LiquidGlassButton>
              </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {/* Title Input */}
            <div>
              <label className="text-[11px] font-bold text-white/50 tracking-wider uppercase mb-1.5 block">
                Playlist Name
              </label>
              <input
                ref={inputRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Give your playlist a name"
                maxLength={60}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.1] text-sm font-semibold text-white placeholder-white/30 focus:outline-none focus:border-[#1ed760]/60 focus:bg-white/[0.09] transition-all"
              />
            </div>

            {/* Description Input */}
            <div>
              <label className="text-[11px] font-bold text-white/50 tracking-wider uppercase mb-1.5 block">
                Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add an optional description"
                maxLength={120}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-medium text-white placeholder-white/30 focus:outline-none focus:border-[#1ed760]/60 focus:bg-white/[0.09] transition-all"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 pt-3 mt-1">
              <LiquidGlassButton
                type="button"
                variant="glass"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white/85"
              >
                Cancel
              </LiquidGlassButton>
              <LiquidGlassButton
                type="submit"
                variant="emerald"
                className="flex-1 py-2.5 rounded-xl text-xs font-extrabold text-black"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Create</span>
              </LiquidGlassButton>
            </div>
          </form>
        </LiquidSurface>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default CreatePlaylistModal;

