import React, { useState, useEffect, useRef } from 'react';
import { X, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LiquidSurface } from './LiquidGlassFilter';
import { LiquidToggle } from './LiquidControls';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SHEET_SPRING } from '../utils/motionConfig';
import { audioEqualizer } from '../services/audioEqualizer';

/**
 * Apple iOS 26 Spatial Audio & 5-Band Acoustic Equalizer Popover
 * Opens when tapping the green 'Spatial Audio • Vision iOS' badge.
 * Provides:
 * - Master Spatial Audio 3D convolution toggle
 * - Mode selection (Spatial Stereo, Studio, Vision Immersion)
 * - 5-Band precision biquad sliders (-12dB to +12dB)
 * - Sound signature presets
 * - Live animated visualizer spectrum
 */
export function SpatialAudioModal({ isOpen, onClose, isPlaying }) {
  const [isSpatialEnabled, setIsSpatialEnabled] = useState(
    () => audioEqualizer.getSpatialSettings().isSpatialEnabled
  );
  const [spatialMode, setSpatialMode] = useState(
    () => audioEqualizer.getSpatialSettings().spatialMode
  );
  const [activePreset, setActivePreset] = useState(() => audioEqualizer.getActivePreset());
  const [bands, setBands] = useState(() => audioEqualizer.getBandValues());

  useEffect(() => {
    let active = true;
    if (isOpen) {
      queueMicrotask(() => {
        if (!active) return;
        const s = audioEqualizer.getSpatialSettings();
        setIsSpatialEnabled(s.isSpatialEnabled);
        setSpatialMode(s.spatialMode);
        setActivePreset(audioEqualizer.getActivePreset());
        setBands(audioEqualizer.getBandValues());
      });
    }
    return () => {
      active = false;
    };
  }, [isOpen]);

  const [spectrum, setSpectrum] = useState([35, 60, 45, 80, 50, 75, 40]);
  const animFrameRef = useRef(null);

  // Live visualizer spectrum loop
  useEffect(() => {
    if (!isOpen) return;

    const updateBars = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        animFrameRef.current = null;
        return;
      }
      if (isPlaying) {
        // Sample real analyser data or generate harmonic organic bars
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
          // Dynamic pulsating simulation if CORS prevents raw byte read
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
    };
  }, [isOpen, isPlaying]);

  const handleBandChange = (bandId, value) => {
    const num = parseFloat(value);
    setBands((prev) => ({ ...prev, [bandId]: num }));
    audioEqualizer.setBandGain(bandId, num);
    setActivePreset('custom');
  };

  const handleSpatialToggle = () => {
    const next = !isSpatialEnabled;
    setIsSpatialEnabled(next);
    audioEqualizer.toggleSpatial(next);
  };

  const handleModeChange = (mode) => {
    setSpatialMode(mode);
    audioEqualizer.setSpatialMode(mode);
  };

  const handlePresetSelect = (presetKey) => {
    const preset = audioEqualizer.applyPreset(presetKey);
    setActivePreset(preset.id);
    setBands(preset.values);
  };

  const bandConfigs = [
    { id: 'sub', label: '60 Hz', desc: 'Sub Bass' },
    { id: 'bass', label: '230 Hz', desc: 'Bass' },
    { id: 'mid', label: '910 Hz', desc: 'Mids' },
    { id: 'highMid', label: '4 kHz', desc: 'Highs' },
    { id: 'treble', label: '14 kHz', desc: 'Air' },
  ];

  const presetsList = [
    { id: 'visionSpatial', label: 'Immersive 3D' },
    { id: 'bassBoost', label: 'Bass Boost' },
    { id: 'vocal', label: 'Vocal Clarity' },
    { id: 'electronic', label: 'Electronic' },
    { id: 'acoustic', label: 'Acoustic' },
    { id: 'flat', label: 'Flat' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="spatial-audio-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md select-none"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 16 }}
            transition={SHEET_SPRING}
            className="w-full max-w-[380px]"
          >
            <LiquidSurface
              rounded="rounded-3xl"
              className="w-full"
              contentClassName="p-5"
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-[#1ed760]/20 flex items-center justify-center text-[#1ed760] border border-[#1ed760]/30">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-white tracking-tight">
                      Spatial Audio & EQ
                    </h2>
                    <p className="text-[10px] text-white/50 font-semibold">
                      Sound presets & effects
                    </p>
                  </div>
                </div>

                <LiquidGlassButton
                  variant="glass"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full text-white/85 flex items-center justify-center"
                  title="Close"
                  ariaLabel="Close spatial audio"
                >
                  <X className="w-4 h-4" />
                </LiquidGlassButton>
              </div>

              {/* Spatial Audio Toggle & Mode Selector */}
              <div className="mb-4 p-3 rounded-2xl lg-rim bg-white/[0.04]">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white">Spatial Audio</span>
                  </div>

                  {/* Tactile Liquid Glass Capsule Switch */}
                  <LiquidToggle
                    checked={isSpatialEnabled}
                    onChange={handleSpatialToggle}
                    ariaLabel="Toggle Spatial Audio"
                  />
                </div>

                {/* Spatial Mode Pills */}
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
                        variant={isSelected ? 'pill' : 'glass'}
                        disabled={!isSpatialEnabled}
                        onClick={() => handleModeChange(m.id)}
                        className={`py-1.5 px-2 rounded-full text-[11px] font-bold ${
                          isSelected ? 'text-white' : 'text-white/65'
                        }`}
                      >
                        {m.label}
                      </LiquidGlassButton>
                    );
                  })}
                </div>
              </div>

              {/* Live Audio Visualizer Spectrum */}
              <div className="h-8 flex items-end justify-between px-2 mb-3 bg-black/20 rounded-xl py-1">
                {spectrum.map((val, idx) => (
                  <div
                    key={idx}
                    className="w-4 rounded-full bg-gradient-to-t from-[#1ed760] to-emerald-300 transition-all duration-75"
                    style={{
                      height: `${Math.max(15, Math.min(100, val))}%`,
                    }}
                  />
                ))}
              </div>

              {/* 5-Band Sliders */}
              <div className="mb-4">
                <div className="flex items-center justify-between text-[11px] font-bold text-white/50 mb-2">
                  <span>Acoustic Frequency Bands</span>
                  <span>-12dB / +12dB</span>
                </div>

                <div className="flex flex-col gap-2">
                  {bandConfigs.map((band) => (
                    <div key={band.id} className="flex items-center gap-2">
                      <div className="w-14 flex flex-col">
                        <span className="text-[11px] font-bold text-white leading-none">
                          {band.label}
                        </span>
                        <span className="text-[9px] font-medium text-white/40">
                          {band.desc}
                        </span>
                      </div>

                      {/* Morphing Liquid Glass Horizontal Slider */}
                      <LiquidGlassSlider
                        min={-12}
                        max={12}
                        step={0.5}
                        bipolar
                        value={bands[band.id]}
                        onChange={(next) => handleBandChange(band.id, next)}
                        ariaLabel={`${band.label} (${band.desc})`}
                        className="flex-1"
                      />

                      <span className="w-10 text-right text-[11px] font-mono font-bold text-white/80">
                        {bands[band.id] > 0 ? `+${bands[band.id]}` : bands[band.id]}dB
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Presets */}
              <div className="overflow-x-auto scrollbar-none pb-1">
                <div className="flex items-center gap-1.5 w-max">
                  {presetsList.map((p) => {
                    const isSelected = activePreset === p.id;
                    return (
                      <LiquidGlassButton
                        key={p.id}
                        variant={isSelected ? 'emerald' : 'pill'}
                        onClick={() => handlePresetSelect(p.id)}
                        className={`flex-shrink-0 px-3 py-1.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                          isSelected ? 'text-black' : 'text-white/85'
                        }`}
                      >
                        {p.label}
                      </LiquidGlassButton>
                    );
                  })}
                </div>
              </div>
            </LiquidSurface>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default SpatialAudioModal;

