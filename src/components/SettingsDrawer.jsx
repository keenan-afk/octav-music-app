import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Globe,
  Trash2,
  Check,
  ChevronRight,
  Headphones,
  Sliders,
  Sun,
  Moon,
  Monitor,
  MessageSquareQuote,
  AppWindow,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { OctavLogo } from './OctavLogo';
import { LiquidGlassButton } from './LiquidGlassButton';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidToggle } from './LiquidControls';
import { SHEET_SPRING } from '../utils/motionConfig';
import { APP_ICON_VARIANTS } from '../services/appIconService';
import { DEFAULT_ISLAND_CONFIG } from '../services/dynamicIslandConfig';
import {
  isNativeAndroid,
  getOverlayPermissionStatus,
  requestOverlayPermission,
  deleteOfflineAudioNative,
} from '../services/androidNativeService';
import { streamCache } from '../services/musicApi';

const STORAGE_KEY_AUDIO_QUALITY = 'octav_audio_quality';

/**
 * Dedicated Settings Drawer (Separated cleanly from Account / ProfileDrawer)
 * Holds Audio Quality, Smooth Crossfade, Equalizer, Dynamic Island (In-App + Android System Overlay),
 * Theme Mode (Dark/Light/System), App Icon Switcher, Region, and Cache Reset.
 */
export function SettingsDrawer({
  isOpen,
  onClose,
  region = 'ID',
  onToggleRegion,
  onShowToast,
  onResetLibrary,
  crossfadeDuration = 0,
  onSetCrossfadeDuration,
  onOpenEQ,
  themeMode = 'dark',
  onChangeThemeMode,
  islandConfig = DEFAULT_ISLAND_CONFIG,
  onUpdateIslandConfig,
  appIconId = 'obsidian',
  onChangeAppIcon,
}) {
  const [audioQuality, setAudioQuality] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_AUDIO_QUALITY);
      if (stored === 'Data Saver' || stored?.includes('96kbps')) return 'Data Saver';
      if (stored === 'Normal' || stored?.includes('Lossless')) return 'Normal';
      return 'High';
    } catch {
      return 'High';
    }
  });

  const [activeSubView, setActiveSubView] = useState('main'); // 'main' | 'quality' | 'island'
  const [overlayPerm, setOverlayPerm] = useState({ supported: false, granted: false });

  const refreshOverlayStatus = useCallback(async () => {
    const status = await getOverlayPermissionStatus();
    setOverlayPerm(status);
  }, []);

  useEffect(() => {
    if (isOpen) {
      queueMicrotask(() => {
        setActiveSubView('main');
        refreshOverlayStatus();
      });
    }
  }, [isOpen, refreshOverlayStatus]);

  useEffect(() => {
    if (!isOpen || !isNativeAndroid()) return undefined;
    const onFocus = () => refreshOverlayStatus();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [isOpen, refreshOverlayStatus]);

  const handleSelectQuality = (quality) => {
    setAudioQuality(quality);
    try {
      localStorage.setItem(STORAGE_KEY_AUDIO_QUALITY, quality);
    } catch {}
    onShowToast?.(`Audio quality set to ${quality}`);
  };

  const handleClearAudioCache = async () => {
    try {
      streamCache.clear();
      localStorage.removeItem('octav_downloaded_playlists');
      if (typeof caches !== 'undefined') {
        await caches.delete('octav-offline-audio-v1');
      }
      await deleteOfflineAudioNative('');
      onShowToast?.('Audio & offline cache cleared (playlists preserved)');
    } catch {
      onShowToast?.('Could not clear audio cache');
    }
  };

  const handleClearCache = async () => {
    if (
      window.confirm(
        'Reset ALL local playlists, liked tracks, listening stats, and cached audio?'
      )
    ) {
      try {
        streamCache.clear();
        if (typeof caches !== 'undefined') {
          await caches.delete('octav-offline-audio-v1');
        }
        await deleteOfflineAudioNative('');
        [
          'octav_custom_playlists',
          'octav_liked_tracks',
          'octav_recent_tracks',
          'octav_downloaded_playlists',
          'octav_region',
          'octav_user_name',
          'octav_audio_quality',
          'octav_audio_eq_curve',
          'octav_audio_eq_preset',
          'octav_listening_stats',
          'octav_lyrics_offsets',
          'spotify_liquid_custom_playlists',
          'spotify_liquid_liked_tracks',
          'spotify_liquid_recent_tracks',
          'spotify_liquid_region',
        ].forEach((k) => localStorage.removeItem(k));
      } catch {}
      onShowToast?.('All local data and cache reset');
      onResetLibrary?.();
      onClose();
      setTimeout(() => window.location.reload(), 400);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="settings-drawer-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="absolute inset-0 z-50 flex justify-end pointer-events-auto select-none overflow-hidden"
        >
          {/* Dimmed backdrop */}
          <div
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm -z-10 cursor-pointer"
          />

          {/* Right Slide Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SHEET_SPRING}
            className="octav-theme-scope relative z-10 w-[86%] max-w-[345px] h-full flex flex-col overflow-hidden liquid-glass-dock border-l border-white/[0.12]"
          >
            {/* Header */}
            <div
              className="p-5 pb-3.5 border-b border-white/[0.08] flex items-center justify-between"
              style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}
            >
              <div>
                <h2 className="text-lg font-black text-white tracking-tight">Settings</h2>
                <p className="text-[11px] text-white/50 font-medium">
                  Audio, Dynamic Island, Theme & App Icon
                </p>
              </div>
              <LiquidGlassButton
                variant="glass"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/80"
                title="Close settings"
                ariaLabel="Close settings"
              >
                <X className="w-4 h-4" />
              </LiquidGlassButton>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto scrollbar-none p-4 flex flex-col justify-between gap-3">
              {activeSubView === 'main' && (
                <div className="flex flex-col gap-2.5">
                  {/* 1. Audio & Equalizer */}
                  <button
                    onClick={() => {
                      onClose?.();
                      onOpenEQ?.();
                    }}
                    className="w-full p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.08] flex items-center justify-between transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80 group-hover:text-[#1ed760] transition-colors">
                        <Sliders className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white block">Audio & Equalizer</span>
                        <span className="text-[11px] text-white/50 font-medium">
                          Spatial 3D stage, presets & 5-band EQ
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-white/40" />
                  </button>

                  {/* 2. Audio Quality */}
                  <button
                    onClick={() => setActiveSubView('quality')}
                    className="w-full p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.08] flex items-center justify-between transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80 group-hover:text-[#1ed760] transition-colors">
                        <Headphones className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white block">Audio Quality</span>
                        <span className="text-[11px] text-[#1ed760] font-semibold">{audioQuality}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-white/40" />
                  </button>

                  {/* 3. Smooth Crossfade */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80">
                        <Sliders className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white block">Smooth Crossfade</span>
                        <span className="text-[10px] text-white/50">
                          {crossfadeDuration === 0 ? 'Disabled' : `${crossfadeDuration}s transition`}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                      {[0, 2, 4, 6].map((sec) => {
                        const active = crossfadeDuration === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => {
                              onSetCrossfadeDuration?.(sec);
                              onShowToast?.(sec === 0 ? 'Crossfade turned off' : `Crossfade set to ${sec}s`);
                            }}
                            className={`py-1.5 rounded-xl text-xs font-bold border transition-transform active:scale-95 cursor-pointer ${
                              active
                                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                                : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                            }`}
                          >
                            {sec === 0 ? 'Off' : `${sec}s`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. Dynamic Island (In-App + Outside-App Android System Overlay) */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80 flex-shrink-0">
                          <MessageSquareQuote className="w-4 h-4 text-[#1ed760]" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white block truncate">
                            Dynamic Island
                          </span>
                          <span className="text-[10px] text-white/50 block truncate">
                            {islandConfig.outsideApp
                              ? 'In-App & Outside App overlay'
                              : 'In-App floating lyrics pill'}
                          </span>
                        </div>
                      </div>
                      <LiquidToggle
                        checked={Boolean(islandConfig.enabled)}
                        onChange={(next) => {
                          onUpdateIslandConfig?.({ enabled: next });
                          onShowToast?.(next ? 'Dynamic Island enabled' : 'Dynamic Island hidden');
                        }}
                        ariaLabel="Toggle Dynamic Island"
                      />
                    </div>

                    {overlayPerm.supported && (
                      <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Layers className="w-3.5 h-3.5 text-[#1ed760] flex-shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[11px] font-bold text-white block truncate">
                              Display Outside App
                            </span>
                            <span className="text-[10px] text-white/50 block truncate">
                              {overlayPerm.granted
                                ? 'Overlay permission active'
                                : 'Tap Allow to show over other apps'}
                            </span>
                          </div>
                        </div>
                        {overlayPerm.granted ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#1ed760]/15 text-[#1ed760] text-[10px] font-bold flex items-center gap-1 flex-shrink-0">
                            <ShieldCheck className="w-3 h-3" />
                            Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => requestOverlayPermission()}
                            className="px-2.5 py-1 rounded-full bg-[#1ed760] text-black text-[10px] font-extrabold flex-shrink-0 cursor-pointer"
                          >
                            Allow
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveSubView('island')}
                      className="w-full py-1.5 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.06] flex items-center justify-between text-[11px] font-bold text-white/85 transition-colors cursor-pointer"
                    >
                      <span>All Dynamic Island settings</span>
                      <ChevronRight className="w-3.5 h-3.5 text-white/50" />
                    </button>
                  </div>

                  {/* 5. Theme (Dark / Light / System) */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80">
                        {themeMode === 'light' ? (
                          <Sun className="w-3.5 h-3.5 text-amber-400" />
                        ) : themeMode === 'system' ? (
                          <Monitor className="w-3.5 h-3.5 text-[#1ed760]" />
                        ) : (
                          <Moon className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white block">Theme</span>
                        <span className="text-[10px] text-white/50">Dark, Light or System appearance</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                      {[
                        { id: 'dark', label: 'Dark', Icon: Moon },
                        { id: 'light', label: 'Light', Icon: Sun },
                        { id: 'system', label: 'System', Icon: Monitor },
                      ].map((opt) => {
                        const active = themeMode === opt.id;
                        const ModeIcon = opt.Icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              onChangeThemeMode?.(opt.id);
                              onShowToast?.(`Theme: ${opt.label}`);
                            }}
                            className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-transform active:scale-95 cursor-pointer ${
                              active
                                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                                : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                            }`}
                          >
                            <ModeIcon className="w-3 h-3" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 6. App Icon Switcher */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80">
                        <AppWindow className="w-3.5 h-3.5 text-[#1ed760]" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white block">App Icon</span>
                        <span className="text-[10px] text-white/50">Launcher & PWA icon style</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                      {APP_ICON_VARIANTS.map((variant) => {
                        const selected = appIconId === variant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => {
                              onChangeAppIcon?.(variant.id);
                              onShowToast?.(`App Icon: ${variant.name}`);
                            }}
                            className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                              selected
                                ? 'bg-[#1ed760]/15 border-[#1ed760]'
                                : 'bg-white/5 border-white/10 hover:bg-white/10'
                            }`}
                            title={`${variant.name} (${variant.subtitle})`}
                          >
                            <OctavLogo size={28} variantId={variant.id} badge={true} />
                            <span className="text-[9px] font-bold text-white/85 truncate max-w-full">
                              {variant.name.split(' ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 7. Region & Catalog Switcher */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white block">Region & Catalog</span>
                        <span className="text-[11px] text-white/50 font-medium">
                          {region === 'ID' ? 'Indonesia (ID)' : 'Global (US)'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onToggleRegion}
                      className="px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-extrabold text-[#1ed760] border border-white/[0.1] active:scale-95 transition-all cursor-pointer"
                    >
                      Switch
                    </button>
                  </div>

                  {/* 8. Clear Audio Cache (Safe, keeps library) & Destructive Reset */}
                  <button
                    type="button"
                    onClick={handleClearAudioCache}
                    className="w-full p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] flex items-center gap-3 text-left transition-colors cursor-pointer group mt-1"
                  >
                    <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80">
                      <Trash2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block">Clear Audio Cache</span>
                      <span className="text-[10px] text-white/50 font-medium">
                        Free offline downloads & stream URLs (keeps playlists)
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="w-full p-3 rounded-2xl hover:bg-red-500/10 border border-transparent hover:border-red-500/20 flex items-center gap-3 text-left transition-colors cursor-pointer group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center text-red-400">
                      <Trash2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-red-400 block">Reset Library & App Data</span>
                      <span className="text-[10px] text-red-400/60 font-medium">
                        Erase all local playlists, likes & settings
                      </span>
                    </div>
                  </button>
                </div>
              )}

              {/* SUB-VIEW: Dynamic Island Settings */}
              {activeSubView === 'island' && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setActiveSubView('main')}
                      className="p-1 text-white/60 hover:text-white cursor-pointer"
                      aria-label="Back to settings"
                    >
                      <ChevronRight className="w-4 h-4 rotate-180" />
                    </button>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                      Dynamic Island Settings
                    </h3>
                  </div>

                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-white block">Show Dynamic Island</span>
                        <span className="text-[10px] text-white/50">Floating lyrics pill inside app</span>
                      </div>
                      <LiquidToggle
                        checked={Boolean(islandConfig.enabled)}
                        onChange={(v) => onUpdateIslandConfig?.({ enabled: v })}
                        ariaLabel="Show Dynamic Island"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-white block">Show Outside App (Android)</span>
                        <span className="text-[10px] text-white/50">Keep floating pill over other apps</span>
                      </div>
                      <LiquidToggle
                        checked={Boolean(islandConfig.outsideApp)}
                        onChange={async (v) => {
                          onUpdateIslandConfig?.({ outsideApp: v });
                          if (v && overlayPerm.supported && !overlayPerm.granted) {
                            await requestOverlayPermission();
                          }
                        }}
                        ariaLabel="Show Outside App"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-white block">Fit to front camera</span>
                        <span className="text-[10px] text-white/50">Wrap lyrics around camera cutout</span>
                      </div>
                      <LiquidToggle
                        checked={Boolean(islandConfig.fitCamera)}
                        onChange={(v) => onUpdateIslandConfig?.({ fitCamera: v })}
                        ariaLabel="Fit to front camera"
                      />
                    </div>

                    {islandConfig.fitCamera && (
                      <div className="pt-1">
                        <div className="flex justify-between text-[11px] font-semibold text-white/75">
                          <span>Camera gap width</span>
                          <span className="font-mono">{islandConfig.cameraGap}px</span>
                        </div>
                        <LiquidGlassSlider
                          min={16}
                          max={52}
                          step={2}
                          value={islandConfig.cameraGap}
                          onChange={(v) => onUpdateIslandConfig?.({ cameraGap: Number(v) })}
                          ariaLabel="Camera gap width"
                        />
                      </div>
                    )}
                  </div>

                  {/* Pill Style & Content */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2.5">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white/50 block mb-1.5">
                        Pill Style
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'oled', label: 'OLED' },
                          { id: 'smoked', label: 'Smoked' },
                          { id: 'frosted', label: 'Frosted' },
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onUpdateIslandConfig?.({ style: s.id })}
                            className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                              islandConfig.style === s.id
                                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                                : 'bg-white/5 text-white/75 border-white/10'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white/50 block mb-1.5">
                        Pill Content
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'cover_lyric', label: 'Cover+Lyric' },
                          { id: 'cover_eq', label: 'Cover+Wave' },
                          { id: 'lyric_only', label: 'Lyric Only' },
                        ].map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onUpdateIslandConfig?.({ content: c.id })}
                            className={`py-1.5 rounded-xl text-[10px] font-bold border cursor-pointer ${
                              islandConfig.content === c.id
                                ? 'bg-[#1ed760] text-black border-[#1ed760]'
                                : 'bg-white/5 text-white/75 border-white/10'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Detail Toggles */}
                  <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2.5">
                    {[
                      { key: 'spinCover', label: 'Spinning cover' },
                      { key: 'showGlow', label: 'Cover glow' },
                      { key: 'blurOtherLines', label: 'Blur other lines' },
                      { key: 'showProgress', label: 'Show progress bar' },
                      { key: 'autoClose', label: 'Auto-close expanded card' },
                    ].map((opt) => (
                      <div key={opt.key} className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white/85">{opt.label}</span>
                        <LiquidToggle
                          checked={Boolean(islandConfig[opt.key])}
                          onChange={(v) => onUpdateIslandConfig?.({ [opt.key]: v })}
                          ariaLabel={opt.label}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUB-VIEW: Audio Quality */}
              {activeSubView === 'quality' && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 pb-2 mb-1 border-b border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setActiveSubView('main')}
                      className="p-1 text-white/60 hover:text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4 rotate-180" />
                    </button>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                      Audio Quality
                    </h3>
                  </div>

                  {[
                    { label: 'High', desc: 'Clear audio streaming' },
                    { label: 'Normal', desc: 'Standard streaming quality' },
                    { label: 'Data Saver', desc: 'Optimized for slower connections' },
                  ].map((opt) => {
                    const isSelected = audioQuality === opt.label;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => handleSelectQuality(opt.label)}
                        className={`w-full p-3 rounded-2xl flex items-center justify-between text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-white/[0.1] border border-[#1ed760]/40'
                            : 'hover:bg-white/[0.05] border border-transparent'
                        }`}
                      >
                        <div>
                          <span
                            className={`text-xs font-bold block ${
                              isSelected ? 'text-[#1ed760]' : 'text-white'
                            }`}
                          >
                            {opt.label}
                          </span>
                          <span className="text-[10px] text-white/40">{opt.desc}</span>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-[#1ed760]" />}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-4 pb-2 mt-auto border-t border-white/[0.06] flex flex-col items-center justify-center gap-1.5 opacity-60">
                <OctavLogo size={18} variantId={appIconId} badge={true} showWordmark={true} />
                <p className="text-[10px] font-semibold text-white/50 tracking-wider">
                  Copyright © 2026 Octav • Designed &amp; Engineered by Keenan
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default SettingsDrawer;
