import React, { useState, useMemo, useRef, useEffect } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'motion/react';
import {
  X,
  Play,
  Pause,
  ImagePlus,
  Download,
  Sparkles,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidToggle } from './LiquidControls';
import { SmartArtwork } from './SmartArtwork';
import { SHEET_SPRING } from '../utils/motionConfig';
import { getSyncedLyricState } from '../services/lyricsApi';
import { savePngToDevice } from '../services/androidNativeService';

/**
 * Song Poster & Motion Photo Studio
 * - When a user uploads their own photo, that photo becomes the main poster frame,
 *   and the song's real album artwork + title + artist + lyric badge sit ON TOP as
 *   a positionable Liquid Glass Music Sticker (instead of replacing the song cover!).
 * - When no custom photo is chosen, renders the 3D album cover showcase card.
 */
export function PosterModal({
  isOpen,
  onClose,
  currentTrack,
  currentTime = 0,
  lyricsOffset = 0,
  onShowToast,
}) {
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [motionPlaying, setMotionPlaying] = useState(true);
  const [bgStyle, setBgStyle] = useState('blurred'); // 'blurred' | 'gradient' | 'obsidian'
  const [glassStyle, setGlassStyle] = useState('smoked'); // 'smoked' | 'frosted' | 'solid'
  const [cardPosition, setCardPosition] = useState('bottom'); // 'top' | 'center' | 'bottom'
  const [showSongOverlay, setShowSongOverlay] = useState(true);
  const [tiltForward, setTiltForward] = useState(4); // -18 to +18 deg
  const [tiltSide, setTiltSide] = useState(-6); // -18 to +18 deg
  const [cardRoundness, setCardRoundness] = useState(24); // 12 to 36 px
  const [photoZoom, setPhotoZoom] = useState(1.06); // 1.0 to 1.6
  const [softLight, setSoftLight] = useState(true);
  const [showArtist, setShowArtist] = useState(true);
  const [showLyric, setShowLyric] = useState(true);
  const [blurOtherLines, setBlurOtherLines] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const fileInputRef = useRef(null);
  const pointerTiltX = useMotionValue(0);
  const pointerTiltY = useMotionValue(0);
  const springTiltX = useSpring(pointerTiltX, { stiffness: 150, damping: 20 });
  const springTiltY = useSpring(pointerTiltY, { stiffness: 150, damping: 20 });

  useEffect(() => {
    return () => {
      if (customPhotoUrl && customPhotoUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(customPhotoUrl);
        } catch {}
      }
    };
  }, [customPhotoUrl]);

  const rawLyrics = currentTrack?.lyrics;
  const syncedLyrics = useMemo(
    () => (Array.isArray(rawLyrics) ? rawLyrics : []),
    [rawLyrics]
  );

  const { activeLine, prevLine, nextLine, isIntro } = useMemo(
    () => getSyncedLyricState(syncedLyrics, currentTime, lyricsOffset),
    [syncedLyrics, currentTime, lyricsOffset]
  );

  const displayLyric = activeLine?.text
    ? activeLine.text
    : !isIntro && currentTrack?.plainLyrics
    ? currentTrack.plainLyrics.split(/\r?\n/).find(Boolean) || ''
    : '';

  const hasCustomPhoto = Boolean(customPhotoUrl);
  const backdropPhotoSrc = customPhotoUrl || currentTrack?.cover || '';
  const songCoverSrc = currentTrack?.cover || '';
  const accentColor = currentTrack?.palette?.primary || '#1ed760';
  const secondaryColor = currentTrack?.palette?.secondary || '#0b2c20';

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customPhotoUrl && customPhotoUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(customPhotoUrl);
      } catch {}
    }
    const url = URL.createObjectURL(file);
    setCustomPhotoUrl(url);
    setShowSongOverlay(true);
    onShowToast?.('Foto ditambahkan! Kartu lagu siap ditempel di atas foto.');
  };

  const clearCustomPhoto = () => {
    if (customPhotoUrl && customPhotoUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(customPhotoUrl);
      } catch {}
    }
    setCustomPhotoUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCardPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerTiltY.set(nx * 10);
    pointerTiltX.set(-ny * 10);
  };

  const resetPointerTilt = () => {
    pointerTiltX.set(0);
    pointerTiltY.set(0);
  };

  const handleResetControls = () => {
    setTiltForward(4);
    setTiltSide(-6);
    setCardRoundness(24);
    setPhotoZoom(1.06);
    setSoftLight(true);
    setMotionPlaying(true);
    setCardPosition('bottom');
    setShowSongOverlay(true);
  };

  const handleExportPng = async () => {
    if (!currentTrack || isExporting) return;
    setIsExporting(true);
    const tempObjectUrls = [];

    const loadImage = async (src) => {
      if (!src) return null;
      if (src.startsWith('blob:') || src.startsWith('data:')) {
        return new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });
      }
      try {
        const res = await fetch(src, { mode: 'cors', cache: 'no-store' });
        if (res.ok) {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          tempObjectUrls.push(objUrl);
          return await new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = objUrl;
          });
        }
      } catch {}
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        const sep = src.includes('?') ? '&' : '?';
        img.src = `${src}${sep}octav_cors=1`;
      });
    };

    const drawCoverCrop = (ctx, img, x, y, w, h, zoom = 1) => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) return;
      const scale = Math.max(w / iw, h / ih) * zoom;
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    };

    const drawRoundedRect = (ctx, x, y, w, h, radius) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
    };

    try {
      const W = 1080;
      const H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const [userPhotoImg, songCoverImg] = await Promise.all([
        hasCustomPhoto ? loadImage(customPhotoUrl) : Promise.resolve(null),
        loadImage(songCoverSrc),
      ]);

      const primaryImg = userPhotoImg || songCoverImg;

      // Backdrop Layer
      if (bgStyle === 'obsidian') {
        ctx.fillStyle = '#06070a';
        ctx.fillRect(0, 0, W, H);
      } else {
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, accentColor);
        bgGrad.addColorStop(0.55, secondaryColor);
        bgGrad.addColorStop(1, '#050507');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);
        if (bgStyle === 'blurred' && primaryImg) {
          ctx.save();
          ctx.filter = 'blur(54px) saturate(160%) brightness(0.5)';
          drawCoverCrop(ctx, primaryImg, -80, -80, W + 160, H + 160, 1.05);
          ctx.restore();
        }
      }

      if (softLight) {
        const glow = ctx.createRadialGradient(W / 2, H * 0.45, 80, W / 2, H * 0.45, 560);
        glow.addColorStop(0, `${accentColor}66`);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);
      }

      if (hasCustomPhoto && userPhotoImg) {
        // MODE B: User Photo is the main 4:5 Hero Frame + Song Artwork Card overlaid ON TOP
        const frameW = 860;
        const frameH = 1060;
        const frameX = (W - frameW) / 2;
        const frameY = 125;
        const r = cardRoundness * 1.4;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.68)';
        ctx.shadowBlur = 70;
        ctx.shadowOffsetY = 28;
        drawRoundedRect(ctx, frameX, frameY, frameW, frameH, r);
        ctx.fillStyle = '#0c0e14';
        ctx.fill();
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, frameX, frameY, frameW, frameH, r);
        ctx.clip();
        drawCoverCrop(ctx, userPhotoImg, frameX, frameY, frameW, frameH, photoZoom);

        // Subtle legibility scrim
        const scrim = ctx.createLinearGradient(0, frameY, 0, frameY + frameH);
        scrim.addColorStop(0, 'rgba(0,0,0,0.18)');
        scrim.addColorStop(0.5, 'rgba(0,0,0,0.06)');
        scrim.addColorStop(1, 'rgba(0,0,0,0.52)');
        ctx.fillStyle = scrim;
        ctx.fillRect(frameX, frameY, frameW, frameH);
        ctx.restore();

        // Song Sticker Card ON TOP of the User Photo
        if (showSongOverlay) {
          const padX = 40;
          const stickerW = frameW - padX * 2;
          const stickerH = showLyric && displayLyric ? 228 : 158;
          const stickerX = frameX + padX;
          const stickerY =
            cardPosition === 'top'
              ? frameY + 42
              : cardPosition === 'center'
              ? frameY + (frameH - stickerH) / 2
              : frameY + frameH - stickerH - 42;
          const stickerR = Math.max(20, r * 0.75);

          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = 40;
          ctx.shadowOffsetY = 16;
          drawRoundedRect(ctx, stickerX, stickerY, stickerW, stickerH, stickerR);
          ctx.fillStyle =
            glassStyle === 'frosted'
              ? 'rgba(245,248,255,0.88)'
              : glassStyle === 'solid'
              ? '#111218'
              : 'rgba(12,14,20,0.84)';
          ctx.fill();
          ctx.restore();

          drawRoundedRect(ctx, stickerX, stickerY, stickerW, stickerH, stickerR);
          ctx.strokeStyle =
            glassStyle === 'frosted' ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.24)';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          // Real Song Cover Artwork inside Sticker
          const artSize = 112;
          const artX = stickerX + 24;
          const artY = stickerY + 23;
          ctx.save();
          drawRoundedRect(ctx, artX, artY, artSize, artSize, 18);
          ctx.clip();
          if (songCoverImg) {
            drawCoverCrop(ctx, songCoverImg, artX, artY, artSize, artSize, 1);
          } else {
            ctx.fillStyle = accentColor;
            ctx.fillRect(artX, artY, artSize, artSize);
          }
          ctx.restore();

          const inkPrimary = glassStyle === 'frosted' ? '#0f141e' : '#ffffff';
          const inkSecondary = glassStyle === 'frosted' ? 'rgba(15,20,30,0.68)' : 'rgba(255,255,255,0.68)';

          const textX = artX + artSize + 24;
          ctx.fillStyle = inkPrimary;
          ctx.font = '800 32px system-ui, -apple-system, sans-serif';
          ctx.fillText(String(currentTrack.title || '').slice(0, 26), textX, artY + 46);

          if (showArtist) {
            ctx.fillStyle = inkSecondary;
            ctx.font = '600 24px system-ui, -apple-system, sans-serif';
            ctx.fillText(String(currentTrack.artist || '').slice(0, 32), textX, artY + 84);
          }

          if (showLyric && displayLyric) {
            ctx.fillStyle = glassStyle === 'frosted' ? '#0ea54a' : '#1ed760';
            ctx.font = '700 26px system-ui, -apple-system, sans-serif';
            ctx.fillText(`"${String(displayLyric).slice(0, 46)}"`, stickerX + 24, stickerY + 186);
          }
        }

        // Specular Rim on main photo frame
        drawRoundedRect(ctx, frameX, frameY, frameW, frameH, r);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        // MODE A: Classic 3D Album Cover Showcase Card
        const cardW = 760;
        const cardH = 980;
        const cardX = (W - cardW) / 2;
        const cardY = 175;
        const r = cardRoundness * 1.4;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 65;
        ctx.shadowOffsetY = 30;
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, r);
        ctx.fillStyle =
          glassStyle === 'frosted'
            ? 'rgba(255,255,255,0.16)'
            : glassStyle === 'solid'
            ? '#111218'
            : 'rgba(14,15,22,0.82)';
        ctx.fill();
        ctx.restore();

        const pad = 42;
        const photoSize = cardW - pad * 2;
        ctx.save();
        drawRoundedRect(ctx, cardX + pad, cardY + pad, photoSize, photoSize, Math.max(12, r - 10));
        ctx.clip();
        if (songCoverImg) {
          drawCoverCrop(ctx, songCoverImg, cardX + pad, cardY + pad, photoSize, photoSize, photoZoom);
        } else {
          ctx.fillStyle = '#181a22';
          ctx.fillRect(cardX + pad, cardY + pad, photoSize, photoSize);
        }
        ctx.restore();

        const textTop = cardY + pad + photoSize + 54;
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 38px system-ui, -apple-system, sans-serif';
        ctx.fillText(String(currentTrack.title || '').slice(0, 32), cardX + pad, textTop);

        if (showArtist) {
          ctx.fillStyle = 'rgba(255,255,255,0.68)';
          ctx.font = '600 26px system-ui, -apple-system, sans-serif';
          ctx.fillText(String(currentTrack.artist || '').slice(0, 40), cardX + pad, textTop + 42);
        }

        if (showLyric && displayLyric) {
          ctx.fillStyle = '#1ed760';
          ctx.font = '800 30px system-ui, -apple-system, sans-serif';
          ctx.fillText(`"${String(displayLyric).slice(0, 44)}"`, cardX + pad, textTop + 104);
        }

        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, r);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Octav Music', W / 2, H - 64);

      const filename = `Octav-Poster-${(currentTrack.title || 'song').replace(/[^a-z0-9-_]+/gi, '_')}.png`;
      const res = await savePngToDevice(canvas.toDataURL('image/png'), filename);
      onShowToast?.(res.method === 'native' ? `Saved to ${res.path || 'Pictures/Octav'}` : 'Poster saved cleanly as PNG');
    } catch (err) {
      console.warn('Poster export failed:', err);
      onShowToast?.('Could not export poster');
    } finally {
      for (const u of tempObjectUrls) {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      }
      setIsExporting(false);
    }
  };

  const isFrostedCard = glassStyle === 'frosted';
  const stickerBgStyle =
    glassStyle === 'frosted'
      ? {
          background: 'linear-gradient(145deg, rgba(255,255,255,0.88) 0%, rgba(235,240,250,0.82) 100%)',
          backdropFilter: 'blur(24px) saturate(185%)',
          WebkitBackdropFilter: 'blur(24px) saturate(185%)',
          borderColor: 'rgba(255,255,255,0.9)',
        }
      : glassStyle === 'solid'
      ? {
          background: '#101218',
          borderColor: 'rgba(255,255,255,0.16)',
        }
      : {
          background: 'linear-gradient(155deg, rgba(16,18,26,0.86) 0%, rgba(8,9,14,0.92) 100%)',
          backdropFilter: 'blur(24px) saturate(185%)',
          WebkitBackdropFilter: 'blur(24px) saturate(185%)',
          borderColor: 'rgba(255,255,255,0.2)',
        };

  return (
    <AnimatePresence>
      {isOpen && currentTrack && (
        <motion.div
          key="poster-studio-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="octav-on-media fixed inset-0 z-50 flex flex-col bg-[#050507] text-white overflow-hidden select-none"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          {/* Poster Backdrop Preview */}
          <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
            {bgStyle !== 'obsidian' && (
              <div
                className="absolute inset-0"
                style={{
                  background: `radial-gradient(circle at 50% 25%, ${accentColor}88 0%, ${secondaryColor}66 55%, #050507 100%)`,
                }}
              />
            )}
            {bgStyle === 'blurred' && backdropPhotoSrc && (
              <img
                src={backdropPhotoSrc}
                alt=""
                className="w-full h-full object-cover scale-125 blur-3xl opacity-45 saturate-150"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-[#050507]" />
          </div>

          {/* Top Bar */}
          <div className="relative z-10 px-4 pt-3 pb-2 flex items-center justify-between">
            <LiquidGlassButton
              variant="glass"
              onClick={onClose}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white"
              ariaLabel="Close poster studio"
            >
              <X className="w-4 h-4" />
            </LiquidGlassButton>

            <div className="text-center">
              <h2 className="text-sm font-black tracking-tight text-white">Poster & Motion Photo</h2>
              <p className="text-[10px] text-white/55 font-medium">
                {hasCustomPhoto ? 'Foto Anda + Stiker Kartu Lagu' : '3D card, motion & photo overlay'}
              </p>
            </div>

            <LiquidGlassButton
              variant="emerald"
              disabled={isExporting}
              onClick={handleExportPng}
              className="px-3.5 py-1.5 rounded-full text-xs font-extrabold text-black flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Saving...' : 'Save'}</span>
            </LiquidGlassButton>
          </div>

          {/* Scrollable Studio Canvas + Controls */}
          <div className="relative z-10 flex-1 overflow-y-auto scrollbar-none px-5 pt-2 pb-12 flex flex-col items-center gap-4">
            {/* Interactive 3D Glass Card Stage */}
            <div
              onPointerMove={handleCardPointerMove}
              onPointerLeave={resetPointerTilt}
              onPointerUp={resetPointerTilt}
              className="relative w-full max-w-[300px] py-2 flex items-center justify-center"
              style={{ perspective: 1000 }}
            >
              {softLight && (
                <motion.div
                  aria-hidden="true"
                  animate={
                    motionPlaying
                      ? { scale: [1, 1.08, 1], opacity: [0.45, 0.72, 0.45] }
                      : { scale: 1, opacity: 0.4 }
                  }
                  transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-2 rounded-[34px] blur-2xl pointer-events-none"
                  style={{ background: accentColor }}
                />
              )}

              {hasCustomPhoto ? (
                /* MODE B: Custom User Photo Canvas with Song Artwork Sticker ON TOP */
                <motion.div
                  style={{
                    borderRadius: `${cardRoundness}px`,
                    rotateX: tiltForward,
                    rotateY: tiltSide,
                    x: springTiltY,
                    y: springTiltX,
                    transformStyle: 'preserve-3d',
                    boxShadow:
                      'inset 0 1.5px 1px rgba(255,255,255,0.45), 0 26px 56px rgba(0,0,0,0.75)',
                  }}
                  animate={
                    motionPlaying
                      ? { rotateZ: [-0.6, 0.6, -0.6], y: [0, -4, 0] }
                      : { rotateZ: 0, y: 0 }
                  }
                  transition={
                    motionPlaying
                      ? { duration: 6.5, repeat: Infinity, ease: 'easeInOut' }
                      : SHEET_SPRING
                  }
                  className="relative w-full aspect-[4/5] overflow-hidden border border-white/25 bg-[#0c0e14] will-change-transform flex flex-col"
                >
                  {/* Full User Photo Canvas */}
                  <motion.div
                    animate={
                      motionPlaying
                        ? { scale: [photoZoom, photoZoom + 0.05, photoZoom] }
                        : { scale: photoZoom }
                    }
                    transition={
                      motionPlaying
                        ? { duration: 7, repeat: Infinity, ease: 'easeInOut' }
                        : { duration: 0.25 }
                    }
                    className="absolute inset-0 w-full h-full will-change-transform"
                  >
                    <img
                      src={customPhotoUrl}
                      alt="Your poster photo"
                      className="w-full h-full object-cover"
                    />
                  </motion.div>

                  {/* Subtle Contrast Scrim */}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/50 pointer-events-none" />

                  {/* Top Motion Toggle Badge */}
                  <button
                    type="button"
                    onClick={() => setMotionPlaying((p) => !p)}
                    className="absolute top-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/25 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {motionPlaying ? (
                      <Pause className="w-3 h-3 text-[#1ed760]" />
                    ) : (
                      <Play className="w-3 h-3" />
                    )}
                    <span>{motionPlaying ? 'Motion' : 'Paused'}</span>
                  </button>

                  {/* Song Cover + Metadata Sticker Overlaid ON TOP of User Photo */}
                  {showSongOverlay && (
                    <div
                      className={`relative z-10 w-full h-full p-3 flex flex-col ${
                        cardPosition === 'top'
                          ? 'justify-start pt-10'
                          : cardPosition === 'center'
                          ? 'justify-center'
                          : 'justify-end'
                      }`}
                    >
                      <div
                        style={stickerBgStyle}
                        className="w-full rounded-2xl p-2.5 border shadow-[0_14px_34px_rgba(0,0,0,0.45)] flex flex-col gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SmartArtwork
                            src={songCoverSrc}
                            title={currentTrack.title}
                            artist={currentTrack.artist}
                            className="w-11 h-11 rounded-xl object-cover flex-shrink-0 border border-white/20 shadow-md"
                            alt={currentTrack.title}
                          />
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-xs font-black truncate leading-tight ${
                                isFrostedCard ? 'text-[#0f141e]' : 'text-white'
                              }`}
                            >
                              {currentTrack.title}
                            </p>
                            {showArtist && (
                              <p
                                className={`text-[10px] font-semibold truncate ${
                                  isFrostedCard ? 'text-[#0f141e]/65' : 'text-white/70'
                                }`}
                              >
                                {currentTrack.artist}
                              </p>
                            )}
                          </div>
                        </div>

                        {showLyric && displayLyric && (
                          <p
                            className={`text-[11px] font-extrabold line-clamp-2 leading-snug pt-1.5 border-t ${
                              isFrostedCard
                                ? 'text-[#0ea54a] border-black/10'
                                : 'text-[#1ed760] border-white/10'
                            }`}
                          >
                            &ldquo;{displayLyric}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : (
                /* MODE A: Classic 3D Album Cover Showcase Card */
                <motion.div
                  style={{
                    borderRadius: `${cardRoundness}px`,
                    rotateX: tiltForward,
                    rotateY: tiltSide,
                    x: springTiltY,
                    y: springTiltX,
                    transformStyle: 'preserve-3d',
                    background:
                      glassStyle === 'frosted'
                        ? 'linear-gradient(145deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 100%)'
                        : glassStyle === 'solid'
                        ? '#101218'
                        : 'linear-gradient(155deg, rgba(22,24,32,0.86) 0%, rgba(10,11,16,0.92) 100%)',
                    backdropFilter: glassStyle === 'solid' ? undefined : 'blur(28px) saturate(185%)',
                    boxShadow:
                      'inset 0 1.5px 1px rgba(255,255,255,0.45), inset 0 -1px 1px rgba(255,255,255,0.12), 0 26px 56px rgba(0,0,0,0.75)',
                  }}
                  animate={
                    motionPlaying
                      ? {
                          rotateZ: [-0.8, 0.8, -0.8],
                          y: [0, -5, 0],
                        }
                      : { rotateZ: 0, y: 0 }
                  }
                  transition={
                    motionPlaying
                      ? { duration: 6.5, repeat: Infinity, ease: 'easeInOut' }
                      : SHEET_SPRING
                  }
                  className="relative w-full p-3.5 border border-white/20 flex flex-col gap-3 will-change-transform"
                >
                  <div
                    className="relative w-full aspect-square overflow-hidden bg-black/40 border border-white/15"
                    style={{ borderRadius: `${Math.max(10, cardRoundness - 8)}px` }}
                  >
                    <motion.div
                      animate={
                        motionPlaying
                          ? { scale: [photoZoom, photoZoom + 0.06, photoZoom] }
                          : { scale: photoZoom }
                      }
                      transition={
                        motionPlaying
                          ? { duration: 7, repeat: Infinity, ease: 'easeInOut' }
                          : { duration: 0.25 }
                      }
                      className="w-full h-full will-change-transform"
                    >
                      <SmartArtwork
                        src={songCoverSrc}
                        title={currentTrack.title}
                        artist={currentTrack.artist}
                        className="w-full h-full object-cover"
                        alt={currentTrack.title}
                      />
                    </motion.div>

                    <button
                      type="button"
                      onClick={() => setMotionPlaying((p) => !p)}
                      className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/65 hover:bg-black/80 backdrop-blur-md border border-white/25 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {motionPlaying ? <Pause className="w-3 h-3 text-[#1ed760]" /> : <Play className="w-3 h-3" />}
                      <span>{motionPlaying ? 'Play motion' : 'Paused'}</span>
                    </button>
                  </div>

                  <div className="px-0.5 flex flex-col gap-1">
                    <p className="text-sm font-black text-white truncate leading-tight">
                      {currentTrack.title}
                    </p>
                    {showArtist && (
                      <p className="text-[11px] font-semibold text-white/70 truncate">
                        {currentTrack.artist}
                      </p>
                    )}

                    {showLyric && displayLyric && (
                      <div className="mt-1.5 pt-2 border-t border-white/10 flex flex-col gap-0.5">
                        {prevLine?.text && (
                          <p className={`text-[10px] text-white/45 truncate ${blurOtherLines ? 'blur-[0.6px]' : ''}`}>
                            {prevLine.text}
                          </p>
                        )}
                        <p className="text-xs font-extrabold text-[#1ed760] line-clamp-2 leading-snug">
                          {displayLyric}
                        </p>
                        {nextLine?.text && (
                          <p className={`text-[10px] text-white/45 truncate ${blurOtherLines ? 'blur-[0.6px]' : ''}`}>
                            {nextLine.text}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </div>

            {/* Studio Control Deck */}
            <div className="w-full max-w-[360px] rounded-3xl p-4 bg-black/55 backdrop-blur-2xl border border-white/15 flex flex-col gap-3.5">
              {/* Photo Upload + Clear + Reset */}
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <LiquidGlassButton
                  variant="glass"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 py-2 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#1ed760]" />
                  <span>{hasCustomPhoto ? 'Change your photo' : 'Add photo background'}</span>
                </LiquidGlassButton>

                {hasCustomPhoto && (
                  <LiquidGlassButton
                    variant="glass"
                    onClick={clearCustomPhoto}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-red-400"
                    title="Remove photo"
                    ariaLabel="Remove uploaded photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </LiquidGlassButton>
                )}

                <LiquidGlassButton
                  variant="glass"
                  onClick={handleResetControls}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white/80"
                  title="Reset poster settings"
                  ariaLabel="Reset poster settings"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </LiquidGlassButton>
              </div>

              {/* Song Sticker Controls when User Photo is Active */}
              {hasCustomPhoto && (
                <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Show song cover sticker</span>
                    <LiquidToggle
                      checked={showSongOverlay}
                      onChange={setShowSongOverlay}
                      ariaLabel="Show song cover sticker"
                    />
                  </div>
                  {showSongOverlay && (
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-bold text-white/50 block mb-1">
                        Sticker Position
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'top', label: 'Top' },
                          { id: 'center', label: 'Center' },
                          { id: 'bottom', label: 'Bottom' },
                        ].map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => setCardPosition(pos.id)}
                            className={`py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                              cardPosition === pos.id
                                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                                : 'bg-white/5 text-white/75 border-white/10'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Background & Glass Frame Style Pills */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-white/50 block mb-1.5">
                    Backdrop
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {['blurred', 'gradient', 'obsidian'].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBgStyle(b)}
                        className={`py-1.5 rounded-lg text-[10px] font-bold capitalize border cursor-pointer ${
                          bgStyle === b
                            ? 'bg-[#1ed760] text-black border-[#1ed760]'
                            : 'bg-white/5 text-white/75 border-white/10'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-white/50 block mb-1.5">
                    Card style
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {['smoked', 'frosted', 'solid'].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGlassStyle(g)}
                        className={`py-1.5 rounded-lg text-[10px] font-bold capitalize border cursor-pointer ${
                          glassStyle === g
                            ? 'bg-[#1ed760] text-black border-[#1ed760]'
                            : 'bg-white/5 text-white/75 border-white/10'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3D Sliders */}
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-white/75">
                    <span>Tilt forward</span>
                    <span className="font-mono">{tiltForward}°</span>
                  </div>
                  <LiquidGlassSlider
                    min={-18}
                    max={18}
                    step={1}
                    bipolar
                    value={tiltForward}
                    onChange={(v) => setTiltForward(Number(v))}
                    ariaLabel="Tilt forward"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-white/75">
                    <span>Tilt sideways</span>
                    <span className="font-mono">{tiltSide}°</span>
                  </div>
                  <LiquidGlassSlider
                    min={-18}
                    max={18}
                    step={1}
                    bipolar
                    value={tiltSide}
                    onChange={(v) => setTiltSide(Number(v))}
                    ariaLabel="Tilt sideways"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-white/75">
                    <span>Photo zoom</span>
                    <span className="font-mono">{photoZoom.toFixed(2)}x</span>
                  </div>
                  <LiquidGlassSlider
                    min={1}
                    max={1.6}
                    step={0.02}
                    value={photoZoom}
                    onChange={(v) => setPhotoZoom(Number(v))}
                    ariaLabel="Photo zoom"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-white/75">
                    <span>Roundness</span>
                    <span className="font-mono">{cardRoundness}px</span>
                  </div>
                  <LiquidGlassSlider
                    min={12}
                    max={36}
                    step={2}
                    value={cardRoundness}
                    onChange={(v) => setCardRoundness(Number(v))}
                    ariaLabel="Card roundness"
                  />
                </div>
              </div>

              {/* Effect Toggles */}
              <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/85 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#1ed760]" />
                    Soft light around card
                  </span>
                  <LiquidToggle
                    checked={softLight}
                    onChange={setSoftLight}
                    ariaLabel="Soft light around card"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/85">Show artist</span>
                  <LiquidToggle
                    checked={showArtist}
                    onChange={setShowArtist}
                    ariaLabel="Show artist"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/85">Show active lyric</span>
                  <LiquidToggle
                    checked={showLyric}
                    onChange={setShowLyric}
                    ariaLabel="Show active lyric"
                  />
                </div>

                {!hasCustomPhoto && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/85">Blur other lines</span>
                    <LiquidToggle
                      checked={blurOtherLines}
                      onChange={setBlurOtherLines}
                      ariaLabel="Blur other lines"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default PosterModal;
