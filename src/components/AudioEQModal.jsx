import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Sliders, RotateCcw, Check, Sparkles } from 'lucide-react';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import { audioEqualizer, EQ_PRESETS, EQ_BANDS_INFO } from '../services/audioEqualizer';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidGlassButton } from './LiquidGlassButton';
import { LiquidToggle } from './LiquidControls';
import { SHEET_SPRING } from '../utils/motionConfig';

/**
 * Unified Audio, Spatial 3D & 5-Band Studio Equalizer Modal (Settings only)
 * Frequencies: 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz (-12dB to +12dB)
 * Combines Spatial Audio 3D virtualization modes, live spectrum visualizer, and 5-band tuning.
 */
export function AudioEQModal({ isOpen, onClose, onShowToast, isPlaying = false }) {
  const dragControls = useDragControls();
  const [bandValues, setBandValues] = useState(() => audioEqualizer.getBandValues());
  const [activePreset, setActivePreset] = useState(() => audioEqualizer.getActivePreset());
  const [isSpatialEnabled, setIsSpatialEnabled] = useState(
    () => audioEqualizer.getSpatialSettings().isSpatialEnabled
  );
  const [spatialMode, setSpatialMode] = useState(
    () => audioEqualizer.getSpatialSettings().spatialMode
  );
  const [spectrum, setSpectrum] = useState([22, 34, 28, 42, 30, 38, 24]);
  const animFrameRef = useRef(null);

  // Sync state whenever modal opens
  useEffect(() => {
    let active = true;
    if (isOpen) {
      queueMicrotask(() => {
        if (!active) return;
        const spatial = audioEqualizer.getSpatialSettings();
        setBandValues(audioEqualizer.getBandValues());
        setActivePreset(audioEqualizer.getActivePreset());
        setIsSpatialEnabled(spatial.isSpatialEnabled);
        setSpatialMode(spatial.spatialMode);
      });
    }
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Live spectrum visualizer loop when modal is open & track is playing
  useEffect(() => {
    if (!isOpen) return undefined;

    const updateBars = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        animFrameRef.current = null;
        return;
      }
      if (isPlaying) {
        const raw = audioEqualizer.getFrequencyData();
        const hasSignal = raw && raw.some((v) => v > 0);
        if (hasSignal) {
          setSpectrum([
            raw[1] || 40,
            raw[3] || 65,
            raw[5] || 50,
            raw[8] || 85,
            raw[12] || 60,
            raw[16] || 70,
            raw[20] || 45,
          ]);
        } else {
          setSpectrum([
            30 + Math.sin(Date.now() / 200) * 20,
            50 + Math.cos(Date.now() / 250) * 35,
            40 + Math.sin(Date.now() / 180) * 25,
            75 + Math.cos(Date.now() / 300) * 45,
            45 + Math.sin(Date.now() / 220) * 30,
            65 + Math.cos(Date.now() / 190) * 35,
            35 + Math.sin(Date.now() / 240) * 20,
          ]);
        }
      } else {
        setSpectrum([12, 16, 14, 18, 15, 16, 12]);
      }
      animFrameRef.current = requestAnimationFrame(updateBars);
    };

    const handleVisibility = () => {
      if (!document.hidden && !animFrameRef.current) {
        animFrameRef.current = requestAnimationFrame(updateBars);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    animFrameRef.current = requestAnimationFrame(updateBars);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    };
  }, [isOpen, isPlaying]);

  const handleSpatialToggle = () => {
    const next = !isSpatialEnabled;
    setIsSpatialEnabled(next);
    audioEqualizer.toggleSpatial(next);
    onShowToast?.(next ? 'Spatial Audio enabled' : 'Spatial Audio disabled');
  };

  const handleModeChange = (mode) => {
    setSpatialMode(mode);
    audioEqualizer.setSpatialMode(mode);
  };

  // Handle individual slider drag
  const handleSliderChange = (bandId, value) => {
    const num = Number(value);
    const updated = { ...bandValues, [bandId]: num };
    setBandValues(updated);
    setActivePreset('custom');
    audioEqualizer.setBandGain(bandId, num, true);
  };

  // Handle 1-tap preset selection
  const handleSelectPreset = (presetKey) => {
    const preset = audioEqualizer.applyPreset(presetKey);
    setBandValues(preset.values);
    setActivePreset(preset.id);
    onShowToast?.(`EQ Preset: ${preset.name}`);
  };

  // Reset to Flat
  const handleResetFlat = () => {
    handleSelectPreset('flat');
  };

  // Compute SVG spline path across the 5 bands
  const curvePoints = useMemo(() => {
    // Width 340, Height 90. 0dB is at y = 45. +12dB is y = 10, -12dB is y = 80.
    const xCoords = [25, 95, 170, 245, 315];
    const points = EQ_BANDS_INFO.map((band, idx) => {
      const val = bandValues[band.id] ?? 0;
      // map val [-12, 12] to y [80, 10]
      const y = 45 - (val / 12) * 35;
      return { x: xCoords[idx], y };
    });

    if (points.length === 0) return '';

    // Smooth Bezier path generator
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const mx = (p0.x + p1.x) / 2;
      d += ` C ${mx} ${p0.y}, ${mx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  }, [bandValues]);

  // Compute closed SVG area for glowing gradient fill
  const areaPath = useMemo(() => {
    if (!curvePoints) return '';
    return `${curvePoints} L 315 85 L 25 85 Z`;
  }, [curvePoints]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="audio-eq-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-0 z-50 flex items-end justify-center pointer-events-auto select-none"
        >
          {/* Backdrop blur */}
          <div
            onClick={onClose}
            className="absolute inset-0 bg-black/65 backdrop-blur-md"
          />

          {/* Floating Bottom Modal Sheet */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={SHEET_SPRING}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.45 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 110 || info.velocity.y > 500) {
                onClose?.();
              }
            }}
            className="octav-theme-scope relative w-full max-w-[430px] max-h-[90vh] overflow-y-auto scrollbar-none rounded-t-[36px] p-6 text-white z-10 liquid-glass-dock lg-rim flex flex-col gap-4"
          >
            {/* Grab Handle & Header (Drag Trigger) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="touch-none cursor-grab active:cursor-grabbing -mx-6 -mt-6 px-6 pt-4 pb-2"
            >
              <div className="w-10 h-1 bg-white/25 rounded-full mx-auto mb-3" />

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl liquid-glass-pill flex items-center justify-center text-[#1ed760]">
                    <Sliders className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black tracking-tight">Audio & Equalizer</h2>
                    <p className="text-xs text-white/50">Spatial 3D stage & 5-band tuning</p>
                  </div>
                </div>
                <LiquidGlassButton
                  variant="glass"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onClose}
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  ariaLabel="Close equalizer"
                >
                  <X className="w-4 h-4 text-white/90" />
                </LiquidGlassButton>
              </div>
            </div>

            {/* Unified Spatial Audio 3D Toggle, Modes & Live Spectrum */}
            <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#1ed760]" />
                  <div>
                    <span className="text-xs font-bold text-white block leading-tight">Spatial Audio 3D</span>
                    <span className="text-[10px] text-white/45">Binaural widening & stage depth</span>
                  </div>
                </div>
                <LiquidToggle
                  checked={isSpatialEnabled}
                  onChange={handleSpatialToggle}
                  ariaLabel="Toggle Spatial Audio"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'stereo', label: 'Wide Stereo' },
                  { id: 'studio', label: 'Studio' },
                  { id: 'vision', label: 'Immersive 3D' },
                ].map((m) => {
                  const isSelected = spatialMode === m.id && isSpatialEnabled;
                  return (
                    <LiquidGlassButton
                      key={m.id}
                      variant={isSelected ? 'emerald' : 'glass'}
                      disabled={!isSpatialEnabled}
                      onClick={() => handleModeChange(m.id)}
                      className={`py-1.5 px-2 rounded-full text-[11px] font-bold ${
                        isSelected ? 'text-black' : 'text-white/65'
                      }`}
                    >
                      {m.label}
                    </LiquidGlassButton>
                  );
                })}
              </div>

              <div className="h-7 flex items-end justify-between px-2.5 bg-black/30 rounded-xl py-1">
                {spectrum.map((val, idx) => (
                  <div
                    key={idx}
                    className="w-5 rounded-full bg-gradient-to-t from-[#1ed760] to-emerald-300 transition-all duration-75"
                    style={{
                      height: `${Math.max(14, Math.min(100, val))}%`,
                    }}
                  />
                ))}
              </div>

              <p className="text-[10px] text-white/45 leading-snug">
                WebAudio DSP applies to direct streams; YouTube fallback embeds bypass browser EQ.
              </p>
            </div>

            {/* 1-Tap Audiophile & Musician Presets Row */}
            <div className="overflow-x-auto scrollbar-none py-1 -mx-1 px-1">
              <div className="flex items-center gap-2 w-max">
                {Object.values(EQ_PRESETS)
                  .filter((p) => p.id !== 'custom')
                  .map((p) => {
                    const isActive = activePreset === p.id;
                    return (
                      <LiquidGlassButton
                        key={p.id}
                        variant={isActive ? 'emerald' : 'pill'}
                        onClick={() => handleSelectPreset(p.id)}
                        className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${
                          isActive ? 'text-black' : 'text-white/85 hover:text-white'
                        }`}
                      >
                        {isActive && <Check className="w-3 h-3 stroke-[3]" />}
                        <span>{p.name}</span>
                      </LiquidGlassButton>
                    );
                  })}
              </div>
            </div>

        {/* Interactive Response Curve Visualizer */}
        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08] relative overflow-hidden">
          <div className="flex items-center justify-between text-[11px] text-white/50 font-mono mb-2">
            <span>RESPONSE CURVE</span>
            <span className="text-[#1ed760] font-bold">
              {activePreset === 'custom' ? 'Custom EQ' : EQ_PRESETS[activePreset]?.name}
            </span>
          </div>

          <div className="relative w-full h-[85px]">
            <svg viewBox="0 0 340 90" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="eqAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1ed760" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#1ed760" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="eqLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#1ed760" />
                  <stop offset="50%" stopColor="#2dd4bf" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>

              {/* Zero dB Reference Line */}
              <line
                x1="15"
                y1="45"
                x2="325"
                y2="45"
                stroke="rgba(255,255,255,0.12)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />

              {/* +12dB and -12dB subtle boundary lines */}
              <line x1="15" y1="10" x2="325" y2="10" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
              <line x1="15" y1="80" x2="325" y2="80" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />

              {/* Curve Area Fill */}
              {areaPath && <path d={areaPath} fill="url(#eqAreaGrad)" />}

              {/* Main Response Spline */}
              {curvePoints && (
                <path
                  d={curvePoints}
                  fill="none"
                  stroke="url(#eqLineGrad)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}

              {/* Band Nodes */}
              {EQ_BANDS_INFO.map((band, idx) => {
                const xCoords = [25, 95, 170, 245, 315];
                const val = bandValues[band.id] ?? 0;
                const y = 45 - (val / 12) * 35;
                return (
                  <circle
                    key={band.id}
                    cx={xCoords[idx]}
                    cy={y}
                    r="4"
                    fill="#1ed760"
                    stroke="#050507"
                    strokeWidth="2"
                    className="drop-shadow-[0_0_6px_rgba(30,215,96,0.8)]"
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* 5-Band Vertical Liquid Glass Slider Array */}
        <div className="p-4 rounded-2xl lg-rim bg-white/[0.04] flex flex-col gap-4">
          <div className="grid grid-cols-5 gap-2 items-end h-[168px] pt-2 pb-1">
            {EQ_BANDS_INFO.map((band) => {
              const val = bandValues[band.id] ?? 0;
              const formattedVal = val > 0 ? `+${val}` : `${val}`;

              return (
                <div key={band.id} className="flex flex-col items-center h-full justify-between">
                  {/* Gain readout */}
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      val > 0
                        ? 'text-[#1ed760]'
                        : val < 0
                        ? 'text-cyan-400'
                        : 'text-white/40'
                    }`}
                  >
                    {formattedVal}
                  </span>

                  {/* Vertical Refractive Liquid Glass Slider */}
                  <LiquidGlassSlider
                    orientation="vertical"
                    bipolar
                    min={-12}
                    max={12}
                    step={1}
                    value={val}
                    onChange={(next) => handleSliderChange(band.id, next)}
                    ariaLabel={`${band.label}: ${formattedVal} dB`}
                  />

                  {/* Frequency Label */}
                  <div className="flex flex-col items-center">
                    <span className="font-mono text-xs font-extrabold text-white">
                      {band.label}
                    </span>
                    <span className="text-[9px] text-white/40 leading-none mt-0.5 truncate max-w-[50px] text-center">
                      {band.id === 'sub'
                        ? 'Sub'
                        : band.id === 'bass'
                        ? 'Bass'
                        : band.id === 'mid'
                        ? 'Mid'
                        : band.id === 'highMid'
                        ? 'Presence'
                        : 'Air'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-1">
          <LiquidGlassButton
            variant="pill"
            onClick={handleResetFlat}
            className="px-4 py-2 rounded-full text-xs font-semibold text-white/85"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Flat</span>
          </LiquidGlassButton>

          <LiquidGlassButton
            variant="emerald"
            onClick={onClose}
            className="px-6 py-2 rounded-full text-black text-xs font-extrabold"
          >
            Done
          </LiquidGlassButton>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default AudioEQModal;

