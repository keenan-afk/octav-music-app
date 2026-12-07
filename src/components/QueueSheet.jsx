import React from 'react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { X, ChevronUp, ChevronDown, Trash2, ListMusic, Disc } from 'lucide-react';
import { SmartArtwork } from './SmartArtwork';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SHEET_SPRING } from '../utils/motionConfig';

/**
 * QueueSheet
 * Interactive "Up Next" Queue Manager Sheet with swipe-to-dismiss (SHEET_SPRING).
 */
export function QueueSheet({
  isOpen,
  onClose,
  currentTrack,
  isPlaying,
  queue = [],
  onSelectTrack,
  onMoveTrack,
  onRemoveTrack,
  onClearQueue,
}) {
  const dragControls = useDragControls();

  const currentIdx = queue.findIndex((t) => t.id === currentTrack?.id);
  const nextTracks =
    currentIdx >= 0
      ? queue.slice(currentIdx + 1)
      : queue.filter((t) => t.id !== currentTrack?.id);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="absolute inset-0 z-50 flex items-end justify-center pointer-events-auto select-none">
          {/* Dimmed Backdrop */}
          <motion.div
            key="queue-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-md cursor-pointer"
          />

          {/* Swipeable Bottom Liquid Glass Sheet */}
          <motion.div
            key="queue-sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={SHEET_SPRING}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 500) {
                onClose?.();
              }
            }}
            className="octav-theme-scope relative w-full max-w-[430px] max-h-[85vh] overflow-hidden rounded-t-[36px] text-white z-10 liquid-glass-dock lg-rim flex flex-col"
          >
            {/* Grab Handle (Drag to dismiss) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="w-full flex justify-center pt-3 pb-1 cursor-grab active:cursor-grabbing touch-none"
              title="Drag down to close"
            >
              <div className="w-10 h-1 bg-white/30 rounded-full" />
            </div>

            {/* Header (Draggable to dismiss) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="flex items-center justify-between px-5 py-3 border-b border-white/[0.08] touch-none"
            >
              <div className="flex items-center gap-2 pointer-events-none">
                <ListMusic className="w-5 h-5 text-[#1ED760]" />
                <h2 className="text-base font-extrabold tracking-tight text-white">Up Next Queue</h2>
              </div>
              <LiquidGlassButton
                variant="glass"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onClose}
                className="w-8 h-8 rounded-full"
                ariaLabel="Close Queue"
              >
                <X className="w-4 h-4 text-white/85" />
              </LiquidGlassButton>
            </div>

            {/* Scrollable Content */}
            <div className="overflow-y-auto scrollbar-none px-5 py-4 flex flex-col gap-5 flex-1">
              {currentTrack && (
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-white/40 mb-2 block">
                    Now Playing
                  </span>
                  <div className="flex items-center justify-between p-3 rounded-2xl liquid-glass-pill">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <SmartArtwork
                        src={currentTrack.cover}
                        title={currentTrack.title}
                        artist={currentTrack.artist}
                        className="w-12 h-12 rounded-xl object-cover flex-shrink-0 border border-white/20"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-[#1ED760] truncate">{currentTrack.title}</h4>
                        <p className="text-[11px] text-white/60 truncate">{currentTrack.artist}</p>
                      </div>
                    </div>

                    <div className="flex items-end gap-1 h-4 flex-shrink-0 ml-2">
                      <span
                        className={`w-1 bg-[#1ED760] rounded-full ${
                          isPlaying ? 'animate-[bounce_0.6s_ease-in-out_infinite]' : 'h-2'
                        }`}
                      />
                      <span
                        className={`w-1 bg-[#1ED760] rounded-full ${
                          isPlaying ? 'animate-[bounce_0.8s_ease-in-out_infinite]' : 'h-3.5'
                        }`}
                      />
                      <span
                        className={`w-1 bg-[#1ED760] rounded-full ${
                          isPlaying ? 'animate-[bounce_0.5s_ease-in-out_infinite]' : 'h-1.5'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-white/40">
                    Next In Queue ({nextTracks.length})
                  </span>
                  {nextTracks.length > 0 && (
                    <button
                      onClick={onClearQueue}
                      className="text-[11px] font-bold text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                    >
                      Clear Queue
                    </button>
                  )}
                </div>

                {nextTracks.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center text-center gap-2 bg-white/[0.03] rounded-2xl border border-white/[0.06]">
                    <Disc className="w-8 h-8 text-white/20" />
                    <p className="text-xs text-white/45 font-medium">Queue is empty</p>
                    <span className="text-[10px] text-white/30">
                      Tap '...' on any song to add to queue or enjoy Auto-Radio
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {nextTracks.map((track, idx) => (
                      <div
                        key={`${track.id}-${idx}`}
                        onClick={() => onSelectTrack(track, queue)}
                        className="group flex items-center justify-between p-2 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] active:scale-[0.99] border border-white/[0.07] transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <SmartArtwork
                            src={track.cover}
                            title={track.title}
                            artist={track.artist}
                            className="w-10 h-10 rounded-lg object-cover flex-shrink-0 border border-white/10"
                          />
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs font-bold text-white group-hover:text-[#1ED760] truncate transition-colors">
                              {track.title}
                            </h4>
                            <p className="text-[10px] text-white/50 truncate">{track.artist}</p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 flex-shrink-0 ml-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            disabled={idx === 0}
                            onClick={() => {
                              const fromGlobal = queue.findIndex((t) => t.id === track.id);
                              const toGlobal = queue.findIndex((t) => t.id === nextTracks[idx - 1].id);
                              if (fromGlobal !== -1 && toGlobal !== -1) {
                                onMoveTrack(fromGlobal, toGlobal);
                              }
                            }}
                            className="p-1 rounded-md text-white/40 hover:text-white hover:bg-white/10 active:scale-90 transition-all disabled:opacity-20 cursor-pointer"
                            title="Move up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            disabled={idx === nextTracks.length - 1}
                            onClick={() => {
                              const fromGlobal = queue.findIndex((t) => t.id === track.id);
                              const toGlobal = queue.findIndex((t) => t.id === nextTracks[idx + 1].id);
                              if (fromGlobal !== -1 && toGlobal !== -1) {
                                onMoveTrack(fromGlobal, toGlobal);
                              }
                            }}
                            className="p-1 rounded-md text-white/40 hover:text-white hover:bg-white/10 active:scale-90 transition-all disabled:opacity-20 cursor-pointer"
                            title="Move down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onRemoveTrack(track.id)}
                            className="p-1 rounded-md text-white/40 hover:text-red-400 hover:bg-red-500/10 active:scale-90 transition-all cursor-pointer"
                            title="Remove from queue"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default QueueSheet;
