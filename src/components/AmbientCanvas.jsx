import React from 'react';

/**
 * High-Performance Ambient Backdrop
 * Uses native CSS hardware-accelerated radial gradients for both Dark & Light themes.
 * Zero JavaScript animation loops = Zero CPU/GPU drain on mobile devices.
 */
export function AmbientCanvas({ currentTrack, isLight = false }) {
  const primary = currentTrack?.palette?.primary || '#104e38';
  const secondary = currentTrack?.palette?.secondary || '#07241a';

  return (
    <div
      className="octav-ambient-canvas absolute inset-0 pointer-events-none overflow-hidden select-none z-0 transition-colors duration-700"
      style={
        isLight
          ? {
              backgroundColor: '#f3f5fa',
              backgroundImage: `
                radial-gradient(circle at 18% 12%, ${primary}22 0%, transparent 52%),
                radial-gradient(circle at 86% 68%, ${secondary}18 0%, transparent 58%)
              `,
            }
          : {
              backgroundColor: '#050507',
              backgroundImage: `
                radial-gradient(circle at 20% 15%, ${primary}40 0%, transparent 50%),
                radial-gradient(circle at 85% 65%, ${secondary}30 0%, transparent 60%)
              `,
            }
      }
    >
      <div
        className="absolute inset-0"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse at 50% 30%, transparent 45%, rgba(232, 237, 245, 0.72) 100%)'
            : 'radial-gradient(ellipse at 50% 30%, transparent 40%, rgba(5, 5, 7, 0.7) 100%)',
        }}
      />
    </div>
  );
}

export default AmbientCanvas;
