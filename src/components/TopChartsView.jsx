import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, MoreVertical, Flame, TrendingUp, Heart } from 'lucide-react';
import { SmartArtwork } from './SmartArtwork';
import { LiquidGlassButton } from './LiquidGlassButton';
import {
  LiquidAmbientBacklight,
  LiquidTrackSurface,
  ActiveEqualizerOverlay,
  ActiveLiveDot,
} from './LiquidActiveTrack';
import { LIQUID_SPRING, ACTIVE_CARD_SPRING } from '../utils/motionConfig';
import { fetchTopCharts, dedupeTracks } from '../services/musicApi';

/**
 * TopChartsView
 * Official Top 50 Ranked Charts with:
 * - Segmented Liquid Glass Switcher (Indonesia Top 50 vs Global Top 50)
 * - #1 Spotlight Ambient Hero Card
 * - Bold Editorial Ranked Tracklist (01 to 50)
 * - Instant Play, Like & Action Sheet triggers
 */
export function TopChartsView({
  region = 'ID',
  currentTrack,
  isPlaying,
  likedTrackIds = new Set(),
  onSelectTrack,
  onTogglePlayPause,
  onToggleLike,
  onOpenActionSheet,
  onOpenArtist,
}) {
  const [chartMode, setChartMode] = useState(() => (region === 'US' ? 'global' : 'local')); // 'local' (ID) | 'global' (US)
  const [tracks, setTracks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setChartMode(region === 'US' ? 'global' : 'local');
    });
    return () => {
      active = false;
    };
  }, [region]);

  const activeRegionCode = chartMode === 'local' ? 'ID' : 'US';

  useEffect(() => {
    let active = true;
    async function loadCharts() {
      setIsLoading(true);
      try {
        const list = await fetchTopCharts(activeRegionCode, 50);
        if (active) {
          setTracks(dedupeTracks(list));
        }
      } catch (err) {
        console.warn('TopCharts load error:', err);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadCharts();
    return () => {
      active = false;
    };
  }, [activeRegionCode]);

  const topTrack = tracks[0];
  const isTopPlaying = topTrack && currentTrack?.id === topTrack.id && isPlaying;

  const handlePlayChart = () => {
    if (tracks.length > 0) {
      onSelectTrack(tracks[0], tracks);
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto scrollbar-none pb-44 select-none">
      {/* Sticky Header with Title & Segmented Switcher */}
      <div className="octav-top-sticky sticky top-0 z-30 pt-3 pb-2 px-4 backdrop-blur-md bg-[#050507]/60 border-b border-white/[0.04]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#1ed760]" />
            <h1 className="text-xl font-black tracking-tight text-white">Top Charts</h1>
          </div>

          <LiquidGlassButton
            variant="emerald"
            onClick={handlePlayChart}
            disabled={tracks.length === 0}
            className="py-1.5 px-4 rounded-full text-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Chart</span>
          </LiquidGlassButton>
        </div>

        {/* Liquid Glass Segmented Switcher (layoutId elastic glass pill) */}
        <div className="liquid-glass-dock grid grid-cols-2 p-1 rounded-full">
          {[
            { id: 'local', label: '🇮🇩 Indonesia Top 50' },
            { id: 'global', label: '🌍 Global Top 50' },
          ].map((mode) => {
            const isActive = chartMode === mode.id;
            return (
              <motion.button
                key={mode.id}
                type="button"
                onClick={() => setChartMode(mode.id)}
                whileTap={{ scale: 0.94 }}
                transition={LIQUID_SPRING}
                className={`isolate relative py-1.5 px-3 rounded-full text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  isActive ? 'text-white' : 'text-white/55 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="octav-charts-seg-glass"
                    transition={LIQUID_SPRING}
                    className="liquid-glass-pill absolute inset-0 rounded-full -z-10"
                  />
                )}
                <span>{mode.label}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#1ed760] border-t-transparent animate-spin" />
          <span className="text-xs text-white/50 font-medium">Loading official Top 50...</span>
        </div>
      ) : (
        <>
          {/* #1 Spotlight Hero Card */}
          {topTrack && (
            <div className="px-4 pt-4 pb-2">
              <motion.div
                onClick={() => {
                  if (currentTrack?.id === topTrack.id) {
                    onTogglePlayPause?.();
                  } else {
                    onSelectTrack(topTrack, tracks);
                  }
                }}
                whileTap={{ scale: 0.98 }}
                transition={ACTIVE_CARD_SPRING}
                className="liquid-glass-hero-card octav-on-media relative w-full rounded-3xl p-5 cursor-pointer group"
              >
                {/* Full-Bleed Blurred Album Cover Backlight */}
                <LiquidAmbientBacklight cover={topTrack.cover} variant="hero" />

                <div className="relative z-10 flex items-center gap-4">
                  {/* #1 Badge + Elevated Artwork */}
                  <div className="relative flex-shrink-0">
                    <div className="relative w-20 h-20 rounded-2xl overflow-hidden border border-white/25 shadow-[0_14px_28px_rgba(0,0,0,0.72)]">
                      <SmartArtwork
                        src={topTrack.cover}
                        title={topTrack.title}
                        artist={topTrack.artist}
                        className="w-full h-full object-cover"
                      />
                      {currentTrack?.id === topTrack.id && (
                        <ActiveEqualizerOverlay isPlaying={isPlaying} />
                      )}
                    </div>
                    <div className="octav-on-media absolute -top-2 -left-2 z-20 w-7 h-7 rounded-full bg-[#1ed760] text-black font-black text-xs flex items-center justify-center shadow-[0_6px_14px_rgba(0,0,0,0.55)] border border-white/60">
                      #1
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1ed760] uppercase tracking-wider mb-1">
                      <Flame className="w-3.5 h-3.5" />
                      <span>Chart Leader</span>
                    </div>
                    <h2 className="text-base font-black text-white truncate leading-tight drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]">
                      {topTrack.title}
                    </h2>
                    <p
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenArtist?.(topTrack.artist);
                      }}
                      className="text-xs text-white/80 font-medium truncate mt-0.5 hover:text-white hover:underline cursor-pointer transition-colors"
                    >
                      {topTrack.artist}
                    </p>
                  </div>

                  {/* Specular Liquid Emerald Play/Pause Action */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.92 }}
                    transition={ACTIVE_CARD_SPRING}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (currentTrack?.id === topTrack.id) {
                        onTogglePlayPause?.();
                      } else {
                        onSelectTrack(topTrack, tracks);
                      }
                    }}
                    className="w-12 h-12 rounded-full bg-[#1ed760] text-black flex items-center justify-center flex-shrink-0 cursor-pointer"
                    style={{
                      boxShadow:
                        'inset 0 1.5px 1px rgba(255, 255, 255, 0.55), inset 0 -1px 1px rgba(0, 0, 0, 0.22), 0 8px 24px rgba(0, 0, 0, 0.5)',
                    }}
                    aria-label={isTopPlaying ? 'Pause chart leader' : 'Play chart leader'}
                  >
                    {isTopPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </motion.button>
                </div>
              </motion.div>
            </div>
          )}

          {/* Ranked Tracklist */}
          <div className="px-4 pt-3 flex flex-col gap-1">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.06] text-[10px] font-bold text-white/40 uppercase tracking-wider">
              <span>Rank & Track</span>
              <span>Actions</span>
            </div>

            {tracks.map((track, idx) => {
              const rankNum = idx + 1;
              const formattedRank = rankNum < 10 ? `0${rankNum}` : `${rankNum}`;
              const isCurrent = Boolean(currentTrack && currentTrack.id === track.id);
              const isLiked = likedTrackIds.has(track.id);

              return (
                <LiquidTrackSurface
                  key={`${track.id}-${idx}`}
                  isActive={isCurrent}
                  cover={track.cover}
                  onClick={() => {
                    if (isCurrent) {
                      onTogglePlayPause?.();
                    } else {
                      onSelectTrack(track, tracks);
                    }
                  }}
                  inactiveClassName="hover:bg-white/[0.05]"
                  className="group flex items-center justify-between p-2 rounded-2xl transition-colors"
                >
                  <div className="relative z-10 flex items-center gap-3 min-w-0 flex-1">
                    {/* Rank Number & Trend Indicator */}
                    <div className="w-8 flex flex-col items-center justify-center flex-shrink-0">
                      <span
                        className={`text-sm font-black font-mono tracking-tighter ${
                          isCurrent || rankNum <= 3 ? 'text-[#1ed760]' : 'text-white/60'
                        }`}
                      >
                        {formattedRank}
                      </span>
                      <span
                        className={`text-[9px] font-extrabold ${
                          track.trend === '▲' || track.trend === 'HOT'
                            ? 'text-emerald-400'
                            : track.trend === 'NEW'
                            ? 'text-amber-400'
                            : 'text-red-400'
                        }`}
                      >
                        {track.trend}
                      </span>
                    </div>

                    {/* Artwork with Active Scrim & Equalizer */}
                    <div className="relative w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 border border-white/[0.1] bg-neutral-900 shadow-sm">
                      <SmartArtwork
                        src={track.cover}
                        title={track.title}
                        artist={track.artist}
                        className="w-full h-full object-cover"
                      />
                      {isCurrent && <ActiveEqualizerOverlay isPlaying={isPlaying} compact />}
                    </div>

                    {/* High-Contrast Metadata */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isCurrent && <ActiveLiveDot isPlaying={isPlaying} />}
                        <h4
                          className={`text-xs font-bold truncate leading-snug ${
                            isCurrent
                              ? 'text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]'
                              : 'text-white/95 group-hover:text-white'
                          }`}
                        >
                          {track.title}
                        </h4>
                      </div>
                      <p
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenArtist?.(track.artist);
                        }}
                        className={`text-[11px] truncate hover:text-white cursor-pointer transition-colors ${
                          isCurrent ? 'text-white/80 font-medium' : 'text-white/50'
                        }`}
                      >
                        {track.artist}
                      </p>
                    </div>
                  </div>

                  {/* Right: Like Button & Context Menu */}
                  <div className="relative z-10 flex items-center gap-1.5 flex-shrink-0 ml-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLike?.(track);
                      }}
                      className="p-1.5 rounded-full hover:bg-white/10 active:scale-90 transition-all cursor-pointer"
                      title={isLiked ? 'Unlike' : 'Like'}
                    >
                      <Heart
                        className={`w-4 h-4 transition-colors ${
                          isLiked
                            ? 'fill-[#1ed760] text-[#1ed760]'
                            : 'text-white/40 hover:text-white'
                        }`}
                      />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenActionSheet?.(track);
                      }}
                      className="p-1.5 rounded-full hover:bg-white/10 active:scale-90 transition-all text-white/40 hover:text-white cursor-pointer"
                      title="More options"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </div>
                </LiquidTrackSurface>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default TopChartsView;

