import React, { useState, useEffect } from 'react';
import {
  X,
  Heart,
  ListMusic,
  Clock,
  ChevronRight,
  Sparkles,
  Edit2,
  Settings,
  LogOut,
  LogIn,
  Camera,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SmartArtwork } from './SmartArtwork';
import { OctavLogo } from './OctavLogo';
import { AvatarUploadModal } from './AvatarUploadModal';
import { StatsModal } from './StatsModal';
import { LiquidGlassButton } from './LiquidGlassButton';
import { SHEET_SPRING } from '../utils/motionConfig';
import { useAuth } from '../context/useAuth';

const STORAGE_KEY_USER_NAME = 'octav_user_name';

/**
 * Account & Profile Drawer (Left Avatar next to "All")
 * Focused strictly on Account identity, Auth, Cloud sync, Stats/Recap, and Listening History.
 */
export function ProfileDrawer({
  isOpen,
  onClose,
  likedTracksCount = 0,
  playlistsCount = 0,
  recentlyPlayed = [],
  onSelectTrack,
  onShowToast,
  onOpenRecap,
  onOpenSettings,
  appIconId = 'obsidian',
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
  const [activeSubView, setActiveSubView] = useState('main'); // 'main' | 'history'

  const getInitials = (name) => {
    if (!name) return 'O';
    const clean = name.trim().replace(/^@/, '');
    const parts = clean.split(/[\s_.-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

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

          {/* Account Drawer Panel */}
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={SHEET_SPRING}
            className="octav-theme-scope relative z-10 w-[84%] max-w-[330px] h-full flex flex-col overflow-hidden liquid-glass-dock border-r border-white/[0.12]"
          >
            {/* Header */}
            <div
              className="p-5 pb-4 border-b border-white/[0.08]"
              style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-extrabold uppercase tracking-widest text-white/60">
                  Account
                </span>
                <LiquidGlassButton
                  variant="glass"
                  onClick={onClose}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white/80"
                  title="Close account drawer"
                  ariaLabel="Close account drawer"
                >
                  <X className="w-4 h-4" />
                </LiquidGlassButton>
              </div>

              <div className="flex items-start justify-between mb-3.5">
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
                      type="button"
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

              <div className="text-xs text-white/50 mb-2 truncate">
                {isAuthenticated ? (
                  <span>
                    @{user?.username} • {user?.email}
                  </span>
                ) : (
                  <span>Local session • Sign in to sync across devices</span>
                )}
              </div>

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

            {/* Body */}
            <div className="flex-1 overflow-y-auto scrollbar-none p-4 flex flex-col justify-between">
              {activeSubView === 'main' && (
                <div className="flex flex-col gap-2.5">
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
                        type="button"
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

                  {/* Octav Recap & Listening Stats */}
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
                        <span className="text-xs font-black text-white group-hover:text-[#1ed760] transition-colors block">
                          Octav Recap &amp; Wrapped
                        </span>
                        <span className="text-[10px] text-white/50">
                          Rangkuman bulanan &amp; tahunan musikmu
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-white/40 group-hover:text-white transition-colors" />
                  </button>

                  {/* Listening History */}
                  <button
                    type="button"
                    onClick={() => setActiveSubView('history')}
                    className="w-full p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.08] flex items-center justify-between transition-colors text-left cursor-pointer group"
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

                  {/* Link to Separate Settings View */}
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose?.();
                        onOpenSettings();
                      }}
                      className="w-full p-3 rounded-2xl bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.08] flex items-center justify-between transition-colors text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center text-white/80 group-hover:text-[#1ed760] transition-colors">
                          <Settings className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-white block">App Settings</span>
                          <span className="text-[11px] text-white/50 font-medium">
                            EQ, Crossfade, Dynamic Island, Theme &amp; Icon
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-white/40" />
                    </button>
                  )}

                  {isAuthenticated && (
                    <button
                      type="button"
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

              {activeSubView === 'history' && (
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

              <div className="pt-4 pb-2 mt-auto border-t border-white/[0.06] flex flex-col items-center justify-center gap-1.5 opacity-60 hover:opacity-90 transition-opacity">
                <OctavLogo size={18} variantId={appIconId} badge={true} showWordmark={true} />
                <p className="text-[10px] font-semibold text-white/50 tracking-wider">
                  Copyright © 2026 Octav • Designed &amp; Engineered by Keenan
                </p>
              </div>
            </div>
          </motion.div>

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
