import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Play, Sparkles, Flame, Loader2 } from 'lucide-react';
import { TopFilterBar } from './TopFilterBar';
import { QuickJumpGrid } from './QuickJumpGrid';
import { HorizontalShelf } from './HorizontalShelf';
import { SmartArtwork } from './SmartArtwork';
import {
  LiquidTrackSurface,
  ActiveEqualizerOverlay,
  ActiveLiveDot,
} from './LiquidActiveTrack';
import { useAuth } from '../context/useAuth';
import {
  fetchTrendingTracks,
  fetchNewReleases,
  fetchTopCharts,
  fetchCategoryFeed,
  fetchHomeMoreLikeRecommendations,
  dedupeTracks,
  getTrackKey,
  getTrackDedupeKey,
} from '../services/musicApi';
import { getRecapEventStatus } from '../services/statsService';

const GREETING_PATTERNS = [
  "Hi there, {name}",
  "How's life, {name}?",
  "What's spinning today, {name}?",
  "Ready to jam, {name}?",
  "Good to see you, {name}",
  "Soundtrack for today, {name}",
];

export function HomeView({
  region = 'ID',
  onToggleRegion,
  currentTrack,
  isPlaying,
  likedTracks = [],
  recentlyPlayed = [],
  onSelectTrack,
  onTogglePlayPause,
  onOpenPlaylist,
  onProfileClick,
  onSettingsClick,
  onOpenArtist,
  onOpenRecap,
}) {
  const { user, effectiveDisplayName } = useAuth();
  const [activeFilter, setActiveFilter] = useState('All');

  // Keep activeFilter valid when switching regions ('Indo Hits' only exists in ID, 'Trending' in US)
  const effectiveFilter =
    (region === 'US' && activeFilter === 'Indo Hits') ||
    (region === 'ID' && activeFilter === 'Trending')
      ? 'All'
      : activeFilter;

  // Deterministic Greeting Header (no impure Date/Math.random during render)
  const [greetingIdx] = useState(() => new Date().getHours() % GREETING_PATTERNS.length);
  const greeting = useMemo(() => {
    const rawName = user?.displayName || effectiveDisplayName || '';
    const cleanName = rawName.trim().split(' ')[0] || 'there';
    return GREETING_PATTERNS[greetingIdx].replace('{name}', cleanName);
  }, [user?.displayName, effectiveDisplayName, greetingIdx]);

  // Trending Tracks & Live Top Charts (Regional)
  const [chartsState, setChartsState] = useState({ region: '', chartTracks: [], trendingTracks: [] });
  const chartTracks = useMemo(
    () => (chartsState.region === region ? chartsState.chartTracks : []),
    [chartsState, region]
  );
  const trendingTracks = useMemo(
    () => (chartsState.region === region ? chartsState.trendingTracks : []),
    [chartsState, region]
  );

  const activeCategoryKey = `${effectiveFilter}:${region}`;
  const [categoryState, setCategoryState] = useState({ key: '', tracks: [], loadingKey: '' });
  const categoryTracks = useMemo(
    () => (categoryState.key === activeCategoryKey ? categoryState.tracks : []),
    [categoryState, activeCategoryKey]
  );
  const isLoadingCategory = effectiveFilter !== 'All' && categoryState.loadingKey === activeCategoryKey;

  useEffect(() => {
    let active = true;
    async function loadTrendingAndCharts() {
      try {
        const charts = await fetchTopCharts(region, 25);
        if (!active) return;
        if (charts.length > 0) {
          setChartsState({ region, chartTracks: charts, trendingTracks: charts.slice(0, 12) });
        } else {
          const trending = await fetchTrendingTracks(region, 12);
          if (active) {
            setChartsState({ region, chartTracks: [], trendingTracks: trending.length > 0 ? trending : [] });
          }
        }
      } catch (err) {
        console.warn('Failed loading trending/chart tracks:', err);
      }
    }
    loadTrendingAndCharts();
    return () => {
      active = false;
    };
  }, [region]);

  useEffect(() => {
    if (effectiveFilter === 'All') return;
    let active = true;
    const targetKey = `${effectiveFilter}:${region}`;
    queueMicrotask(() => {
      if (active) {
        setCategoryState((prev) => ({
          key: prev.key === targetKey ? prev.key : '',
          tracks: prev.key === targetKey ? prev.tracks : [],
          loadingKey: targetKey,
        }));
      }
    });
    fetchCategoryFeed(effectiveFilter, region)
      .then((list) => {
        if (active) {
          setCategoryState({
            key: targetKey,
            tracks: Array.isArray(list) ? list : [],
            loadingKey: '',
          });
        }
      })
      .catch((err) => {
        console.warn(`Failed loading ${effectiveFilter} feed:`, err);
        if (active) {
          setCategoryState({ key: targetKey, tracks: [], loadingKey: '' });
        }
      });
    return () => {
      active = false;
    };
  }, [effectiveFilter, region]);

  // Shelf 1: "Last Session" / Quick Jump Items
  // Strictly rendered ONLY when user actually has listening history or liked songs.
  // Brand new guests start with a completely clean home feed with zero fake history!
  const quickJumpItems = useMemo(() => {
    if (recentlyPlayed.length === 0 && likedTracks.length === 0) {
      return [];
    }

    const items = [];

    if (likedTracks.length > 0) {
      items.push({
        id: 'pl-liked',
        title: 'Liked Songs',
        isLikedCollection: true,
        type: 'Playlist',
        tracks: likedTracks,
        cover: likedTracks[0]?.cover || '',
      });
    }

    const limit = items.length > 0 ? 7 : 8;
    const seenKeys = new Set();
    for (const t of recentlyPlayed) {
      if (items.length >= limit + (likedTracks.length > 0 ? 1 : 0)) break;
      const dKey = getTrackDedupeKey(t);
      if (dKey && seenKeys.has(dKey)) continue;
      if (dKey) seenKeys.add(dKey);
      items.push({
        id: t.id,
        title: t.title,
        artist: t.artist,
        cover: t.cover,
        type: 'Track',
        trackData: t,
      });
    }

    return items;
  }, [recentlyPlayed, likedTracks]);

  // Shelf 2: "More Like [Track Name]" (Stable per-seed+region cached radio recommendations)
  const recommendationBase = useMemo(() => {
    return recentlyPlayed.length > 0 ? recentlyPlayed[0] : null;
  }, [recentlyPlayed]);
  const recommendationBaseKey = recommendationBase
    ? `${recommendationBase.id || getTrackDedupeKey(recommendationBase)}__${region}`
    : '';

  const [recommendedTracks, setRecommendedTracks] = useState([]);
  const recommendationBaseRef = useRef(recommendationBase);
  const recentHistoryRef = useRef(recentlyPlayed);
  useEffect(() => {
    recommendationBaseRef.current = recommendationBase;
    recentHistoryRef.current = recentlyPlayed;
  }, [recommendationBase, recentlyPlayed]);

  useEffect(() => {
    let active = true;
    const baseTrack = recommendationBaseRef.current;
    if (!recommendationBaseKey || !baseTrack) {
      queueMicrotask(() => {
        if (active) setRecommendedTracks([]);
      });
      return () => {
        active = false;
      };
    }
    async function loadRecommendations() {
      try {
        const historyBlacklist = new Set();
        for (const t of recentHistoryRef.current || []) {
          if (t?.id) historyBlacklist.add(t.id);
          historyBlacklist.add(getTrackKey(t));
          historyBlacklist.add(getTrackDedupeKey(t));
        }
        const recs = await fetchHomeMoreLikeRecommendations(baseTrack, historyBlacklist, region);
        if (active) {
          setRecommendedTracks(dedupeTracks(recs).slice(0, 8));
        }
      } catch (err) {
        console.warn('Failed loading recommendations:', err);
      }
    }
    loadRecommendations();
    return () => {
      active = false;
    };
  }, [recommendationBaseKey, region]);

  // Shelf 3: "New Releases"
  const [newReleases, setNewReleases] = useState([]);

  useEffect(() => {
    let active = true;
    async function loadReleases() {
      try {
        const releases = await fetchNewReleases(region);
        if (active && releases.length > 0) {
          setNewReleases(releases);
        }
      } catch (err) {
        console.warn('Failed loading new releases:', err);
      }
    }
    loadReleases();
    return () => {
      active = false;
    };
  }, [region]);



  // Shelf 5: Deeper regional chart hits (#7 onward so #1-#6 in Trending Songs never duplicate on Home)
  const allTimeHits = useMemo(() => {
    const source = dedupeTracks(chartTracks.length > 0 ? chartTracks : trendingTracks);
    if (source.length <= 6) return [];
    const sliced = source.slice(6);
    return sliced.map((t, idx) => ({
      id: `ath-${t.id || idx}`,
      title: t.title,
      artist: t.artist,
      cover: t.cover,
      subtitle: `${t.artist} • #${t.rank || idx + 7} Hit`,
      trackData: t,
    }));
  }, [chartTracks, trendingTracks]);

  // Dynamic Filter Modes (strictly derived from effectiveFilter)
  const isAll = effectiveFilter === 'All';
  const isIndo = effectiveFilter === 'Indo Hits';
  const isRock = effectiveFilter === 'Rock';
  const isAcoustic = effectiveFilter === 'Acoustic';
  const isTrending = effectiveFilter === 'Trending';

  const toShelfItems = (list, prefix) =>
    (list || []).map((t, idx) => ({
      id: `${prefix}-${t.id || idx}`,
      title: t.title,
      artist: t.artist,
      cover: t.cover,
      subtitle: `${t.artist} • ${t.genre || prefix}`,
      trackData: t,
    }));

  const openTrackCollection = (id, title, curator, list) => {
    if (!onOpenPlaylist || !list || list.length === 0) return;
    onOpenPlaylist({
      id,
      title,
      curator,
      cover: list[0]?.cover || '',
      type: 'Playlist',
      tracks: list,
    });
  };

  // Dedicated category shelf items (powered by distinct region-aware API feeds per tab)
  const rockTracks = useMemo(() => {
    if (isRock) {
      if (categoryTracks.length > 0) return toShelfItems(categoryTracks, 'Rock');
      if (isLoadingCategory) return [];
    }
    const rockKeywords = ['rock', 'metal', 'alternative', 'punk', 'grunge', 'hard rock'];
    const globalRockArtists = ['queen', 'nirvana', 'guns n', 'avenged', 'oasis', 'radiohead', 'arctic monkeys', 'coldplay', 'linkin park', 'metallica'];
    const rockArtists = region === 'ID'
      ? [...globalRockArtists, 'dewa', 'sheila', 'noah', 'peterpan', 'padi', 'slank', 'kotak', 'gigi']
      : globalRockArtists;
    return allTimeHits.filter((h) => {
      const gen = (h.trackData?.genre || '').toLowerCase();
      const art = (h.artist || '').toLowerCase();
      return rockKeywords.some((k) => gen.includes(k)) || rockArtists.some((a) => art.includes(a));
    });
  }, [isRock, isLoadingCategory, categoryTracks, allTimeHits, region]);

  const indoTracks = useMemo(() => {
    if (isIndo && categoryTracks.length > 0) {
      return toShelfItems(categoryTracks, 'Indo Hits');
    }
    return region === 'ID' && !isLoadingCategory ? allTimeHits : [];
  }, [isIndo, isLoadingCategory, categoryTracks, allTimeHits, region]);

  const acousticTracks = useMemo(() => {
    if (isAcoustic) {
      if (categoryTracks.length > 0) return toShelfItems(categoryTracks, 'Acoustic');
      if (isLoadingCategory) return [];
    }
    const acousticKeywords = ['acoustic', 'unplugged', 'folk', 'singer/songwriter', 'indie', 'jazz', 'soul'];
    const globalAcousticArtists = ['ed sheeran', 'john mayer', 'norah jones', 'jason mraz', 'vance joy', 'james bay', 'tracy chapman', 'jack johnson', 'hozier'];
    const acousticArtists = region === 'ID'
      ? [...globalAcousticArtists, 'payung teduh', 'tulus', 'fiersa', 'pamungkas', 'hindia', 'feast', 'nadin', 'sal priadi', 'fourtwnty']
      : globalAcousticArtists;
    return allTimeHits.filter((h) => {
      const gen = (h.trackData?.genre || '').toLowerCase();
      const tit = (h.title || '').toLowerCase();
      const art = (h.artist || '').toLowerCase();
      return (
        tit.includes('acoustic') ||
        tit.includes('unplugged') ||
        acousticKeywords.some((k) => gen.includes(k)) ||
        acousticArtists.some((a) => art.includes(a))
      );
    });
  }, [isAcoustic, isLoadingCategory, categoryTracks, allTimeHits, region]);

  const trendingDisplayTracks = useMemo(() => {
    if (isTrending && categoryTracks.length > 0) return dedupeTracks(categoryTracks);
    if (chartTracks.length > 0) return dedupeTracks(chartTracks);
    return dedupeTracks(trendingTracks);
  }, [isTrending, categoryTracks, chartTracks, trendingTracks]);

  return (
    <div className="w-full h-full overflow-y-auto scrollbar-none pb-44">
      {/* Sticky Top Filter Bar with Region Switcher */}
      <TopFilterBar
        activeFilter={effectiveFilter}
        onSelectFilter={setActiveFilter}
        region={region}
        onToggleRegion={onToggleRegion}
        onProfileClick={onProfileClick}
        onSettingsClick={onSettingsClick}
      />

      {/* Randomized Conversational Greeting Header */}
      <div className="px-4 pt-4 pb-1">
        <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
          <span>{greeting}</span>
        </h1>
      </div>

      {/* Octav Monthly Recap Event Hero Card (Active ONLY during event window: day 25 -> day 2) */}
      {isAll && (() => {
        const recapEvent = getRecapEventStatus();
        if (!recapEvent.isActive) return null;

        return (
          <div className="px-4 pt-2 pb-1">
            <div
              onClick={onOpenRecap}
              className="octav-on-media relative overflow-hidden rounded-3xl p-4.5 cursor-pointer border border-[#1ed760]/40 hover:border-[#1ed760] active:scale-[0.99] transition-all shadow-[0_16px_40px_rgba(0,0,0,0.6)] group bg-[#090b10]"
              style={{
                background: 'linear-gradient(135deg, #0e1612 0%, #090a10 60%, #130e1c 100%)',
              }}
            >
              {/* Subtle Grain & Ambient Accent */}
              <div className="absolute top-0 right-0 w-44 h-44 bg-[#1ed760]/15 rounded-full blur-3xl pointer-events-none group-hover:scale-125 transition-transform duration-700" />
              <div className="absolute bottom-0 left-1/3 w-32 h-32 bg-purple-600/10 rounded-full blur-2xl pointer-events-none" />

              <div className="relative z-10 flex items-center justify-between">
                <div className="flex flex-col gap-1 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-[#1ed760] text-black font-mono shadow-sm">
                      EVENT BULANAN
                    </span>
                    <span className="text-[10px] font-bold text-white/50 tracking-wider">
                      LIVE SEKARANG
                    </span>
                  </div>
                  <h3 className="text-base font-black text-white tracking-tight leading-snug group-hover:text-[#1ed760] transition-colors mt-0.5">
                    {recapEvent.label} Recap
                  </h3>
                  <p className="text-xs text-white/60 leading-tight">
                    Waktu mendengar, artis rotasi utama, dan sound persona bulan ini siap dieksplor.
                  </p>
                </div>

                <div className="flex-shrink-0 flex items-center justify-center w-11 h-11 rounded-2xl bg-[#1ed760] text-black shadow-[0_4px_20px_rgba(30,215,96,0.4)] group-hover:scale-110 active:scale-95 transition-all">
                  <Sparkles className="w-5 h-5 fill-current" />
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Shelf 1 — "Last Session" (Rendered ONLY on All tab if user has history or liked songs) */}
      {isAll && quickJumpItems.length > 0 && (
        <div className="pt-2">
          <div className="px-4 pb-1 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/50">
              Last Session
            </span>
          </div>
          <QuickJumpGrid
            items={quickJumpItems}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onSelectTrack={(item) => {
              const track = item.trackData || item;
              onSelectTrack(track, recentlyPlayed);
            }}
            onOpenPlaylist={(item) => {
              onOpenPlaylist(item);
            }}
          />
        </div>
      )}

      {/* Dedicated Category View for Indo Hits / Rock / Acoustic */}
      {(isRock || isIndo || isAcoustic) && (() => {
        const categoryMeta = isRock
          ? { title: 'Rock & Metal Legends', curator: 'Octav Rock', items: rockTracks, id: `cat-rock-${region}` }
          : isIndo
          ? { title: 'Indonesian Masterpieces & Hits', curator: 'Octav Indo', items: indoTracks, id: `cat-indo-${region}` }
          : { title: 'Acoustic, Unplugged & Chill', curator: 'Octav Unplugged', items: acousticTracks, id: `cat-acoustic-${region}` };
        const categoryTrackList = categoryMeta.items.map((item) => item.trackData).filter(Boolean);

        return (
          <div className="py-2">
            {isLoadingCategory && categoryTrackList.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-white/50">
                <Loader2 className="w-6 h-6 animate-spin text-[#1ed760]" />
                <span className="text-xs font-semibold">Loading {effectiveFilter} catalog...</span>
              </div>
            ) : (
              <>
                <HorizontalShelf
                  title={categoryMeta.title}
                  items={categoryMeta.items}
                  onOpenArtist={onOpenArtist}
                  onShowAll={() =>
                    openTrackCollection(categoryMeta.id, categoryMeta.title, categoryMeta.curator, categoryTrackList)
                  }
                  onSelectItem={(item) => {
                    if (item.trackData) onSelectTrack(item.trackData, categoryTrackList);
                  }}
                />
                {categoryTrackList.length > 0 && (
                  <div className="px-4 pt-3 pb-2">
                    <h3 className="text-sm font-extrabold text-white/80 tracking-tight mb-2">
                      Top {effectiveFilter} Picks
                    </h3>
                    <div className="flex flex-col gap-1.5">
                      {categoryTrackList.map((track, idx) => {
                        const isCurrent = Boolean(currentTrack && currentTrack.id === track.id);
                        return (
                          <LiquidTrackSurface
                            key={`${categoryMeta.id}-${track.id}-${idx}`}
                            isActive={isCurrent}
                            cover={track.cover}
                            onClick={() => {
                              if (isCurrent) onTogglePlayPause?.();
                              else onSelectTrack(track, categoryTrackList);
                            }}
                            inactiveClassName="bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.04]"
                            className="flex items-center justify-between p-2 rounded-xl transition-colors"
                          >
                            <div className="relative z-10 flex items-center gap-3 min-w-0">
                              <span
                                className={`w-5 text-center text-xs font-bold font-mono ${
                                  isCurrent ? 'text-[#1ed760]' : 'text-white/40'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="relative w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 border border-white/10 bg-neutral-900">
                                <SmartArtwork
                                  src={track.cover}
                                  title={track.title}
                                  artist={track.artist}
                                  className="w-full h-full object-cover"
                                />
                                {isCurrent && <ActiveEqualizerOverlay isPlaying={isPlaying} compact />}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isCurrent && <ActiveLiveDot isPlaying={isPlaying} />}
                                  <p
                                    className={`text-sm font-bold truncate ${
                                      isCurrent
                                        ? 'text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]'
                                        : 'text-white/95'
                                    }`}
                                  >
                                    {track.title}
                                  </p>
                                </div>
                                <p
                                  className={`text-xs truncate ${
                                    isCurrent ? 'text-white/80 font-medium' : 'text-white/50'
                                  }`}
                                >
                                  {track.artist}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`relative z-10 text-[11px] font-mono pl-2 flex-shrink-0 ${
                                isCurrent ? 'text-white/80' : 'text-white/40'
                              }`}
                            >
                              {track.durationFormatted || ''}
                            </span>
                          </LiquidTrackSurface>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* Shelf 2 — "More Like [Track Name]" or Regional Trending Shelf (All tab only) */}
      {isAll && (
        <div className="py-2">
          <div className="px-4 mb-2.5 flex items-baseline justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#1ed760]" />
              <h2 className="text-lg font-extrabold text-white tracking-tight">
                {recommendationBase
                  ? `More like ${recommendationBase.title}`
                  : region === 'ID'
                  ? 'Trending Now in Indonesia'
                  : 'Trending Worldwide'}
              </h2>
            </div>
            {recommendationBase && (
              <span
                onClick={() => onOpenArtist?.(recommendationBase.artist)}
                className="text-xs font-semibold text-white/50 hover:text-white cursor-pointer transition-colors"
              >
                Explore artist
              </span>
            )}
          </div>

          {((recommendationBase ? recommendedTracks : trendingTracks).length > 0) && (
            <div className="flex gap-3 px-4 overflow-x-auto scrollbar-none pb-2 pt-0.5">
              {(recommendationBase ? recommendedTracks : trendingTracks).map((track) => {
                const isCardCurrent = Boolean(currentTrack && currentTrack.id === track.id);
                return (
                <div
                  key={track.id}
                  onClick={() => {
                    if (isCardCurrent) onTogglePlayPause?.();
                    else onSelectTrack(track, recommendationBase ? recommendedTracks : trendingTracks);
                  }}
                  className="group flex-shrink-0 w-[148px] cursor-pointer active:scale-95 transition-transform duration-200"
                >
                  <div
                    className={`relative w-[148px] h-[148px] rounded-xl overflow-hidden mb-2 ${
                      isCardCurrent ? 'liquid-glass-active-track' : 'border border-white/[0.08]'
                    }`}
                    style={
                      isCardCurrent
                        ? undefined
                        : {
                            boxShadow:
                              'inset 0 1px 0.5px 0 rgba(255, 255, 255, 0.4), 0 12px 28px rgba(0, 0, 0, 0.65)',
                          }
                    }
                  >
                    <SmartArtwork
                      src={track.cover}
                      title={track.title}
                      artist={track.artist}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    {isCardCurrent ? (
                      <ActiveEqualizerOverlay isPlaying={isPlaying} />
                    ) : (
                      <>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-60 pointer-events-none" />
                        <div className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#1ed760] text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 transition-all duration-300 shadow-[0_6px_16px_rgba(30,215,96,0.45)]">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1 min-w-0">
                    {isCardCurrent && <ActiveLiveDot isPlaying={isPlaying} />}
                    <h3 className="text-xs font-bold text-white leading-tight line-clamp-1 group-hover:text-white transition-colors">
                      {track.title}
                    </h3>
                  </div>
                  <p
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenArtist?.(track.artist);
                    }}
                    className={`text-[11px] font-medium hover:text-white hover:underline leading-snug line-clamp-1 mt-0.5 cursor-pointer transition-colors ${
                      isCardCurrent ? 'text-white/80' : 'text-white/50'
                    }`}
                  >
                    {track.artist}
                  </p>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Shelf 3 — "New Releases" (Carousel) */}
      {isAll && newReleases.length > 0 && (
        <HorizontalShelf
          title={region === 'ID' ? 'New Releases in Indonesia' : 'Fresh Global Releases'}
          items={newReleases}
          onOpenArtist={onOpenArtist}
          onSelectItem={(item) => {
            if (item.trackData) {
              onSelectTrack(item.trackData, newReleases);
            } else {
              onOpenPlaylist({
                id: item.id,
                collectionId: item.collectionId,
                title: item.title,
                curator: item.artist,
                cover: item.cover,
                type: 'Album',
                tracks: [],
              });
            }
          }}
        />
      )}

      {/* Shelf 4 — "Trending Songs" */}
      {(isAll || isTrending) && trendingDisplayTracks.length > 0 && (
        <div className="py-3 px-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-400" />
              <h2 className="text-lg font-extrabold text-white tracking-tight">
                {isTrending
                  ? region === 'ID'
                    ? 'Top Charts Indonesia'
                    : 'Global Top Charts'
                  : 'Trending Songs'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                openTrackCollection(
                  `trending-${region}`,
                  region === 'ID' ? 'Top Charts Indonesia' : 'Global Top Charts',
                  'Octav Charts',
                  trendingDisplayTracks
                )
              }
              className="text-xs font-semibold text-white/50 hover:text-white cursor-pointer transition-colors"
            >
              Show all
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(isTrending ? trendingDisplayTracks.slice(0, 16) : trendingDisplayTracks.slice(0, 6)).map((track) => {
              const isCurrent = Boolean(currentTrack && currentTrack.id === track.id);
              return (
                <LiquidTrackSurface
                  key={track.id}
                  isActive={isCurrent}
                  cover={track.cover}
                  onClick={() => {
                    if (isCurrent) {
                      onTogglePlayPause?.();
                    } else {
                      onSelectTrack(track, trendingDisplayTracks);
                    }
                  }}
                  inactiveClassName="border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08]"
                  className="group flex items-center h-16 rounded-xl p-2 gap-2.5 transition-colors"
                >
                  <div className="relative z-10 w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 border border-white/10 bg-neutral-900">
                    <SmartArtwork
                      src={track.cover}
                      title={track.title}
                      artist={track.artist}
                      className="w-full h-full object-cover"
                    />
                    {isCurrent && <ActiveEqualizerOverlay isPlaying={isPlaying} compact />}
                  </div>
                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="flex items-center gap-1 min-w-0">
                      {isCurrent && <ActiveLiveDot isPlaying={isPlaying} />}
                      <p
                        className={`text-xs font-bold truncate ${
                          isCurrent
                            ? 'text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]'
                            : 'text-white/95 group-hover:text-white'
                        }`}
                      >
                        {track.title}
                      </p>
                    </div>
                    <p
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenArtist?.(track.artist);
                      }}
                      className={`text-[10px] hover:text-white hover:underline truncate mt-0.5 cursor-pointer transition-colors ${
                        isCurrent ? 'text-white/80 font-medium' : 'text-white/50'
                      }`}
                    >
                      {track.artist}
                    </p>
                  </div>
                </LiquidTrackSurface>
              );
            })}
          </div>
        </div>
      )}

      {/* Shelf 5 — "All-Time Hits" */}
      {isAll && (
        <HorizontalShelf
          title={region === 'ID' ? 'Indonesian & Global Chart Hits' : 'Global Chart Hits'}
          items={allTimeHits}
          onOpenArtist={onOpenArtist}
          onShowAll={() =>
            openTrackCollection(
              `charts-${region}`,
              region === 'ID' ? 'Indonesian & Global Chart Hits' : 'Global Chart Hits',
              'Octav Charts',
              allTimeHits.map((h) => h.trackData).filter(Boolean)
            )
          }
          onSelectItem={(item) => {
            if (item.trackData) {
              onSelectTrack(item.trackData, allTimeHits.map((h) => h.trackData));
            }
          }}
        />
      )}

      {/* Live Curated Mixes built from real fetched charts (Zero empty mock playlists) */}
      {isAll && trendingTracks.length >= 3 && (
        <HorizontalShelf
          title="Curated Radio Mixes"
          items={[
            {
              id: `mix-top-${region}`,
              title: region === 'ID' ? 'Indonesia Top Mix' : 'Global Top Mix',
              subtitle: `Playlist • ${trendingTracks.length} songs`,
              curator: 'Octav Radio',
              cover: trendingTracks[0]?.cover,
              type: 'Playlist',
              tracks: trendingTracks,
            },
            ...(rockTracks.length > 0
              ? [
                  {
                    id: `mix-rock-${region}`,
                    title: 'Rock & Alt Rotation',
                    subtitle: `Playlist • ${rockTracks.length} songs`,
                    curator: 'Octav Rock',
                    cover: rockTracks[0]?.cover,
                    type: 'Playlist',
                    tracks: rockTracks.map((r) => r.trackData).filter(Boolean),
                  },
                ]
              : []),
            ...(acousticTracks.length > 0
              ? [
                  {
                    id: `mix-acoustic-${region}`,
                    title: 'Acoustic & Chill Mix',
                    subtitle: `Playlist • ${acousticTracks.length} songs`,
                    curator: 'Octav Unplugged',
                    cover: acousticTracks[0]?.cover,
                    type: 'Playlist',
                    tracks: acousticTracks.map((a) => a.trackData).filter(Boolean),
                  },
                ]
              : []),
          ]}
          onSelectItem={onOpenPlaylist}
        />
      )}

      {/* Footer Branding & Copyright by Keenan */}
      <div className="pt-10 pb-8 flex flex-col items-center justify-center gap-1.5 opacity-50 hover:opacity-90 transition-opacity">
        <span className="text-xs font-black tracking-widest uppercase text-white/70">Octav Music</span>
        <p className="text-[11px] font-semibold text-white/50 tracking-wider">
          Copyright © 2026 • Designed & Engineered by Keenan
        </p>
      </div>
    </div>
  );
}

export default HomeView;

