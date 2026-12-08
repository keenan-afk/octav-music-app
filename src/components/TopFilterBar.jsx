import React from 'react';
import { Globe, Settings } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { LiquidGlassButton } from './LiquidGlassButton';

/**
 * Sticky Liquid Top Filter Bar
 * Spotify iOS 1:1 user avatar + filter capsules + Region Switcher
 * Wrapped in Apple iOS 26 tactile liquid glass capsules.
 */
export function TopFilterBar({
  activeFilter,
  onSelectFilter,
  region = 'ID',
  onToggleRegion,
  onProfileClick,
  onSettingsClick,
}) {
  const filters = region === 'ID' ? ['All', 'Indo Hits', 'Rock', 'Acoustic'] : ['All', 'Trending', 'Rock', 'Acoustic'];
  const { user, isAuthenticated, effectiveAvatar, effectiveDisplayName } = useAuth();
  const [imgErr, setImgErr] = React.useState(false);

  const getInitials = (name) => {
    if (!name) return 'O';
    const clean = name.trim().replace(/^@/, '');
    const parts = clean.split(/[\s_.-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

  const displayName = user?.displayName || effectiveDisplayName || 'Listener';
  const avatarSrc = user?.avatar || effectiveAvatar || (typeof localStorage !== 'undefined' && localStorage.getItem('octav_guest_avatar')) || '';

  return (
    <div className="octav-top-sticky sticky top-0 z-30 pt-3 pb-2 px-4 flex items-center justify-between pointer-events-auto backdrop-blur-md bg-[#050507]/40 border-b border-white/[0.04]">
      {/* Left: User Avatar & Filter Capsules */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 min-w-0 flex-1 pr-3 [mask-image:linear-gradient(to_right,black_0%,black_88%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,black_0%,black_88%,transparent_100%)]">
        {/* User Profile Avatar with Presence Ring */}
        <button
          onClick={onProfileClick}
          className="relative flex-shrink-0 w-8 h-8 rounded-full p-0.5 group active:scale-95 transition-transform cursor-pointer"
          title={isAuthenticated ? displayName : "Account Profile"}
        >
          <div
            className={`absolute inset-0 rounded-full ${
              isAuthenticated
                ? 'bg-gradient-to-tr from-[#1ed760] via-emerald-400 to-teal-300 opacity-90'
                : 'bg-white/20'
            }`}
          />
          {avatarSrc && !imgErr ? (
            <img
              src={avatarSrc}
              alt={displayName}
              onError={() => setImgErr(true)}
              className="relative z-10 w-full h-full object-cover rounded-full border border-black/40"
            />
          ) : (
            <div className="relative z-10 w-full h-full flex items-center justify-center rounded-full bg-gradient-to-br from-[#1ed760] to-emerald-700 text-black font-black text-[10px] tracking-tight border border-black/40">
              {getInitials(displayName)}
            </div>
          )}
          <span
            className={`absolute bottom-0 right-0 z-20 w-2.5 h-2.5 border-2 border-[#050507] rounded-full ${
              isAuthenticated ? 'bg-[#1ed760]' : 'bg-white/40'
            }`}
          />
        </button>

        {/* Filter Capsules */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {filters.map((filter) => {
            const isActive = activeFilter === filter;
            return (
              <LiquidGlassButton
                key={filter}
                variant={isActive ? 'emerald' : 'pill'}
                onClick={() => onSelectFilter(filter)}
                className="px-3 py-1.5 text-[11px] rounded-full whitespace-nowrap flex-shrink-0"
              >
                {filter}
              </LiquidGlassButton>
            );
          })}
        </div>
      </div>

      {/* Right: Region Switcher & Dedicated Settings */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <LiquidGlassButton
          variant="pill"
          onClick={onToggleRegion}
          className="px-2.5 py-1.5 rounded-full group"
          title={`Switch catalog region (Current: ${region === 'ID' ? 'Indonesia' : 'Global'})`}
        >
          <Globe className="w-3.5 h-3.5 text-[#1ED760]" />
          <span className="text-[11px] font-black text-white tracking-wide">
            {region === 'ID' ? 'ID' : 'Global'}
          </span>
        </LiquidGlassButton>

        {onSettingsClick && (
          <LiquidGlassButton
            variant="glass"
            onClick={onSettingsClick}
            className="w-8 h-8 rounded-full flex items-center justify-center text-white/85"
            title="Settings"
            ariaLabel="Open settings"
          >
            <Settings className="w-4 h-4" />
          </LiquidGlassButton>
        )}
      </div>
    </div>
  );
}

export default TopFilterBar;
