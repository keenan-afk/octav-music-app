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
} from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidToggle } from './LiquidControls';
import { SmartArtwork } from './SmartArtwork';
import { SHEET_SPRING } from '../utils/motionConfig';

/**
 * Auvalys-inspired Song Poster & 3D Motion Photo Studio (`PosterActivity`)
 * Combines 3D Glass Photo Card (`tiltForward`, `tiltSide`), Soft ambient card light,
 * Smoked/Frosted glass frame, Photo Zoom & Custom Photo upload, blurred-context lyric overlay,
 * live Play/Pause Motion loop, and high-res PNG Poster export.
 */
export function PosterModal({
  isOpen,
  onClose,
  currentTrack,
  currentTime = 0,
  onShowToast,
}) {
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [motionPlaying, setMotionPlaying] = useState(true);
  const [bgStyle, setBgStyle] = useState('blurred'); // 'blurred' | 'gradient' | 'obsidian'
  const [glassStyle, setGlassStyle] = useState('smoked'); // 'smoked' | 'frosted' | 'solid'
  const [tiltForward, setTiltForward] = useState(6); // -18 to +18 deg
  const [tiltSide, setTiltSide] = useState(-8); // -18 to +18 deg
  const [cardRoundness, setCardRoundness] = useState(24); // 12 to 36 px
  const [photoZoom, setPhotoZoom] = useState(1.08); // 1.0 to 1.6
  const [softLight, setSoftLight] = useState(true);
  const [showArtist, setShowArtist] = useState(true);
  const [blurOtherLines, setBlurOtherLines] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const fileInputRef = useRef(null);
  const pointerTiltX = useMotionValue(0);
  const pointerTiltY = useMotionValue(0);
  const springTiltX = useSpring(pointerTiltX, { stiffness: 150, damping: 20 });
  const springTiltY = useSpring(pointerTiltY, { stiffness: 150, damping: 20 });

  // Clean up object URLs on unmount or replacement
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

  const activeLyricIndex = useMemo(() => {
    if (syncedLyrics.length === 0) return -1;
    for (let i = 0; i < syncedLyrics.length; i += 1) {
      const nextTime = syncedLyrics[i + 1]?.time ?? Infinity;
      if (currentTime >= syncedLyrics[i].time && currentTime < nextTime) {
        return i;
      }
    }
    return 0;
  }, [syncedLyrics, currentTime]);

  const activeLine =
    activeLyricIndex >= 0
      ? syncedLyrics[activeLyricIndex]?.text
      : currentTrack?.plainLyrics?.split('\n').find(Boolean) || currentTrack?.title || '';
  const prevLine = activeLyricIndex > 0 ? syncedLyrics[activeLyricIndex - 1]?.text : '';
  const nextLine =
    activeLyricIndex >= 0 && activeLyricIndex + 1 < syncedLyrics.length
      ? syncedLyrics[activeLyricIndex + 1]?.text
      : '';

  const activePhotoSrc = customPhotoUrl || currentTrack?.cover || '';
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
    onShowToast?.('Photo loaded into Poster Studio');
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
    setTiltForward(6);
    setTiltSide(-8);
    setCardRoundness(24);
    setPhotoZoom(1.08);
    setSoftLight(true);
    setMotionPlaying(true);
  };

  const handleExportPng = async () => {
    if (!currentTrack || isExporting) return;
    setIsExporting(true);
    try {
      const W = 1080;
      const H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      let tempObjectUrl = '';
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
            tempObjectUrl = URL.createObjectURL(blob);
            return await new Promise((resolve) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = () => resolve(null);
              img.src = tempObjectUrl;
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

      const img = await loadImage(activePhotoSrc);

      // Background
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
        if (bgStyle === 'blurred' && img) {
          ctx.save();
          ctx.filter = 'blur(54px) saturate(160%) brightness(0.55)';
          ctx.drawImage(img, -80, -80, W + 160, H + 160);
          ctx.restore();
        }
      }

      // Soft light around the card
      if (softLight) {
        const glow = ctx.createRadialGradient(W / 2, H * 0.44, 80, W / 2, H * 0.44, 520);
        glow.addColorStop(0, `${accentColor}66`);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);
      }

      // Main 3D Glass Card Container
      const cardW = 760;
      const cardH = 980;
      const cardX = (W - cardW) / 2;
      const cardY = 175;
      const r = cardRoundness * 1.4;

      const drawRoundedRect = (x, y, w, h, radius) => {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, radius);
      };

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 65;
      ctx.shadowOffsetY = 30;
      drawRoundedRect(cardX, cardY, cardW, cardH, r);
      ctx.fillStyle =
        glassStyle === 'frosted'
          ? 'rgba(255,255,255,0.16)'
          : glassStyle === 'solid'
          ? '#111218'
          : 'rgba(14,15,22,0.82)';
      ctx.fill();
      ctx.restore();

      // Inner photo area
      const pad = 42;
      const photoSize = cardW - pad * 2;
      ctx.save();
      drawRoundedRect(cardX + pad, cardY + pad, photoSize, photoSize, Math.max(12, r - 10));
      ctx.clip();
      if (img) {
        const scaled = photoSize * photoZoom;
        const offset = (photoSize - scaled) / 2;
        ctx.drawImage(img, cardX + pad + offset, cardY + pad + offset, scaled, scaled);
      } else {
        ctx.fillStyle = '#181a22';
        ctx.fillRect(cardX + pad, cardY + pad, photoSize, photoSize);
      }
      ctx.restore();

      // Typography & Lyrics inside card bottom
      const textTop = cardY + pad + photoSize + 54;
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 38px system-ui, -apple-system, sans-serif';
      const titleText = String(currentTrack.title || '').slice(0, 32);
      ctx.fillText(titleText, cardX + pad, textTop);

      if (showArtist) {
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.font = '600 26px system-ui, -apple-system, sans-serif';
        ctx.fillText(String(currentTrack.artist || '').slice(0, 40), cardX + pad, textTop + 42);
      }

      if (activeLine) {
        ctx.fillStyle = '#1ed760';
        ctx.font = '800 30px system-ui, -apple-system, sans-serif';
        ctx.fillText(`"${String(activeLine).slice(0, 44)}"`, cardX + pad, textTop + 104);
      }

      // Specular rim border
      drawRoundedRect(cardX, cardY, cardW, cardH, r);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Octav subtle footer
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Octav Music', W / 2, H - 70);

      const link = document.createElement('a');
      link.download = `Octav-Poster-${(currentTrack.title || 'song').replace(/[^a-z0-9-_]+/gi, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      onShowToast?.('Poster saved cleanly as PNG');
    } catch (err) {
      console.warn('Poster export failed:', err);
      onShowToast?.('Could not export poster');
    } finally {
      if (tempObjectUrl) {
        try {
          URL.revokeObjectURL(tempObjectUrl);
        } catch {}
      }
      setIsExporting(false);
    }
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
          className="octav-on-media absolute inset-0 z-50 flex flex-col bg-[#050507] text-white overflow-hidden select-none"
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
            {bgStyle === 'blurred' && activePhotoSrc && (
              <img
                src={activePhotoSrc}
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
              <p className="text-[10px] text-white/55 font-medium">3D card, motion & photo studio</p>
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
              className="relative w-full max-w-[290px] py-3 flex items-center justify-center"
              style={{ perspective: 1000 }}
            >
              {/* Soft light around the card */}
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
                {/* Photo Container */}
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
                      src={activePhotoSrc}
                      title={currentTrack.title}
                      artist={currentTrack.artist}
                      className="w-full h-full object-cover"
                      alt={currentTrack.title}
                    />
                  </motion.div>

                  {/* Quick Motion Play/Pause Badge on Card */}
                  <button
                    type="button"
                    onClick={() => setMotionPlaying((p) => !p)}
                    className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/65 hover:bg-black/80 backdrop-blur-md border border-white/25 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {motionPlaying ? <Pause className="w-3 h-3 text-[#1ed760]" /> : <Play className="w-3 h-3" />}
                    <span>{motionPlaying ? 'Play motion' : 'Paused'}</span>
                  </button>
                </div>

                {/* Card Song Metadata & Lyrics */}
                <div className="px-0.5 flex flex-col gap-1">
                  <p className="text-sm font-black text-white truncate leading-tight">
                    {currentTrack.title}
                  </p>
                  {showArtist && (
                    <p className="text-[11px] font-semibold text-white/70 truncate">
                      {currentTrack.artist}
                    </p>
                  )}

                  {activeLine && (
                    <div className="mt-1.5 pt-2 border-t border-white/10 flex flex-col gap-0.5">
                      {prevLine && (
                        <p className={`text-[10px] text-white/45 truncate ${blurOtherLines ? 'blur-[0.6px]' : ''}`}>
                          {prevLine}
                        </p>
                      )}
                      <p className="text-xs font-extrabold text-[#1ed760] line-clamp-2 leading-snug">
                        {activeLine}
                      </p>
                      {nextLine && (
                        <p className={`text-[10px] text-white/45 truncate ${blurOtherLines ? 'blur-[0.6px]' : ''}`}>
                          {nextLine}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            </div>

            {/* Studio Control Deck */}
            <div className="w-full max-w-[360px] rounded-3xl p-4 bg-black/55 backdrop-blur-2xl border border-white/15 flex flex-col gap-3.5">
              {/* Photo Source & Motion Controls */}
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
                  <span>{customPhotoUrl ? 'Change photo' : 'Choose photo'}</span>
                </LiquidGlassButton>

                {customPhotoUrl && (
                  <LiquidGlassButton
                    variant="glass"
                    onClick={() => setCustomPhotoUrl('')}
                    className="py-2 px-3 rounded-xl text-xs font-bold text-white/85"
                    title="Use song cover"
                  >
                    Cover
                  </LiquidGlassButton>
                )}

                <LiquidGlassButton
                  variant="glass"
                  onClick={handleResetControls}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white/80"
                  title="Reset 3D card"
                  ariaLabel="Reset poster settings"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </LiquidGlassButton>
              </div>

              {/* Background & Glass Frame Style Pills */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-bold text-white/50 block mb-1.5">
                    Background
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

              {/* 3D Sliders: Tilt Forward, Tilt Sideways, Zoom, Card Roundness */}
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
                  <span className="text-xs font-semibold text-white/85">Blur other lines</span>
                  <LiquidToggle
                    checked={blurOtherLines}
                    onChange={setBlurOtherLines}
                    ariaLabel="Blur other lines"
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default PosterModal;
