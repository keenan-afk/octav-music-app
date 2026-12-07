import React, { useState, useEffect } from 'react';
import {
  X,
  Heart,
  ListMusic,
  Globe,
  Clock,
  Trash2,
  Check,
  ChevronRight,
  Sparkles,
  Edit2,
  Headphones,
  Sliders,
  LogOut,
  LogIn,
  Camera,
  Sun,
  Moon,
  Monitor,
  MessageSquareQuote,
  AppWindow,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SmartArtwork } from './SmartArtwork';
import { OctavLogo } from './OctavLogo';
import { AvatarUploadModal } from './AvatarUploadModal';
import { StatsModal } from './StatsModal';
import { LiquidGlassButton } from './LiquidGlassButton';
import { LiquidGlassSlider } from './LiquidGlassSlider';
import { LiquidToggle } from './LiquidControls';
import { SHEET_SPRING } from '../utils/motionConfig';
import { useAuth } from '../context/useAuth';
import { APP_ICON_VARIANTS } from '../services/appIconService';
import { DEFAULT_ISLAND_CONFIG } from '../services/dynamicIslandConfig';

const STORAGE_KEY_USER_NAME = 'octav_user_name';
const STORAGE_KEY_AUDIO_QUALITY = 'octav_audio_quality';

export function ProfileDrawer({
  isOpen,
  onClose,
  likedTracksCount = 0,
  playlistsCount = 0,
  region = 'ID',
  onToggleRegion,
  recentlyPlayed = [],
  onSelectTrack,
  onShowToast,
  onResetLibrary,
  crossfadeDuration = 0,
  onSetCrossfadeDuration,
  onOpenEQ,
  onOpenRecap,
  themeMode = 'dark',
  onChangeThemeMode,
  islandConfig = DEFAULT_ISLAND_CONFIG,
  onUpdateIslandConfig,
  appIconId = 'obsidian',
  onChangeAppIcon,
}) {
  const { user, isAuthenticated, signOut, openAuthModal, updateProfile, effectiveAvatar } = useAuth();

  const [userName, setUserName] = useState(() => {
    return user?.displayName || localStorage.getItem(STORAGE_KEY_USER_NAME) || 'Guest Listener';
  });

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [imgError, setImgError] = useState(false);

  const getInitials = (name) => {
    if (!name) return 'O';
    const clean = name.trim().replace(/^@/, '');
    const parts = clean.split(/[\s_.-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

  // Sync displayName when user changes
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (user?.displayName) {
        setUserName(user.displayName);
        setNameInput(user.displayName);
      } else {
        setUserName('Guest Listener');
        setNameInput('Guest Listener');
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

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

  const [activeSubView, setActiveSubView] = useState('main'); // 'main' | 'history' | 'quality'

  useEffect(() => {
    if (isOpen) {
      queueMicrotask(() => setActiveSubView('main'));
    }
  }, [isOpen]);

  const handleSaveName = (e) => {
    e?.preventDefault();
    const trimmed = nameInput.trim() || 'Listener';
    setUserName(trimmed);
    setIsEditingName(false);

    if (user) {
      updateProfile({ displayName: trimmed });
    } else {
      try {
        localStorage.setItem(STORAGE_KEY_USER_NAME, trimmed);
      } catch {}
    }
    onShowToast?.(`Name updated to "${trimmed}"`);
  };

  const handleSelectQuality = (quality) => {
    setAudioQuality(quality);
    try {
      localStorage.setItem(STORAGE_KEY_AUDIO_QUALITY, quality);
    } catch {}
    onShowToast?.(`Audio quality set to ${quality}`);
  };

  const handleClearCache = () => {
    if (
      window.confirm(
        'Are you sure you want to reset all saved playlists, liked tracks, and audio cache?'
      )
    ) {
      try {
        ['octav_custom_playlists', 'octav_liked_tracks', 'octav_recent_tracks', 'octav_region',
         'octav_user_name', 'octav_audio_quality', 'octav_audio_eq_curve', 'octav_audio_eq_preset',
         'octav_listening_stats',
         'spotify_liquid_custom_playlists', 'spotify_liquid_liked_tracks', 'spotify_liquid_recent_tracks', 'spotify_liquid_region'
        ].forEach((k) => localStorage.removeItem(k));
      } catch {}
      onShowToast?.('Library and cache reset successfully');
      onResetLibrary?.();
      onClose();
      setTimeout(() => window.location.reload(), 400);
    }
  };

  const currentAvatar =
    user?.avatar ||
    effectiveAvatar ||
    (typeof localStorage !== 'undefined' && localStorage.getItem('octav_guest_avatar')) ||
    '';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="profile-drawer-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="absolute inset-0 z-50 flex pointer-events-auto select-none overflow-hidden"
        >
          {/* Dimmed backdrop */}
          <div
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm -z-10 cursor-pointer"
          />

          {/* Drawer Panel: w-[84%] max-w-[330px] */}
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={SHEET_SPRING}
            className="octav-theme-scope relative z-10 w-[84%] max-w-[330px] h-full flex flex-col overflow-hidden liquid-glass-dock border-r border-white/[0.12]"
          >
            {/* Top Drawer Header with User Avatar & Brand */}
            <div className="p-5 pb-4 border-b border-white/[0.08]" style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}>
              {/* Top Brand & Close Bar */}
              <div className="flex items-center justify-between mb-4">
                <OctavLogo size={20} variantId={appIconId} badge={true} showWordmark={true} />
                <LiquidGlassButton
                  variant="glass"
                  onClick={onClose}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white/80"
                  title="Close drawer"
                  ariaLabel="Close profile drawer"
                >
                  <X className="w-4 h-4" />
                </LiquidGlassButton>
              </div>

          <div className="flex items-start justify-between mb-3.5">
            {/* User Profile Avatar with Presence Ring & Camera Edit Overlay */}
            <div
              onClick={() => setIsAvatarModalOpen(true)}
              className="relative w-14 h-14 rounded-full overflow-hidden p-0.5 border border-white/20 shadow-lg cursor-pointer group active:scale-95 transition-transform"
              title="Change profile picture"
            >
              <div
                className={`absolute inset-0 rounded-full ${
                  isAuthenticated
                    ? 'bg-gradient-to-tr from-[#1ed760] via-emerald-400 to-teal-300 opacity-90'
                    : 'bg-white/20'
                }`}
              />
              {currentAvatar && !imgError ? (
                <img
                  src={currentAvatar}
                  alt={userName}
                  onError={() => setImgError(true)}
                  className="relative z-10 w-full h-full object-cover rounded-full border-2 border-[#050507]"
                />
              ) : (
                <div className="relative z-10 w-full h-full flex items-center justify-center rounded-full bg-gradient-to-br from-[#1ed760] to-emerald-700 text-black font-black text-sm tracking-tight border-2 border-[#050507]">
                  {getInitials(userName)}
                </div>
              )}

              {/* Hover / Tap Camera Overlay Badge */}
              <div className="absolute inset-0 z-30 rounded-full bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                <Camera className="w-4 h-4 text-white drop-shadow" />
              </div>

              <span
                className={`absolute bottom-0 right-0 z-30 w-3 h-3 border-2 border-[#050507] rounded-full ${
                  isAuthenticated ? 'bg-[#1ed760]' : 'bg-white/40'
                }`}
              />
            </div>
          </div>

          {/* User Name & Status */}
          {isEditingName ? (
            <form onSubmit={handleSaveName} className="flex items-center gap-2 mb-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                autoFocus
                maxLength={30}
                className="w-full px-2.5 py-1 rounded-lg bg-white/[0.1] border border-[#1ed760]/60 text-sm font-bold text-white outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-[#1ed760] text-black text-xs font-black"
              >
                Save
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-base font-black text-white tracking-tight truncate">
                  {userName}
                </h2>
                <button
                  onClick={() => {
                    setNameInput(userName);
                    setIsEditingName(true);
                  }}
                  className="p-1 text-white/40 hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Edit display name"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* User handle or Guest mode caption */}
          <div className="text-xs text-white/50 mb-2 truncate">
            {isAuthenticated ? (
              <span>@{user?.username} • {user?.email}</span>
            ) : (
              <span>Local session • Sign in to sync across devices</span>
            )}
          </div>

          {/* Profile Stats Badges */}
          <div className="flex items-center gap-3 text-xs text-white/60 font-semibold mt-1">
            <div className="flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 text-[#1ed760] fill-[#1ed760]" />
              <span>{likedTracksCount} Liked</span>
            </div>
            <span>•</span>
            <div className="flex items-center gap-1">
              <ListMusic className="w-3.5 h-3.5 text-white/70" />
              <span>{playlistsCount} Playlists</span>
            </div>
          </div>
        </div>

        {/* Drawer Body Views */}
        <div className="flex-1 overflow-y-auto scrollbar-none p-4 flex flex-col justify-between">
          {activeSubView === 'main' && (
            <div className="flex flex-col gap-2">
              {/* Unauthenticated Guest Sync Banner Card */}
              {!isAuthenticated && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1ed760]/15 via-emerald-500/10 to-transparent border border-[#1ed760]/30 flex flex-col gap-2 mb-1 shadow-lg">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#1ed760]" />
                    <span className="text-xs font-bold text-white">Save Your Music Library</span>
                  </div>
                  <p className="text-[11px] text-white/60 leading-tight">
                    Sign in or create an account to back up your liked tracks, playlists, and artists.
                  </p>
                  <button
                    onClick={() => {
                      onClose();
                      openAuthModal('signin');
                    }}
                    className="py-2 px-3 rounded-xl bg-[#1ed760] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-[0_4px_12px_rgba(30,215,96,0.3)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer mt-0.5"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In / Create Account</span>
                  </button>
                </div>
              )}

              {/* Octav Monthly Recap & Yearly Wrapped Card */}
              <button
                type="button"
                id="btn-octav-rewind"
                onClick={() => {
                  if (onOpenRecap) {
                    onClose?.();
                    onOpenRecap();
                  } else {
                    setIsStatsModalOpen(true);
                  }
                }}
                className="w-full text-left p-3.5 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-white/[0.04] to-transparent border border-emerald-500/30 flex items-center justify-between cursor-pointer hover:border-[#1ed760]/60 active:scale-[0.99] transition-all group shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#1ed760]/20 border border-[#1ed760]/30 flex items-center justify-center text-[#1ed760] group-hover:scale-105 transition-transform">
                    <Sparkles className="w-4 h-4 fill-current" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-white group-hover:text-[#1ed760] transition-colors">
                        Octav Recap & Wrapped
                      </span>
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md bg-[#1ed760]/20 text-[#1ed760]">
                        Event
                      </span>
                    </div>
                    <span className="text-[10px] text-white/50">Rangkuman bulanan & tahunan musikmu</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-white/40 group-hover:text-white transition-colors" />
              </button>

              {/* 1. Region & Catalog Switcher */}
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">Region & Catalog</span>
                    <span className="text-[11px] text-white/50 font-medium">
                      {region === 'ID' ? '🇮🇩 Indonesia (ID)' : '🌐 Global (US)'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={onToggleRegion}
                  className="px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-extrabold text-[#1ed760] border border-white/[0.1] active:scale-95 transition-all cursor-pointer"
                >
                  Switch
                </button>
              </div>

              {/* 2. Audio Quality Preference */}
              <button
                onClick={() => setActiveSubView('quality')}
                className="w-full p-3 rounded-2xl hover:bg-white/[0.06] flex items-center justify-between transition-colors text-left cursor-pointer group"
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

              {/* 3. Smooth Track Crossfade */}
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
                <div className="flex items-center justify-between">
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
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {[0, 2, 4, 6].map((sec) => {
                    const active = crossfadeDuration === sec;
                    return (
                      <button
                        key={sec}
                        onClick={() => {
                          onSetCrossfadeDuration?.(sec);
                          onShowToast?.(sec === 0 ? 'Crossfade turned off' : `Crossfade set to ${sec}s`);
                        }}
                        className={`py-1.5 rounded-xl text-xs font-bold border transition-all ${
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

              {/* Appearance Theme Mode (Dark / Light / System) */}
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
                        className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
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

              {/* Dynamic Island Live Lyrics (Toggle + All Dynamic Island Settings) */}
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
                        {islandConfig.fitCamera ? 'Camera cutout • Live lyrics' : 'Floating pill • Live lyrics'}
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

                <button
                  type="button"
                  onClick={() => setActiveSubView('island')}
                  className="w-full py-1.5 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.06] flex items-center justify-between text-[11px] font-bold text-white/85 transition-colors cursor-pointer"
                >
                  <span>All Dynamic Island settings</span>
                  <ChevronRight className="w-3.5 h-3.5 text-white/50" />
                </button>
              </div>

              {/* App Icon Switcher (PWA + Capacitor APK Ready) */}
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80">
                      <AppWindow className="w-3.5 h-3.5 text-[#1ed760]" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block">App Icon</span>
                      <span className="text-[10px] text-white/50">Home & PWA icon style</span>
                    </div>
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

              {/* Unified Audio & Equalizer */}
              <button
                onClick={() => {
                  onClose?.();
                  onOpenEQ?.();
                }}
                className="w-full p-3 rounded-2xl hover:bg-white/[0.06] flex items-center justify-between transition-colors text-left cursor-pointer group"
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

              {/* 4. Listening History / Recently Played */}
              <button
                onClick={() => setActiveSubView('history')}
                className="w-full p-3 rounded-2xl hover:bg-white/[0.06] flex items-center justify-between transition-colors text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80 group-hover:text-[#1ed760] transition-colors">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">Listening History</span>
                    <span className="text-[11px] text-white/50 font-medium">
                      {recentlyPlayed.length} songs this session
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-white/40" />
              </button>

              {/* 5. Reset / Clear Cache */}
              <button
                onClick={handleClearCache}
                className="w-full p-3 rounded-2xl hover:bg-red-500/10 border border-transparent hover:border-red-500/20 flex items-center gap-3 text-left transition-colors cursor-pointer group mt-1"
              >
                <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center text-red-400">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-red-400 block">Clear Cache & Reset</span>
                  <span className="text-[10px] text-red-400/60 font-medium">
                    Clear cached audio & reset app state
                  </span>
                </div>
              </button>

              {/* 6. Sign Out Button (When Logged In) */}
              {isAuthenticated && (
                <button
                  onClick={() => {
                    signOut();
                    onShowToast?.('Signed out. Switched back to guest mode.');
                  }}
                  className="w-full p-3 rounded-2xl bg-white/[0.04] hover:bg-red-500/15 border border-white/[0.08] hover:border-red-500/30 flex items-center gap-3 text-left transition-colors cursor-pointer group mt-1"
                >
                  <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center text-red-400">
                    <LogOut className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white group-hover:text-red-400 block transition-colors">
                      Sign Out
                    </span>
                    <span className="text-[10px] text-white/40">Switch back to Guest session</span>
                  </div>
                </button>
              )}
            </div>
          )}

          {/* SUB-VIEW: All Dynamic Island Settings (Auvalys-inspired) */}
          {activeSubView === 'island' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 pb-2 border-b border-white/[0.06]">
                <button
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
                    <span className="text-[10px] text-white/50">Visible across app tabs</span>
                  </div>
                  <LiquidToggle
                    checked={Boolean(islandConfig.enabled)}
                    onChange={(v) => onUpdateIslandConfig?.({ enabled: v })}
                    ariaLabel="Show Dynamic Island"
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

              {/* Island Style & Content */}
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

          {/* SUB-VIEW: Audio Quality Preferences */}
          {activeSubView === 'quality' && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 pb-2 mb-1 border-b border-white/[0.06]">
                <button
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

          {/* SUB-VIEW: Listening History */}
          {activeSubView === 'history' && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 pb-2 mb-1 border-b border-white/[0.06]">
                <button
                  onClick={() => setActiveSubView('main')}
                  className="p-1 text-white/60 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4 rotate-180" />
                </button>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                  Listening History
                </h3>
              </div>

              <div className="flex flex-col gap-1.5 max-h-[360px] overflow-y-auto scrollbar-none pr-1">
                {recentlyPlayed.length === 0 ? (
                  <p className="text-xs text-white/40 py-8 text-center">No songs played yet.</p>
                ) : (
                  recentlyPlayed.map((track, idx) => (
                    <div
                      key={`${track.id}-${idx}`}
                      onClick={() => {
                        onSelectTrack?.(track, recentlyPlayed);
                        onClose();
                      }}
                      className="p-2 rounded-xl hover:bg-white/[0.06] active:scale-[0.99] flex items-center gap-2.5 cursor-pointer transition-all"
                    >
                      <SmartArtwork
                        src={track.cover}
                        title={track.title}
                        artist={track.artist}
                        className="w-10 h-10 rounded-lg object-cover flex-shrink-0 border border-white/[0.08]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">{track.title}</p>
                        <p className="text-[10px] text-white/50 truncate">{track.artist}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Subtle Octav Brand Mark & Copyright by Keenan */}
          <div className="pt-4 pb-2 mt-auto border-t border-white/[0.06] flex flex-col items-center justify-center gap-1.5 opacity-60 hover:opacity-90 transition-opacity">
            <OctavLogo size={18} variantId={appIconId} badge={true} showWordmark={true} />
            <p className="text-[10px] font-semibold text-white/50 tracking-wider">
              Copyright © 2026 Octav • Designed & Engineered by Keenan
            </p>
          </div>
        </div>
          </motion.div>

          {/* Change Profile Picture Modal */}
          <AvatarUploadModal
            isOpen={isAvatarModalOpen}
            onClose={() => setIsAvatarModalOpen(false)}
            currentAvatar={currentAvatar}
            onSaveAvatar={(newAvatarUrl) => {
              setImgError(false);
              updateProfile({ avatar: newAvatarUrl });
            }}
            onShowToast={onShowToast}
          />

          {/* Octav Rewind Listening Stats & Story Card Modal */}
          <StatsModal
            isOpen={isStatsModalOpen}
            onClose={() => setIsStatsModalOpen(false)}
            onShowToast={onShowToast}
            onSelectTrack={(track) => {
              onSelectTrack?.(track);
              setIsStatsModalOpen(false);
              onClose();
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default ProfileDrawer;
