import React from 'react';
import { Heart } from 'lucide-react';
import { SmartArtwork } from './SmartArtwork';
import {
  LiquidTrackSurface,
  ActiveEqualizerOverlay,
  ActiveLiveDot,
} from './LiquidActiveTrack';

/**
 * 2x4 Quick-Jump Recents Grid
 * Spotify iOS signature 8 compact items (h-14 rounded-lg).
 */
export function QuickJumpGrid({
  items = [],
  currentTrack,
  isPlaying,
  onSelectTrack,
  onOpenPlaylist,
}) {
  return (
    <div className="grid grid-cols-2 gap-2 px-4 py-2">
      {(items || []).slice(0, 8).map((item) => {
        const isCurrentSong = Boolean(currentTrack && item.id === currentTrack.id);
        const isLikedCard = item.isLikedCollection || item.id === 'pl-liked';

        return (
          <LiquidTrackSurface
            key={item.id}
            isActive={isCurrentSong}
            cover={item.cover}
            onClick={() => {
              if (item.type === 'Playlist' || item.type === 'Album') {
                onOpenPlaylist(item);
              } else {
                onSelectTrack(item);
              }
            }}
            inactiveClassName="border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08]"
            className="group flex items-center h-14 rounded-lg transition-colors"
          >
            {/* Left 56x56 Artwork or Liked Songs Gradient */}
            {isLikedCard ? (
              <div
                className="octav-on-media relative z-10 w-14 h-14 flex-shrink-0 flex items-center justify-center overflow-hidden"
                style={{
                  background:
                    'linear-gradient(135deg, #450af5 0%, #8e8ee5 50%, #c4efd9 100%)',
                  boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.45)',
                }}
              >
                <Heart className="w-6 h-6 fill-white text-white drop-shadow-[0_2px_8px_rgba(255,255,255,0.65)]" />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-black/25 pointer-events-none" />
              </div>
            ) : (
              <div className="relative z-10 w-14 h-14 flex-shrink-0 bg-neutral-900 overflow-hidden">
                <SmartArtwork
                  src={item.cover}
                  title={item.title}
                  artist={item.artist || item.curator}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  alt={item.title}
                />
                {isCurrentSong ? (
                  <ActiveEqualizerOverlay isPlaying={isPlaying} compact />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-black/30 pointer-events-none" />
                )}
              </div>
            )}

            {/* High-Contrast Title Metadata */}
            <div className="relative z-10 flex-1 min-w-0 px-2.5 py-1 flex items-center gap-1.5">
              {isCurrentSong && <ActiveLiveDot isPlaying={isPlaying} />}
              <p
                className={`text-xs font-bold leading-snug line-clamp-2 transition-colors ${
                  isCurrentSong
                    ? 'text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]'
                    : 'text-white/95 group-hover:text-white'
                }`}
              >
                {item.title}
              </p>
            </div>
          </LiquidTrackSurface>
        );
      })}
    </div>
  );
}

export default QuickJumpGrid;
