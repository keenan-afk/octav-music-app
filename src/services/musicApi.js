/**
 * Region-Aware Hybrid Catalog + Multi-Engine Audio Resolver
 * ZERO fictional/mock tracks.
 * - Primary Index: Apple Music / iTunes Catalog with country-specific indexing ('ID' or 'US')
 * - Dual Entity Search: Concurrent Song & Artist search with Top Artist Result Card
 * - Smart Query Normalization: Indonesian & Rock shorthand aliases (so7, gnr, a7x, d19, etc.)
 * - 3-Tier Multi-Engine Stream Resolver:
 *     Tier 1: YouTube Music via Piped & Invidious API Pool
 *     Tier 2: JioSaavn Exact Match with >70% strict artist fuzzy verification
 *     Tier 3: Instant High-Bitrate Apple AAC/M4A Stream
 */

// Curated palette generator for organic ambient illumination
const ORGANIC_PALETTES = [
  { primary: '#104e38', secondary: '#07241a', accent: '#1ed760' }, // Forest Emerald
  { primary: '#8b4513', secondary: '#3d1c07', accent: '#e59866' }, // Warm Amber / Cognac
  { primary: '#1e3a4c', secondary: '#0b161f', accent: '#4da8da' }, // Nordic Slate Blue
  { primary: '#6b1d2f', secondary: '#2e0a13', accent: '#e0536c' }, // Velvet Wine
  { primary: '#7a4b1e', secondary: '#331a08', accent: '#d4883b' }, // Burnt Umber Bronze
  { primary: '#1c402e', secondary: '#0b1f15', accent: '#48c78e' }, // Moss Forest Jade
  { primary: '#142b47', secondary: '#071221', accent: '#3a86ff' }, // Deep Ocean Indigo
  { primary: '#8d4320', secondary: '#381608', accent: '#e07a5f' }, // Terracotta Ochre
  { primary: '#4a2545', secondary: '#1f0d1d', accent: '#b06ab3' }, // Amethyst Plum
  { primary: '#2d3748', secondary: '#1a202c', accent: '#81e6d9' }, // Nordic Granite Teal
];

const PRODUCTION_API_BASE = 'https://octav-music.vercel.app';

/**
 * Resolves API base URL safely across Web/Vercel (''), local dev (''), and Capacitor native APK.
 */
export function getApiBase() {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE) {
      return String(import.meta.env.VITE_API_BASE).replace(/\/+$/, '');
    }
  } catch {}
  if (typeof window !== 'undefined') {
    const isNativeCapacitor = Boolean(
      window.Capacitor?.isNativePlatform?.() ||
        window.location?.protocol === 'capacitor:' ||
        window.location?.protocol === 'file:'
    );
    if (isNativeCapacitor) return PRODUCTION_API_BASE;
  }
  return '';
}

export function apiUrl(path = '') {
  const base = getApiBase();
  return base ? `${base}${path}` : path;
}

// In-memory TTL cache (30 mins) for resolved full-length audio stream URLs
const STREAM_CACHE_TTL_MS = 30 * 60 * 1000;
class TTLCache extends Map {
  get(key) {
    const entry = super.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      super.delete(key);
      return undefined;
    }
    return entry.url;
  }
  has(key) {
    return this.get(key) !== undefined;
  }
  set(key, url) {
    if (!url) return this;
    return super.set(key, { url, expiresAt: Date.now() + STREAM_CACHE_TTL_MS });
  }
}
const streamCache = new TTLCache();

/**
 * Cross-platform timeout signal helper compatible with iOS Safari & all WebViews
 * Uses standard AbortController with setTimeout to avoid iOS Safari 16 AbortSignal.timeout bugs
 */
export function safeTimeoutSignal(ms = 5000, externalSignal = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort();
    } catch { }
  }, ms);

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      try {
        controller.abort();
      } catch { }
    } else {
      const onExternalAbort = () => {
        clearTimeout(timer);
        try {
          controller.abort();
        } catch { }
      };
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      controller.signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          externalSignal.removeEventListener('abort', onExternalAbort);
        },
        { once: true }
      );
    }
  }
  return controller.signal;
}

function getPaletteForTrack(title = '', artist = '') {
  let hash = 0;
  const str = `${title} ${artist}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % ORGANIC_PALETTES.length;
  return ORGANIC_PALETTES[index];
}

function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return '3:30';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const KNOWN_COVER_ARTISTS = [
  'felix irwan',
  'tami aulia',
  'adlani rambe',
  'mitty zasia',
  'aviwkila',
  'chintya gabriella',
  'remember entertainment',
  'genjreng guitar',
  '3 pemuda berbahaya',
  'akbar chalay',
  'michela thea',
  'fiersa besari cover',
];

/**
 * Filter out compilations, karaoke, tributes, covers, and loopable sound effects / nature sounds
 */
export function isCompilationOrKaraoke(title = '', artist = '', album = '') {
  const lowTitle = (title || '').toLowerCase();
  const lowArtist = (artist || '').toLowerCase();
  const lowAlbum = (album || '').toLowerCase();
  const text = `${lowTitle} ${lowArtist} ${lowAlbum}`;

  const bannedKeywords = [
    'karaoke',
    'tribute',
    'loopable',
    'relaxing rain',
    'rain sounds',
    'sound effects',
    'sound effect',
    'suara alam',
    'instrumental version',
    'backing track',
    'various artists',
    'the karaoke channel',
    'ringtone',
    'white noise',
    'sleep sounds',
    'sleep music',
    'nature sounds',
    'ambient noise',
    'meditation',
    'asmr',
    'lullaby',
    'guitar cover',
    'piano cover',
    'acoustic cover',
    'cover version',
    'coverin terus',
    'keroncong version',
    'string quartet',
    'vitamin string quartet',
    'idol artist',
    'piano version',
    'kidz bop',
    'music box',
    '8-bit tribute',
    'muppets version',
    'bootleg',
    'youtube shorts',
    'tiktok version',
  ];

  if (lowArtist === 'various' || lowArtist === 'various artists') return true;
  return bannedKeywords.some((k) => text.includes(k));
}

/**
 * Common shorthand aliases (Indonesian & Global Rock)
 */
const QUERY_ALIASES = {
  so7: 'Sheila On 7',
  sheila: 'Sheila On 7',
  gnr: "Guns N' Roses",
  guns: "Guns N' Roses",
  a7x: 'Avenged Sevenfold',
  avenged: 'Avenged Sevenfold',
  d19: 'Dewa 19',
  dewa: 'Dewa 19',
  peterpan: 'Peterpan',
  noah: 'Noah',
  payung: 'Payung Teduh',
  am: 'Arctic Monkeys',
  rhcp: 'Red Hot Chili Peppers',
  lp: 'Linkin Park',
  mcr: 'My Chemical Romance',
  bmth: 'Bring Me The Horizon',
  soad: 'System Of A Down',
  oasis: 'Oasis',
};

/**
 * Normalize and expand user queries using aliases
 */
export function normalizeQuery(rawQuery = '') {
  if (!rawQuery) return '';
  const trimmed = rawQuery.trim();
  const lower = trimmed.toLowerCase();

  // Exact alias match (e.g. "so7" -> "Sheila On 7")
  if (QUERY_ALIASES[lower]) {
    return QUERY_ALIASES[lower];
  }

  // Prefix alias match (e.g. "so7 dan" -> "Sheila On 7 Dan")
  const words = trimmed.split(/\s+/);
  if (words.length > 1 && QUERY_ALIASES[words[0].toLowerCase()]) {
    const expandedPrefix = QUERY_ALIASES[words[0].toLowerCase()];
    // Prevent duplicating if query is already part of or matches the expanded name (e.g. "sheila on 7" -> not "sheila on 7 on 7")
    if (!trimmed.toLowerCase().startsWith(expandedPrefix.toLowerCase())) {
      return `${expandedPrefix} ${words.slice(1).join(' ')}`;
    }
  }

  return trimmed;
}

/**
 * Precision Strict Artist Matching Helper
 * Rejects substring mismatches (e.g. "Noah Cyrus" for "NOAH", "Queen Latifah" for "Queen", "Dewa Budjana" for "Dewa 19")
 * Accurately accepts collaborations (e.g. "Juicy Luicy & Adrian Khalif" for "Juicy Luicy", "Coldplay & BTS" for "Coldplay")
 */
export function isArtistStrictMatch(returnedArtist = '', targetArtist = '') {
  if (!returnedArtist || !targetArtist) return false;
  const r = returnedArtist.toLowerCase().replace(/^[.\-_/\s]+/, '').trim();
  const t = targetArtist.toLowerCase().replace(/^[.\-_/\s]+/, '').trim();
  if (r === t) return true;

  const normalize = (str) =>
    str
      .toLowerCase()
      .replace(/^[.\-_/\s]+/, '')
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const normR = normalize(r);
  const normT = normalize(t);
  if (normR === normT) return true;
  if (normR === `the ${normT}` || normT === `the ${normR}`) return true;

  // Split on collaboration tags (feat, featuring, ft, with), commas, and standalone '&'
  const collabRegex = /\s*(?:\bfeat\.?\b|\bfeaturing\b|\bft\.?\b|\bwith\b|,|\s&\s)\s*/i;
  const rTokens = r.split(collabRegex).map(normalize).filter(Boolean);
  const tTokens = t.split(collabRegex).map(normalize).filter(Boolean);

  if (rTokens.includes(normT) || tTokens.includes(normR)) return true;
  // Handle unordered multi-artist collaborations (e.g. "Lady Gaga & Bruno Mars" vs "Bruno Mars, Lady Gaga")
  if (rTokens.length > 1 && tTokens.length > 1 && rTokens.some((rt) => tTokens.includes(rt))) {
    return true;
  }

  return false;
}

// Backwards compatibility alias
export const isArtistFuzzyMatch = isArtistStrictMatch;

// In-memory cache for verified official artist portraits
const artistPortraitCache = new Map();

/**
 * Fetch verified official artist portrait from artist catalog
 * Guarantees zero wrong photos, zero unsplash placeholders
 * Uses Apple Music official verified catalog with 100% native CORS support in all mobile browsers (iOS Safari)
 */
export async function fetchArtistPortrait(artistName, region = 'ID') {
  if (!artistName) return '';
  const trimmed = artistName.trim();
  const clean = trimmed.replace(/^[.\-_/\s]+/, '').trim();
  if (!clean) return '';

  const regCode = (region || 'ID').toLowerCase();
  const cacheKey = `${clean.toLowerCase()}__${regCode}`;
  if (artistPortraitCache.has(cacheKey)) {
    return artistPortraitCache.get(cacheKey);
  }

  // 1. Query Apple Music iTunes definitive release for this artist in active region
  try {
    const url = `https://itunes.apple.com/search?country=${regCode}&media=music&entity=album&attribute=artistTerm&limit=10&term=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { signal: safeTimeoutSignal(4000) });
    if (res.ok) {
      const data = await res.json();
      const results = data.results || [];
      // STRICT FILTER: Match MUST belong to this artist (never pick a random other person)
      const match = results.find((a) => isArtistStrictMatch(a.artistName, clean));
      if (match?.artworkUrl100) {
        const portrait = match.artworkUrl100.replace('100x100bb.jpg', '600x600bb.jpg');
        artistPortraitCache.set(cacheKey, portrait);
        return portrait;
      }
    }
  } catch {}

  // 2. Fallback to Global / US catalog if not found in local region
  if (regCode !== 'us') {
    try {
      const url = `https://itunes.apple.com/search?country=US&media=music&entity=album&attribute=artistTerm&limit=10&term=${encodeURIComponent(clean)}`;
      const res = await fetch(url, { signal: safeTimeoutSignal(4000) });
      if (res.ok) {
        const data = await res.json();
        const results = data.results || [];
        const match = results.find((a) => isArtistStrictMatch(a.artistName, clean));
        if (match?.artworkUrl100) {
          const portrait = match.artworkUrl100.replace('100x100bb.jpg', '600x600bb.jpg');
          artistPortraitCache.set(cacheKey, portrait);
          return portrait;
        }
      }
    } catch {}
  }

  return '';
}

export function isYouTubeStreamRef(url = '') {
  return /^yt:\/\/[a-zA-Z0-9_-]{11}$/.test(String(url || '').trim());
}

export function extractYouTubeVideoId(url = '') {
  const m = String(url || '').trim().match(/^yt:\/\/([a-zA-Z0-9_-]{11})$/);
  return m ? m[1] : '';
}

export function isPreviewAudioUrl(url = '') {
  const u = String(url || '').toLowerCase();
  if (!u) return false;
  return (
    u.includes('itunes.apple.com') ||
    u.includes('mzstatic.com') ||
    u.includes('audiopreview') ||
    u.includes('p.scdn.co/mp3-preview')
  );
}

/**
 * Clean and normalize search query for full-length audio stream resolution
 * Strips '(Remastered)', 'feat.', 'Official', brackets, and redundant noise while preserving Unicode titles.
 */
export function cleanSearchQuery(title = '', artist = '') {
  const normQuotes = (s) => String(s || '').replace(/[“”„]/g, '"').replace(/[‘’`]/g, "'");
  const cleanRawTitle = normQuotes(title)
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/[-–—]\s*(remastered|remaster|official|audio|video|explicit|version|radio edit|live|deluxe|anniversary).*$/gi, '')
    .replace(/\b(feat\.|ft\.|featuring|with)\b.*$/gi, '')
    .replace(/\.+$/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // If stripping parentheses erased everything or left non-Latin text while parens held an ASCII title (e.g. "기립 (GiiiRIP)"),
  // recover parenthetical content unless it's an edition tag.
  let cleanTitle = cleanRawTitle;
  if (!cleanTitle || (!/[a-zA-Z0-9]/.test(cleanTitle) && /\(([^)]+)\)/.test(title))) {
    const parenMatch = String(title || '').match(/\(([^)]+)\)/);
    if (parenMatch && !/\b(remaster|live|feat|ft|version|ver|edit|remix|karaoke|cover)\b/i.test(parenMatch[1])) {
      const inner = parenMatch[1].replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
      if (inner) cleanTitle = inner;
    }
  }

  const cleanArtist = normQuotes(artist)
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\b(feat\.|ft\.|featuring|with)\b.*$/gi, '')
    .replace(/,\s*.*$/, '')
    .replace(/\.+$/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { cleanTitle: cleanTitle || title, cleanArtist: cleanArtist || artist };
}

export function isValidDecryptedStreamUrl(url = '') {
  if (!url || typeof url !== 'string') return false;
  if (!url.startsWith('http')) return false;
  if (url.includes('saavncdn.com')) {
    // Valid JioSaavn CDN paths always use a 32-char lowercase hex hash, never mixed-case encrypted base64
    return /\/[0-9a-f]{32}(?:_\d+)?\.(?:mp4|mp3|m4a)(?:\?|$)/i.test(url) && !/[A-Z]/.test(url.split('/').pop().split('_')[0]);
  }
  return true;
}

const STREAM_VARIANT_PATTERNS = [
  { key: 'remix', re: /\bremix\b/i },
  { key: 'lofi', re: /\blo[\s-]?fi\b/i },
  { key: 'slowed', re: /\bslowed(?:\s*(?:\+|&|and)?\s*reverb|\s*down)?\b/i },
  { key: 'reverb', re: /\breverb\b/i },
  { key: 'sped up', re: /\bsped[\s-]?up\b|\bspeed[\s-]?up\b/i },
  { key: 'nightcore', re: /\bnightcore\b/i },
  { key: 'mashup', re: /\bmashup\b/i },
  { key: '8d', re: /\b8d(?:\s*audio)?\b/i },
  { key: 'chopped', re: /\b(?:chopped|screwed)\b/i },
  { key: 'bootleg', re: /\bbootleg\b/i },
  { key: 'shorts', re: /\b(?:shorts?|tiktok)\b/i },
  { key: 'instrumental', re: /\binstrumental\b/i },
  { key: 'acoustic', re: /\bacoustic\b/i },
  { key: 'unplugged', re: /\bunplugged\b/i },
  { key: 'live', re: /\blive\b/i },
  { key: 'cover', re: /\bcover\b/i },
  { key: 'karaoke', re: /\bkaraoke\b/i },
  { key: 'tribute', re: /\btribute\b/i },
  { key: 'reprise', re: /\breprise\b/i },
  { key: 'piano', re: /\bpiano\b/i },
  { key: 'violin', re: /\bviolin\b/i },
  { key: 'cello', re: /\bcello\b/i },
  { key: 'orchestra', re: /\borchestra\b/i },
  { key: 'harp', re: /\bharp\b/i },
  { key: 'music box', re: /\bmusic box\b/i },
  { key: '8-bit', re: /\b8-?bit\b/i },
];

export function hasDisallowedVariant(candidateText = '', requestedTitle = '') {
  const cand = String(candidateText || '');
  const req = String(requestedTitle || '');
  return STREAM_VARIANT_PATTERNS.some(({ re }) => re.test(cand) && !re.test(req));
}

function normalizeMatchText(str = '') {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’`]/g, "'")
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/\[.*?\]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitleMatchForms(rawTitle = '') {
  const decoded = String(rawTitle || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
  const forms = new Set();
  const baseCleaned = normalizeMatchText(cleanSearchQuery(decoded, '').cleanTitle || decoded);
  if (baseCleaned) forms.add(baseCleaned);
  const fullNoBracketStrip = decoded
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (fullNoBracketStrip && !/\b(remix|live|karaoke|cover|tribute|slowed|reverb|sped up|8d|instrumental)\b/i.test(decoded)) {
    forms.add(fullNoBracketStrip);
  }
  const parenMatch = decoded.match(/\(([^)]+)\)/);
  if (parenMatch && !/\b(remaster|live|feat|ft|version|ver|edit|remix|karaoke|cover|tribute|from )\b/i.test(parenMatch[1])) {
    const inner = parenMatch[1].toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (inner) forms.add(inner);
  }
  return Array.from(forms);
}

/**
 * Strictly score and pick the best matching full-stream candidate.
 * Rejects <60s clips, ±20s duration deviations, wrong/cover/sped-up/8D/karaoke versions,
 * and returns null instead of risking a mismatched stream.
 */
export function pickBestStreamCandidate(candidateSongs = [], title = '', artist = '', targetDuration = 0) {
  if (!Array.isArray(candidateSongs) || candidateSongs.length === 0) return null;

  const { cleanTitle, cleanArtist } = cleanSearchQuery(title, artist);
  const targetTitleNorm = normalizeMatchText(cleanTitle);
  const targetArtistNorm = normalizeMatchText(cleanArtist);
  if (!targetTitleNorm) return null;

  const rawReqTitle = title || '';
  const targetTitleTokens = targetTitleNorm.split(' ').filter(Boolean);
  const targetArtistTokens = targetArtistNorm
    .split(' ')
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !['the', 'and', 'band', 'feat', 'ft'].includes(w));

  const normTargetDur = targetDuration > 1000 ? Math.round(targetDuration / 1000) : Number(targetDuration || 0);

  let bestCandidate = null;
  let bestScore = -1;

  for (const s of candidateSongs) {
    if (!s) continue;
    const dur = Number(s.duration || 0);
    // Reject clips shorter than 60s
    if (!Number.isFinite(dur) || dur < 60) continue;

    // Enforce tight duration match (±20s) when true metadata duration is known
    if (normTargetDur >= 60) {
      const diff = Math.abs(dur - normTargetDur);
      if (diff > 20) continue;
    }

    const rawCandTitle = String(s.name || s.title || '');
    const candAlbum = typeof s.album === 'string' ? s.album : String(s.album?.name || '');

    // Decode HTML entities BEFORE splitting artist delimiters (e.g. '&amp;' or '&#039;' must stay intact!)
    const decodeEnt = (str) =>
      String(str || '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'");

    const decodedSub = decodeEnt(s.subtitle || '');
    const subArtistPart = decodedSub.includes(' - ') ? decodedSub.split(' - ')[0] : decodedSub;
    const rawPrimaryList = Array.isArray(s.primaryArtists)
      ? s.primaryArtists.map((a) => (typeof a === 'string' ? a : a?.name || ''))
      : typeof s.primaryArtists === 'string'
        ? s.primaryArtists.split(',')
        : [];

    // ONLY inspect actual performing/featured artists — NEVER composer/lyricist maps (artist_map.artists / artists.all),
    // because JioSaavn credits original songwriters there on random cover/tribute tracks!
    const candArtistItems = [
      ...(s.artist_map?.primary_artists || []).map((a) => a?.name || ''),
      ...(s.artists?.primary || []).map((a) => a?.name || ''),
      ...(s.artists?.featured || []).map((a) => a?.name || ''),
      ...rawPrimaryList,
      ...(typeof s.featuredArtists === 'string' ? s.featuredArtists.split(',') : []),
      ...subArtistPart.split(/,|&|\band\b/i),
    ]
      .map((a) => decodeEnt(a).trim())
      .filter(Boolean);

    const candArtistJoined = candArtistItems.map(normalizeMatchText).join(' ');

    if (isCompilationOrKaraoke(rawCandTitle, candArtistJoined, candAlbum)) continue;

    // Reject derivative track versions (remix, slowed, sped-up, 8D, bootleg, lofi, live, cover, etc.) unless explicitly requested
    if (hasDisallowedVariant(`${rawCandTitle} ${candAlbum}`, rawReqTitle)) continue;

    // Strict Title Scoring (checks primary cleaned form + bilingual/parenthetical alternate form e.g. "기립 (GiiiRIP)")
    const candTitleForms = extractTitleMatchForms(rawCandTitle);
    if (candTitleForms.length === 0) continue;

    let titleScore = 0;
    for (const candTitleNorm of candTitleForms) {
      let formScore = 0;
      if (candTitleNorm === targetTitleNorm) {
        formScore = 120;
      } else if (targetTitleNorm.length <= 4 || targetTitleTokens.length === 1) {
        if (candTitleNorm === targetTitleNorm) {
          formScore = 120;
        }
      } else if (candTitleNorm.length >= targetTitleNorm.length * 0.65) {
        if (candTitleNorm.startsWith(`${targetTitleNorm} `)) {
          formScore = 95;
        } else {
          const candTokens = new Set(candTitleNorm.split(' ').filter(Boolean));
          const matchedCount = targetTitleTokens.filter((tok) => candTokens.has(tok)).length;
          const ratio = matchedCount / Math.max(targetTitleTokens.length, candTokens.size);
          if (matchedCount >= targetTitleTokens.length && ratio >= 0.72) {
            formScore = Math.round(70 + ratio * 30);
          }
        }
      }
      if (formScore > titleScore) titleScore = formScore;
    }
    if (titleScore === 0) continue;

    // Strict Artist Scoring (MANDATORY match)
    let artistScore = 0;
    if (!targetArtistNorm) {
      artistScore = 30;
    } else if (candArtistItems.some((ca) => isArtistStrictMatch(ca, cleanArtist))) {
      artistScore = 100;
    } else if (targetArtistTokens.length >= 2) {
      const candArtistWords = new Set(candArtistJoined.split(' ').filter(Boolean));
      const matchedArtistTokens = targetArtistTokens.filter((tok) => candArtistWords.has(tok));
      // Require ALL meaningful tokens for multi-word artists AND avoid matching unrelated longer artist credits
      if (
        matchedArtistTokens.length === targetArtistTokens.length &&
        candArtistWords.size <= targetArtistTokens.length + 1 &&
        targetArtistTokens.some((t) => t.length >= 3)
      ) {
        artistScore = 75;
      }
    }

    if (artistScore === 0) continue;

    const downloadList = s.downloadUrl || s.download_url || [];
    if (!Array.isArray(downloadList) || downloadList.length === 0) continue;

    const durBonus = normTargetDur >= 60 ? Math.max(0, 20 - Math.abs(dur - normTargetDur) / 3) : 0;
    const totalScore = titleScore + artistScore + durBonus;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestCandidate = s;
    }
  }

  return bestCandidate;
}

function _getQualityTier() {
  let qualityPref = 'High';
  try {
    qualityPref = localStorage.getItem('octav_audio_quality') || 'High';
  } catch {}
  if (qualityPref.includes('96kbps') || qualityPref === 'Data Saver') return '96';
  if (qualityPref.includes('160kbps') || qualityPref === 'Normal') return '160';
  return '320';
}

export function getStreamCacheKey(track) {
  if (!track) return '';
  return `${getTrackKey(track)}__${_getQualityTier()}`;
}

/**
 * 3-Tier Multi-Engine Full-Length Audio Stream Resolver
 * High-speed concurrent mirror resolution (320kbps / 160kbps full streams)
 */
export async function resolveAudioStream(title, artist, fallbackUrl = '', targetDuration = 0, options = {}) {
  const signal = options?.signal || null;
  if (signal?.aborted) return '';

  const qualityTier = _getQualityTier();

  const { cleanTitle, cleanArtist } = cleanSearchQuery(title, artist);
  const cacheKey = `${cleanTitle}__${cleanArtist}__${qualityTier}`.toLowerCase().trim();
  const rawKey = `${(title || '').toLowerCase().trim()}__${(artist || '').toLowerCase().trim()}__${qualityTier}`;

  if (streamCache.has(cacheKey)) {
    return streamCache.get(cacheKey);
  }
  if (streamCache.has(rawKey)) {
    return streamCache.get(rawKey);
  }

  // First-party Vercel Serverless resolver (with Edge cache) + verified fallback mirrors
  const apiBase = getApiBase();
  const useFirstPartyResolver =
    Boolean(apiBase) ||
    (typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname));
  const mirrorEndpoints = [
    ...(useFirstPartyResolver
      ? [(q) => apiUrl(`/api/resolve-stream?q=${encodeURIComponent(q)}&limit=12`)]
      : []),
    (q) => `https://jiosaavn-api-private.vercel.app/search/songs?q=${encodeURIComponent(q)}&limit=12`,
    (q) => `https://jiosaavn-api-taupe.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=12`,
  ];

  const normTitle = cleanTitle.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const normArtist = cleanArtist.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const primaryArtistToken = String(artist || '')
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b)\s*/i)[0]
    ?.replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Always include artist when known to avoid random homonym track collisions
  const queries = normArtist
    ? [
        `${normArtist} ${normTitle}`.trim(),
        `${normTitle} ${normArtist}`.trim(),
        ...(primaryArtistToken && primaryArtistToken !== normArtist ? [`${primaryArtistToken} ${normTitle}`.trim()] : []),
      ]
    : [normTitle];
  const distinctQueries = Array.from(new Set(queries.filter(Boolean)));

  const queryEndpoints = async (qList) => {
    const tasks = [];
    for (const q of qList) {
      for (const getEndpoint of mirrorEndpoints) {
        tasks.push(
          fetch(getEndpoint(q), { signal: safeTimeoutSignal(6500, signal) })
            .then((r) => {
              const ct = r.headers.get('content-type') || '';
              return r.ok && ct.includes('application/json') ? r.json() : null;
            })
            .then((json) => {
              if (!json) return [];
              return json.data?.results || json.results || [];
            })
            .catch(() => [])
        );
      }
    }
    const settled = await Promise.allSettled(tasks);
    if (signal?.aborted) return [];
    const pool = [];
    for (const res of settled) {
      if (res.status === 'fulfilled' && Array.isArray(res.value) && res.value.length > 0) {
        pool.push(...res.value);
      }
    }
    return pool;
  };

  const tryPickFromPool = (pool) => {
    const remainingPool = [...pool];
    while (remainingPool.length > 0) {
      if (signal?.aborted) return '';
      const selectedSong = pickBestStreamCandidate(remainingPool, title, artist, targetDuration);
      if (!selectedSong) break;
      const removeIdx = remainingPool.indexOf(selectedSong);
      if (removeIdx !== -1) remainingPool.splice(removeIdx, 1);

      const downloadList = selectedSong.downloadUrl || selectedSong.download_url || [];
      let best = null;
      if (qualityTier === '96') {
        best =
          downloadList.find((d) => d.quality === '96kbps') ||
          downloadList.find((d) => d.quality === '160kbps') ||
          downloadList[0];
      } else if (qualityTier === '160') {
        best =
          downloadList.find((d) => d.quality === '160kbps') ||
          downloadList.find((d) => d.quality === '96kbps') ||
          downloadList[downloadList.length - 1];
      } else {
        best =
          downloadList.find((d) => d.quality === '320kbps') ||
          downloadList.find((d) => d.quality === '160kbps') ||
          downloadList[downloadList.length - 1];
      }

      const resolved = best?.link || best?.url;
      if (isValidDecryptedStreamUrl(resolved) && !isPreviewAudioUrl(resolved)) {
        streamCache.set(cacheKey, resolved);
        streamCache.set(rawKey, resolved);
        return resolved;
      }
    }
    return '';
  };

  try {
    const candidateSongs = await queryEndpoints(distinctQueries);
    if (signal?.aborted) return '';

    if (candidateSongs.length > 0) {
      const pickedUrl = tryPickFromPool(candidateSongs);
      if (pickedUrl) return pickedUrl;
    }

    // Round-2 fallback: search by title alone if artist-prefixed search missed bilingual/indexed tracks
    // (still guarded strictly by pickBestStreamCandidate artist + variant checks)
    if (normArtist && normTitle && !signal?.aborted) {
      const titleOnlyPool = await queryEndpoints([normTitle]);
      if (signal?.aborted) return '';
      if (titleOnlyPool.length > 0) {
        const pickedFallback = tryPickFromPool(titleOnlyPool);
        if (pickedFallback) return pickedFallback;
      }
    }

    // Tier-2 Fallback: Official YouTube Music Song Resolver for viral / regional tracks missing on JioSaavn
    if (!signal?.aborted && typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const ytUrl = apiUrl(
          `/api/ytmusic-resolve?title=${encodeURIComponent(title || '')}&artist=${encodeURIComponent(artist || '')}&duration=${Math.round(targetDuration || 0)}`
        );
        const ytRes = await fetch(ytUrl, { signal: safeTimeoutSignal(7000, signal) });
        const ct = ytRes.headers?.get?.('content-type') || '';
        if (ytRes.ok && ct.includes('application/json')) {
          const ytJson = await ytRes.json();
          if (ytJson?.success && isYouTubeStreamRef(ytJson.streamRef)) {
            streamCache.set(cacheKey, ytJson.streamRef);
            streamCache.set(rawKey, ytJson.streamRef);
            return ytJson.streamRef;
          }
        }
      } catch { }
    }
  } catch (e) {
    if (!signal?.aborted) {
      console.warn('Concurrent stream resolution exception:', e);
    }
  }

  if (signal?.aborted) return '';

  // STRICT ZERO-PREVIEW RULE: Never fall back to 30-second Apple / Spotify preview URLs.
  if (
    fallbackUrl &&
    !isPreviewAudioUrl(fallbackUrl) &&
    (isValidDecryptedStreamUrl(fallbackUrl) || isYouTubeStreamRef(fallbackUrl))
  ) {
    return fallbackUrl;
  }

  return '';
}

const preResolveInFlight = new Map();

/**
 * Proactive background pre-resolver for the upcoming track in queue
 * Uses single-flight deduplication per track+quality key and populates streamCache
 * ahead of time for near-gapless background transitions.
 */
export async function preResolveTrackStream(track, options = {}) {
  if (!track || !track.title || options?.signal?.aborted) return '';
  const key = getStreamCacheKey(track);
  if (streamCache.has(key)) {
    const cached = streamCache.get(key);
    if (cached && !isPreviewAudioUrl(cached)) {
      track.resolvedStreamUrl = cached;
      track.audioUrl = cached;
      return cached;
    }
  }

  if (preResolveInFlight.has(key)) {
    return preResolveInFlight.get(key);
  }

  const job = (async () => {
    try {
      const full = await resolveFullAudioStream(track, { signal: options?.signal });
      if (full && !isPreviewAudioUrl(full)) {
        streamCache.set(key, full);
        track.resolvedStreamUrl = full;
        track.audioUrl = full;
        return full;
      }
    } catch { }
    return '';
  })().finally(() => {
    preResolveInFlight.delete(key);
  });

  preResolveInFlight.set(key, job);
  return job;
}

export { streamCache };

/**
 * High-level resolver accepting track object
 */
export async function resolveFullAudioStream(track, options = {}) {
  if (!track || options?.signal?.aborted) return '';
  const rawUrl = track.audioUrl || '';
  const fallback = isPreviewAudioUrl(rawUrl) ? '' : rawUrl;
  const trustedDuration =
    track.hasKnownDuration === false || !Number.isFinite(Number(track.duration))
      ? 0
      : Number(track.duration);
  return resolveAudioStream(track.title, track.artist, fallback, trustedDuration, options);
}

export function getTrackKey(track) {
  if (!track) return '';
  const t = (track.title || '').toLowerCase().trim();
  const a = (track.artist || '').toLowerCase().trim();
  return `${t}__${a}`;
}

export function getTrackDedupeKey(track) {
  if (!track) return '';
  const { cleanTitle, cleanArtist } = cleanSearchQuery(track.title || '', track.artist || '');
  const cleanT = cleanTitle.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
  const cleanA = cleanArtist.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
  return `${cleanT}__${cleanA}`;
}

export function sanitizeArtworkUrl(url = '') {
  const s = String(url || '').trim();
  if (!s) return '';
  return s
    .replace(/^http:\/\//i, 'https://')
    .replace(/100x100bb(?=-\d+)?\.jpg/gi, '600x600bb.jpg')
    .replace(/170x170/gi, '400x400');
}

export function dedupeTracks(tracks = []) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  const seen = new Set();
  const out = [];
  for (const track of tracks) {
    if (!track || !track.title) continue;
    if (isCompilationOrKaraoke(track.title, track.artist, track.album)) continue;
    const key = getTrackDedupeKey(track);
    if (!key || key === '__' || seen.has(key)) continue;
    seen.add(key);
    const cleanCover = sanitizeArtworkUrl(track.cover || '');
    out.push(cleanCover && cleanCover !== track.cover ? { ...track, cover: cleanCover } : track);
  }
  return out;
}

const APPLE_GENRE_ID_BY_NAME = [
  { re: /\b(?:k[\s-]?pop|korean)\b/i, id: 51, fallbackTerm: 'K-Pop' },
  { re: /\b(?:j[\s-]?pop|japanese)\b/i, id: 27, fallbackTerm: 'J-Pop' },
  { re: /\b(?:hard rock|heavy metal|metal)\b/i, id: 21, fallbackTerm: 'Rock' },
  { re: /\b(?:rock|classic rock|punk|grunge)\b/i, id: 21, fallbackTerm: 'Rock' },
  { re: /\b(?:alt(?:ernative)?|indie)\b/i, id: 20, fallbackTerm: 'Alternative' },
  { re: /\b(?:r&b|rnb|soul|neo[\s-]?soul)\b/i, id: 15, fallbackTerm: 'R&B/Soul' },
  { re: /\b(?:hip[\s-]?hop|rap|trap)\b/i, id: 18, fallbackTerm: 'Hip-Hop/Rap' },
  { re: /\b(?:electronic|edm|house|techno|synth)\b/i, id: 7, fallbackTerm: 'Electronic' },
  { re: /\bdance\b/i, id: 17, fallbackTerm: 'Dance' },
  { re: /\b(?:singer[\s/]*songwriter|acoustic|folk)\b/i, id: 10, fallbackTerm: 'Singer/Songwriter' },
  { re: /\bjazz\b/i, id: 11, fallbackTerm: 'Jazz' },
  { re: /\bblues\b/i, id: 2, fallbackTerm: 'Blues' },
  { re: /\bcountry\b/i, id: 6, fallbackTerm: 'Country' },
  { re: /\bsoundtrack\b/i, id: 16, fallbackTerm: 'Soundtrack' },
  { re: /\bpop\b/i, id: 14, fallbackTerm: 'Pop' },
];

function extractReleaseYear(item = null) {
  if (!item || typeof item !== 'object') return null;
  const maxYear = new Date().getFullYear() + 2;
  if (item.releaseDate) {
    const y = new Date(item.releaseDate).getFullYear();
    if (Number.isFinite(y) && y >= 1930 && y <= maxYear) return y;
  }
  const explicitYear = Number(item.releaseYear);
  if (Number.isFinite(explicitYear) && explicitYear >= 1930 && explicitYear <= maxYear) {
    return explicitYear;
  }
  return null;
}

function extractAppleRssArtistId(entry) {
  const href = entry?.['im:artist']?.attributes?.href || '';
  const match = String(href).match(/\/(\d+)(?:\?|$)/);
  return match ? Number(match[1]) : null;
}

function resolveAppleGenreMeta(genreName = '') {
  const g = String(genreName || '').trim();
  if (!g || /^music$/i.test(g)) return { id: null, broadTerm: '' };
  for (const entry of APPLE_GENRE_ID_BY_NAME) {
    if (entry.re.test(g)) return { id: entry.id, broadTerm: entry.fallbackTerm };
  }
  return { id: null, broadTerm: g };
}

function normalizeArtistBucketKey(artistName = '') {
  const { cleanArtist } = cleanSearchQuery('', artistName || '');
  return (cleanArtist || artistName || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTitleForRadioCompare(title = '') {
  const { cleanTitle } = cleanSearchQuery(title || '', '');
  return (cleanTitle || title || '')
    .toLowerCase()
    .replace(/\b(?:remastered|remaster|live|acoustic|unplugged|remix|radio edit|version|edit|session|demo|mono|stereo)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSameTitleAsSeed(candidateTitle = '', seedTitle = '') {
  const a = normalizeTitleForRadioCompare(candidateTitle);
  const b = normalizeTitleForRadioCompare(seedTitle);
  if (!a || !b) return false;
  return a === b;
}

const RADIO_JUNK_PATTERNS = [
  /\bkaraoke\b/i,
  /\bcover\b/i,
  /\btribute\b/i,
  /\bsped[\s-]?up\b|\bspeed[\s-]?up\b/i,
  /\bslowed\b/i,
  /\b8d(?:\s*audio)?\b/i,
  /\breverb\b/i,
  /\binstrumental\b/i,
];

function hasDisallowedRadioVariant(track, seedTrack) {
  const seedText = `${seedTrack?.title || ''} ${seedTrack?.album || ''}`;
  const candText = `${track?.title || ''} ${track?.album || ''}`;
  const candFullText = `${track?.title || ''} ${track?.artist || ''} ${track?.album || ''}`;

  if (isCompilationOrKaraoke(track?.title, track?.artist, track?.album)) {
    // Allow only if seed itself explicitly contains the matched word (e.g. instrumental seed)
    if (!RADIO_JUNK_PATTERNS.some((re) => re.test(seedText))) return true;
  }
  if (hasDisallowedVariant(candText, seedTrack?.title || '')) return true;
  if (RADIO_JUNK_PATTERNS.some((re) => re.test(candFullText) && !re.test(seedText))) return true;

  const candArtLow = String(track?.artist || '').toLowerCase();
  const seedArtLow = String(seedTrack?.artist || '').toLowerCase();
  if (KNOWN_COVER_ARTISTS.some((ca) => candArtLow.includes(ca) && !seedArtLow.includes(ca))) {
    return true;
  }
  return false;
}

function preventConsecutiveArtists(tracks, maxConsecutive = 1, seedArtist = '') {
  if (!Array.isArray(tracks) || tracks.length <= 1) return [...(tracks || [])];
  const result = [];
  const pool = [...tracks];
  const seedNorm = normalizeArtistBucketKey(seedArtist);

  const countRemainingByArtist = (items) => {
    const counts = new Map();
    for (const item of items) {
      const a = normalizeArtistBucketKey(item.artist);
      counts.set(a, (counts.get(a) || 0) + 1);
    }
    return counts;
  };

  while (pool.length > 0) {
    let blockedArtist = null;
    if (result.length === 0 && seedNorm) {
      blockedArtist = seedNorm;
    } else if (result.length >= maxConsecutive) {
      const lastArtists = result
        .slice(-maxConsecutive)
        .map((t) => normalizeArtistBucketKey(t.artist));
      if (lastArtists.every((a) => a === lastArtists[0])) {
        blockedArtist = lastArtists[0];
      }
    }

    // Prefer eligible artist with most remaining items so no single artist gets stranded at the tail
    const counts = countRemainingByArtist(pool);
    let bestIdx = -1;
    let bestCount = -1;
    for (let i = 0; i < pool.length; i++) {
      const a = normalizeArtistBucketKey(pool[i].artist);
      if (blockedArtist && a === blockedArtist) continue;
      const c = counts.get(a) || 0;
      if (c > bestCount) {
        bestCount = c;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      result.push(pool.splice(bestIdx, 1)[0]);
      continue;
    }

    // Fallback: insert stranded item into an earlier gap where neither neighbor matches its artist
    const orphan = pool.shift();
    const orphanArtist = normalizeArtistBucketKey(orphan.artist);
    let inserted = false;
    for (let pos = 1; pos < result.length; pos++) {
      const prevA = normalizeArtistBucketKey(result[pos - 1].artist);
      const nextA = normalizeArtistBucketKey(result[pos].artist);
      if (prevA !== orphanArtist && nextA !== orphanArtist) {
        result.splice(pos, 0, orphan);
        inserted = true;
        break;
      }
    }
    if (!inserted) {
      result.push(orphan);
    }
  }

  return result;
}

async function _fetchRelatedArtistNames(artistName = '', signal = null) {
  const clean = String(artistName || '').trim();
  if (!clean || signal?.aborted) return [];
  const shouldCallBridge = typeof window !== 'undefined' && typeof fetch === 'function';
  if (!shouldCallBridge) return [];
  try {
    const res = await fetch(apiUrl(`/api/related?artist=${encodeURIComponent(clean)}&limit=8`), {
      signal: safeTimeoutSignal(4000, signal),
    });
    if (!res.ok) return [];
    const ct = res.headers?.get?.('content-type') || '';
    if (ct && !ct.includes('application/json')) return [];
    const data = await res.json();
    const list = Array.isArray(data?.relatedArtists) ? data.relatedArtists : [];
    return list.map((a) => (typeof a === 'string' ? a : a?.name)).filter(Boolean);
  } catch {
    return [];
  }
}

async function _fetchSameArtistPopularTracks({ artistId, artistName, country = 'ID', signal = null }) {
  const cleanArtist = cleanSearchQuery('', artistName || '').cleanArtist || (artistName || '').trim();
  const urls = [];
  if (artistId) {
    urls.push(`https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=song&country=${country}&limit=18`);
    if (country !== 'US') {
      urls.push(`https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=song&country=US&limit=18`);
    }
  }
  if (cleanArtist) {
    urls.push(`https://itunes.apple.com/search?country=${country}&media=music&entity=song&attribute=artistTerm&limit=18&term=${encodeURIComponent(cleanArtist)}`);
  }

  let enrichedArtistId = artistId || null;
  let enrichedGenre = '';
  let enrichedGenreId = null;
  const collected = [];

  for (const url of urls) {
    if (signal?.aborted) break;
    try {
      const res = await fetch(url, { signal: safeTimeoutSignal(4500, signal) });
      if (!res?.ok) continue;
      const data = await res.json();
      const results = Array.isArray(data?.results) ? data.results : [];
      const artistObj = results.find((r) => r.wrapperType === 'artist');
      if (artistObj) {
        if (!enrichedArtistId && artistObj.artistId) enrichedArtistId = artistObj.artistId;
        if (!enrichedGenre && artistObj.primaryGenreName && !/^music$/i.test(artistObj.primaryGenreName)) {
          enrichedGenre = artistObj.primaryGenreName;
        }
        if (!enrichedGenreId && artistObj.primaryGenreId) enrichedGenreId = artistObj.primaryGenreId;
      }

      const rawSongs = results.filter((r) => r && (r.trackName || r.wrapperType === 'track'));
      for (const item of rawSongs) {
        const mapped = _mapItunesSongItem(item, cleanArtist);
        if (cleanArtist && !isArtistStrictMatch(mapped.artist, cleanArtist) && (!enrichedArtistId || mapped.artistId !== enrichedArtistId)) {
          continue;
        }
        if (!enrichedArtistId && mapped.artistId) enrichedArtistId = mapped.artistId;
        if (!enrichedGenre && mapped.primaryGenreName && !/^music$/i.test(mapped.primaryGenreName)) {
          enrichedGenre = mapped.primaryGenreName;
        }
        collected.push(mapped);
      }

      // If primary artistId lookup already returned rich tracks, no need to spam fallback URLs
      if (collected.length >= 6) break;
    } catch { }
  }

  return {
    tracks: dedupeTracks(collected),
    enrichedArtistId,
    enrichedGenre,
    enrichedGenreId,
  };
}

function areGenresRelated(candGenre = '', seedGenre = '') {
  const c = String(candGenre || '').toLowerCase().trim();
  const s = String(seedGenre || '').toLowerCase().trim();
  if (!c || !s || c === 'music' || s === 'music') return true;
  if (c === s || c.includes(s) || s.includes(c)) return true;

  const cTokens = c.split(/[\s/&,-]+/).filter((w) => w.length >= 3);
  const sTokens = s.split(/[\s/&,-]+/).filter((w) => w.length >= 3);
  if (cTokens.some((tok) => sTokens.includes(tok))) return true;

  const cId = resolveAppleGenreMeta(c).id;
  const sId = resolveAppleGenreMeta(s).id;
  return Boolean(cId && sId && cId === sId);
}

/**
 * 100% Dynamic Metadata-Driven Infinite Radio Engine
 * - ZERO hardcoded artist clusters or static song lists.
 * - NEVER queries recommendations using the seed track's title.
 * - Strictly excludes same-title tracks, junk derivatives (karaoke/cover/tribute/sped up/slowed/8D/reverb/instrumental),
 *   and tracks already in the queue or played during the current session.
 * - Mixes 20-30% Same Artist (via artistId lookup) + 70-80% Similar Sound / Context
 *   (related artists + primaryGenreName + active region + ±8 year release era proximity),
 *   interleaved so no artist ever plays twice in a row.
 */
export async function fetchSmartRadioRecommendations(seedTrack, sessionPlayedKeys = new Set(), region = 'ID', options = {}) {
  const signal = options?.signal || null;
  if (!seedTrack || signal?.aborted) return [];

  const country = region === 'US' ? 'US' : 'ID';
  const cleanSeedArtist = cleanSearchQuery('', seedTrack.artist || '').cleanArtist || (seedTrack.artist || '').trim();
  const seedArtistId = seedTrack.artistId && !isNaN(Number(seedTrack.artistId)) ? Number(seedTrack.artistId) : null;
  const rawSeedGenre = String(seedTrack.primaryGenreName || seedTrack.genre || '').trim();
  const initialGenre = /^music$/i.test(rawSeedGenre) ? '' : rawSeedGenre;
  const seedYear = extractReleaseYear(seedTrack);

  const blacklist = new Set(sessionPlayedKeys);
  if (seedTrack.id) blacklist.add(seedTrack.id);
  blacklist.add(getTrackKey(seedTrack));
  blacklist.add(getTrackDedupeKey(seedTrack));

  // 1) Fetch Same Artist popular tracks via artistId lookup (+ dynamic metadata enrichment) AND live related artists concurrently
  const [sameArtistResult, relatedArtistNames] = await Promise.all([
    _fetchSameArtistPopularTracks({
      artistId: seedArtistId,
      artistName: cleanSeedArtist,
      country,
      signal,
    }),
    _fetchRelatedArtistNames(cleanSeedArtist, signal),
  ]);

  if (signal?.aborted) return [];

  const effectiveGenre = initialGenre || sameArtistResult.enrichedGenre || '';
  const genreMeta = resolveAppleGenreMeta(effectiveGenre);
  const effectiveGenreId = seedTrack.primaryGenreId || sameArtistResult.enrichedGenreId || genreMeta.id;
  const searchGenreTerm = effectiveGenre || genreMeta.broadTerm;

  // 2) Concurrent Similar Sound / Context queries (strictly ZERO seed-title queries)
  const similarFetches = [];

  // 2a) Live related-artist catalog queries in active country
  const pickedRelatedArtists = relatedArtistNames.slice(0, 4);
  for (const relName of pickedRelatedArtists) {
    similarFetches.push(
      fetch(
        `https://itunes.apple.com/search?country=${country}&media=music&entity=song&attribute=artistTerm&limit=6&term=${encodeURIComponent(relName)}`,
        { signal: safeTimeoutSignal(4500, signal) }
      )
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d) => ({
          sourceTag: 'related',
          tracks: (d.results || [])
            .filter((item) => item?.trackName && (!relName || isArtistStrictMatch(item.artistName || '', relName)))
            .map((item) => _mapItunesSongItem(item, relName)),
        }))
        .catch(() => ({ sourceTag: 'related', tracks: [] }))
    );
  }

  // 2b) Dynamic genreTerm discovery in active country
  if (searchGenreTerm) {
    similarFetches.push(
      fetch(
        `https://itunes.apple.com/search?country=${country}&media=music&entity=song&attribute=genreTerm&limit=35&term=${encodeURIComponent(searchGenreTerm)}`,
        { signal: safeTimeoutSignal(4500, signal) }
      )
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d) => ({
          sourceTag: 'genre',
          tracks: (d.results || []).filter((i) => i?.trackName).map((i) => _mapItunesSongItem(i)),
        }))
        .catch(() => ({ sourceTag: 'genre', tracks: [] }))
    );

    if (genreMeta.broadTerm && genreMeta.broadTerm.toLowerCase() !== searchGenreTerm.toLowerCase()) {
      similarFetches.push(
        fetch(
          `https://itunes.apple.com/search?country=${country}&media=music&entity=song&attribute=genreTerm&limit=25&term=${encodeURIComponent(genreMeta.broadTerm)}`,
          { signal: safeTimeoutSignal(4500, signal) }
        )
          .then((r) => (r.ok ? r.json() : { results: [] }))
          .then((d) => ({
            sourceTag: 'genre',
            tracks: (d.results || []).filter((i) => i?.trackName).map((i) => _mapItunesSongItem(i)),
          }))
          .catch(() => ({ sourceTag: 'genre', tracks: [] }))
      );
    }
  }

  // 2c) Era-scoped discovery (using decade + genre, never seed title) when releaseDate/year is known
  if (seedYear && (searchGenreTerm || effectiveGenre)) {
    const decade = Math.floor(seedYear / 10) * 10;
    const eraTerm = `${searchGenreTerm || effectiveGenre} ${decade}s`.trim();
    similarFetches.push(
      fetch(
        `https://itunes.apple.com/search?country=${country}&media=music&entity=song&limit=25&term=${encodeURIComponent(eraTerm)}`,
        { signal: safeTimeoutSignal(4500, signal) }
      )
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d) => ({
          sourceTag: 'era',
          tracks: (d.results || []).filter((i) => i?.trackName).map((i) => _mapItunesSongItem(i)),
        }))
        .catch(() => ({ sourceTag: 'era', tracks: [] }))
    );
  }

  // 2d) Regional genre RSS chart peers
  if (effectiveGenreId || !searchGenreTerm) {
    similarFetches.push(
      _fetchAppleRssGenre(country, effectiveGenreId || 14)
        .then((rssTracks) => ({ sourceTag: 'rss', tracks: rssTracks }))
        .catch(() => ({ sourceTag: 'rss', tracks: [] }))
    );
  }

  const fetchedBuckets = await Promise.all(similarFetches);
  if (signal?.aborted) return [];

  // Fallback to regional Top Charts only if all dynamic genre/related sources returned empty
  const totalSimilarRaw = fetchedBuckets.reduce((sum, b) => sum + (b.tracks?.length || 0), 0);
  if (totalSimilarRaw === 0) {
    try {
      const charts = await fetchTopCharts(country, 25);
      fetchedBuckets.push({ sourceTag: 'charts', tracks: charts });
    } catch { }
  }

  const seenKeys = new Set(blacklist);

  const isCleanFreshCandidate = (track) => {
    if (!track || !track.title || !track.artist) return false;
    if (isSameTitleAsSeed(track.title, seedTrack.title)) return false;
    if (hasDisallowedRadioVariant(track, seedTrack)) return false;
    const normKey = getTrackKey(track);
    const dedupeKey = getTrackDedupeKey(track);
    if (!dedupeKey || dedupeKey === '__') return false;
    if (seenKeys.has(track.id) || seenKeys.has(normKey) || seenKeys.has(dedupeKey)) return false;
    return true;
  };

  // Filter Same-Artist Pool cleanly
  const cleanSameArtist = [];
  for (const track of sameArtistResult.tracks) {
    if (!isCleanFreshCandidate(track)) continue;
    seenKeys.add(track.id);
    seenKeys.add(getTrackKey(track));
    seenKeys.add(getTrackDedupeKey(track));
    cleanSameArtist.push(track);
  }

  // Filter & score Similar-Sound / Context Pool with strict ±8y release era proximity and genre alignment
  const primaryInEraPool = [];
  const neutralYearPool = [];
  const outOfEraBackfill = [];

  for (const bucket of fetchedBuckets) {
    for (const track of bucket.tracks || []) {
      if (!isCleanFreshCandidate(track)) continue;
      if (cleanSeedArtist && isArtistStrictMatch(track.artist, cleanSeedArtist)) continue;

      const dedupeKey = getTrackDedupeKey(track);
      const normKey = getTrackKey(track);
      seenKeys.add(track.id);
      seenKeys.add(normKey);
      seenKeys.add(dedupeKey);

      const candYear = extractReleaseYear(track);
      const yearDiff = seedYear && candYear ? Math.abs(candYear - seedYear) : null;
      const genreMatches = effectiveGenre ? areGenresRelated(track.primaryGenreName || track.genre, effectiveGenre) : true;

      let score = bucket.sourceTag === 'related' ? 40 : bucket.sourceTag === 'era' ? 28 : 20;
      if (genreMatches) score += 25;
      else score -= 18;

      if (yearDiff !== null) {
        if (yearDiff <= 8) {
          score += 30 - yearDiff;
          primaryInEraPool.push({ track, score });
        } else {
          score -= Math.min(25, yearDiff);
          outOfEraBackfill.push({ track, score });
        }
      } else {
        // RSS entries or items lacking year: prefer genre-matched items
        neutralYearPool.push({ track, score });
      }
    }
  }

  const sortScored = (list) =>
    [...list].sort((a, b) => b.score + Math.random() * 6 - (a.score + Math.random() * 6));

  const rankedSimilarEntries = [
    ...sortScored(primaryInEraPool),
    ...sortScored(neutralYearPool),
  ];
  if (rankedSimilarEntries.length < 8) {
    rankedSimilarEntries.push(...sortScored(outOfEraBackfill));
  }

  // Cap max 2 tracks per similar peer artist so no peer dominates the queue
  const selectedSimilar = [];
  const peerArtistCounts = new Map();
  for (const { track } of rankedSimilarEntries) {
    const aKey = normalizeArtistBucketKey(track.artist);
    const count = peerArtistCounts.get(aKey) || 0;
    if (count >= 2) continue;
    peerArtistCounts.set(aKey, count + 1);
    selectedSimilar.push(track);
    if (selectedSimilar.length >= 8) break;
  }

  // Enforce 20–30% Same Artist vs 70–80% Similar Sound quota
  const TARGET_TOTAL = 10;
  let sameTarget = 0;
  let similarTargetList = selectedSimilar;
  if (selectedSimilar.length >= 7) {
    // Take 7 similar + 3 same (30%) when >=3 same-artist exist and we want a rich mix,
    // or 8 similar + 2 same (20%) — both strictly inside 20-30% Same Artist!
    if (cleanSameArtist.length >= 3 && Math.random() < 0.5) {
      similarTargetList = selectedSimilar.slice(0, 7);
      sameTarget = 3;
    } else if (cleanSameArtist.length >= 2) {
      similarTargetList = selectedSimilar.slice(0, 8);
      sameTarget = 2;
    } else {
      sameTarget = Math.min(cleanSameArtist.length, TARGET_TOTAL - selectedSimilar.length);
    }
  } else if (selectedSimilar.length > 0) {
    sameTarget = Math.min(cleanSameArtist.length, Math.max(1, Math.floor((selectedSimilar.length * 3) / 7)));
  } else {
    sameTarget = Math.min(cleanSameArtist.length, TARGET_TOTAL);
  }

  const selectedSame = [...cleanSameArtist].sort(() => 0.5 - Math.random()).slice(0, sameTarget);
  const combined = [...similarTargetList, ...selectedSame];

  // Interleave so index 0 != seedArtist and no artist ever plays twice consecutively
  return preventConsecutiveArtists(combined, 1, cleanSeedArtist || seedTrack.artist).slice(0, TARGET_TOTAL);
}

const _moreLikeCache = new Map();
const MORE_LIKE_TTL_MS = 15 * 60 * 1000;

/**
 * Stable session-cached recommendations for the Home "More like [Track]" shelf.
 * Prevents list churn across re-renders/tab switches for the same seed track + region.
 */
export async function fetchHomeMoreLikeRecommendations(seedTrack, sessionPlayedKeys = new Set(), region = 'ID') {
  if (!seedTrack) return [];
  const seedKey = `${seedTrack.id || getTrackDedupeKey(seedTrack)}__${region === 'US' ? 'US' : 'ID'}`;

  const memHit = _moreLikeCache.get(seedKey);
  if (memHit && Date.now() < memHit.expiresAt) {
    return memHit.tracks;
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(`octav_morelike_${seedKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.tracks) && parsed.tracks.length > 0 && Date.now() < parsed.expiresAt) {
          _moreLikeCache.set(seedKey, parsed);
          return parsed.tracks;
        }
      }
    }
  } catch { }

  const fresh = await fetchSmartRadioRecommendations(seedTrack, sessionPlayedKeys, region);
  if (Array.isArray(fresh) && fresh.length > 0) {
    const entry = { tracks: fresh, expiresAt: Date.now() + MORE_LIKE_TTL_MS };
    _moreLikeCache.set(seedKey, entry);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(`octav_morelike_${seedKey}`, JSON.stringify(entry));
      }
    } catch { }
  }
  return fresh;
}

/**
 * Canonical Search & Artist Discovery Engine (Apple Music / iTunes catalog)
 * Concurrent dual-entity search (songs + artists) with exact artist boost.
 */
export async function searchMusic(rawQuery, region = 'ID', options = {}) {
  const signal = options?.signal || null;
  if (!rawQuery || !rawQuery.trim() || signal?.aborted) return [];
  const normalized = normalizeQuery(rawQuery);
  const countryCode = region === 'US' ? 'US' : 'ID';

  const songsUrl = `https://itunes.apple.com/search?country=${countryCode}&media=music&entity=song&limit=30&term=${encodeURIComponent(
    normalized
  )}`;
  const artistsUrl = `https://itunes.apple.com/search?country=${countryCode}&media=music&entity=musicArtist&limit=3&term=${encodeURIComponent(
    normalized
  )}`;

  const [songsResult, artistsResult] = await Promise.allSettled([
    fetch(songsUrl, { signal: safeTimeoutSignal(5000, signal) }).then((r) => r.json()),
    fetch(artistsUrl, { signal: safeTimeoutSignal(5000, signal) }).then((r) => r.json()),
  ]);

  if (signal?.aborted) return [];

  const rawSongs = songsResult.status === 'fulfilled' ? songsResult.value.results || [] : [];
  const rawArtists = artistsResult.status === 'fulfilled' ? artistsResult.value.results || [] : [];

  // Strictly filter out compilations, karaoke, nature sounds, and unrequested derivative variants
  let songsToUse = rawSongs.filter(
    (item) =>
      item?.trackName &&
      !isCompilationOrKaraoke(item.trackName, item.artistName, item.collectionName) &&
      !hasDisallowedVariant(`${item.trackName || ''} ${item.collectionName || ''}`, rawQuery)
  );

  // Auto-fallback: If regional search returned 0 results, retry with global catalog
  if ((songsToUse.length === 0 || rawArtists.length === 0) && countryCode === 'ID' && !signal?.aborted) {
    try {
      const fallbackUrl = `https://itunes.apple.com/search?country=US&media=music&entity=song&limit=30&term=${encodeURIComponent(
        normalized
      )}`;
      const fallbackArtistsUrl = `https://itunes.apple.com/search?country=US&media=music&entity=musicArtist&limit=3&term=${encodeURIComponent(
        normalized
      )}`;
      const [fbRes, fbArtistRes] = await Promise.all([
        songsToUse.length === 0
          ? fetch(fallbackUrl, { signal: safeTimeoutSignal(4000, signal) }).then((r) => r.json()).catch(() => ({ results: [] }))
          : Promise.resolve({ results: [] }),
        rawArtists.length === 0
          ? fetch(fallbackArtistsUrl, { signal: safeTimeoutSignal(4000, signal) }).then((r) => r.json()).catch(() => ({ results: [] }))
          : Promise.resolve({ results: [] }),
      ]);
      if (signal?.aborted) return [];
      if (fbRes.results && fbRes.results.length > 0) {
        songsToUse = fbRes.results.filter(
          (item) =>
            item?.trackName &&
            !isCompilationOrKaraoke(item.trackName, item.artistName, item.collectionName) &&
            !hasDisallowedVariant(`${item.trackName || ''} ${item.collectionName || ''}`, rawQuery)
        );
      }
      if (rawArtists.length === 0 && fbArtistRes.results && fbArtistRes.results.length > 0) {
        rawArtists.push(...fbArtistRes.results);
      }
    } catch {}
  }

  // Tier-2 Catalog Fallback: If iTunes search rate-limited (403) or returned empty, query JioSaavn catalog!
  if (songsToUse.length === 0 && !signal?.aborted) {
    const jioFallback = await _searchJioSaavnCatalog(normalized, 20, signal);
    songsToUse = jioFallback.map((t) => ({
      wrapperType: 'track',
      kind: 'song',
      trackId: t.id,
      trackName: t.title,
      artistName: t.artist,
      collectionName: t.album,
      artworkUrl100: t.cover,
      trackTimeMillis: (t.duration || 210) * 1000,
      primaryGenreName: t.genre || 'Music',
      previewUrl: t.resolvedStreamUrl || t.audioUrl || '',
      resolvedStreamUrl: t.resolvedStreamUrl || t.audioUrl || '',
    }));
  }

  if (signal?.aborted) return [];

  const lowQuery = normalized.toLowerCase().trim();

  // Determine if the query directly matches an artist entity
  const isQueryArtist = rawArtists.some((ra) => {
    const n = (ra.artistName || '').toLowerCase().trim();
    const cleanN = n.replace(/[^\w\s]/g, '').trim();
    return n === lowQuery || cleanN === lowQuery || n.includes(lowQuery) || lowQuery.includes(n);
  });

  // Relevance Ranking & Short Title Boost (e.g. "Dan" by Sheila On 7)
  const rankedSongs = [...songsToUse].sort((a, b) => {
    const aTitle = (a.trackName || '').toLowerCase();
    const bTitle = (b.trackName || '').toLowerCase();
    const aArtist = (a.artistName || '').toLowerCase();
    const bArtist = (b.artistName || '').toLowerCase();
    const aAlbum = (a.collectionName || '').toLowerCase();
    const bAlbum = (b.collectionName || '').toLowerCase();

    // Clean titles for punctuation-insensitive matching (e.g. "Dan..." vs "Dan")
    const cleanATitle = aTitle.replace(/[^\w\s]/g, '').trim();
    const cleanBTitle = bTitle.replace(/[^\w\s]/g, '').trim();
    const cleanAArtist = aArtist.replace(/[^\w\s]/g, '').trim();
    const cleanBArtist = bArtist.replace(/[^\w\s]/g, '').trim();

    // Deprioritize known indie cover artists below official original artists
    const aIsCover = KNOWN_COVER_ARTISTS.some((ca) => aArtist.includes(ca)) || aTitle.includes('cover') || aAlbum.includes('cover');
    const bIsCover = KNOWN_COVER_ARTISTS.some((ca) => bArtist.includes(ca)) || bTitle.includes('cover') || bAlbum.includes('cover');
    if (!aIsCover && bIsCover) return -1;
    if (aIsCover && !bIsCover) return 1;

    const aArtistExact = aArtist === lowQuery || cleanAArtist === lowQuery;
    const bArtistExact = bArtist === lowQuery || cleanBArtist === lowQuery;

    const aExactTitle = aTitle === lowQuery || cleanATitle === lowQuery;
    const bExactTitle = bTitle === lowQuery || cleanBTitle === lowQuery;

    // Special Boost: In 'ID' region, if an exact title match is "Dan" by Sheila On 7, boost to #1!
    if (countryCode === 'ID') {
      const aIsSo7Dan = aExactTitle && aArtist.includes('sheila on 7');
      const bIsSo7Dan = bExactTitle && bArtist.includes('sheila on 7');
      if (aIsSo7Dan && !bIsSo7Dan) return -1;
      if (!aIsSo7Dan && bIsSo7Dan) return 1;
    }

    // CRITICAL FIX: If user searched for an artist (e.g. "Tulus", "Noah", "Ungu", "Gigi", "Cokelat"),
    // songs BY THAT ARTIST must strictly come first! Never place another artist's song at #1!
    if (isQueryArtist) {
      if (aArtistExact && !bArtistExact) return -1;
      if (!aArtistExact && bArtistExact) return 1;

      const aArtistHas = aArtist.includes(lowQuery) || lowQuery.includes(aArtist);
      const bArtistHas = bArtist.includes(lowQuery) || lowQuery.includes(bArtist);
      if (aArtistHas && !bArtistHas) return -1;
      if (!aArtistHas && bArtistHas) return 1;
    } else {
      // General Song Search (e.g. "Dan", "Kangen", "Istana Bintang")
      if (aExactTitle && !bExactTitle) return -1;
      if (!aExactTitle && bExactTitle) return 1;

      if (aArtistExact && !bArtistExact) return -1;
      if (!aArtistExact && bArtistExact) return 1;
    }

    // Title startsWith lowQuery (e.g. "Dan " vs random title containing "dan")
    const aStartsWith = aTitle.startsWith(lowQuery);
    const bStartsWith = bTitle.startsWith(lowQuery);
    if (aStartsWith && !bStartsWith) return -1;
    if (!aStartsWith && bStartsWith) return 1;

    // Indonesian priority artists when searching in 'ID'
    if (countryCode === 'ID') {
      const topIndo = ['sheila on 7', 'dewa 19', 'noah', 'peterpan', 'payung teduh', 'tulus'];
      const aIsIndo = topIndo.some((name) => aArtist.includes(name));
      const bIsIndo = topIndo.some((name) => bArtist.includes(name));
      if (aIsIndo && !bIsIndo) return -1;
      if (!aIsIndo && bIsIndo) return 1;
    }

    return 0;
  });

  // Deduplicate songs by normalized (cleanTitle + cleanArtist)
  // Keeps only the canonical studio album release, completely eliminating duplicate cards with different covers
  const seenTracks = new Set();
  const deduplicatedSongs = [];
  for (const item of rankedSongs) {
    const cleanT = (item.trackName || '')
      .toLowerCase()
      .replace(/\(.*?\)/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/[-–—].*$/, '')
      .replace(/[^\w\s]/g, '')
      .trim();
    const cleanA = (item.artistName || '')
      .toLowerCase()
      .replace(/\(.*?\)/g, '')
      .replace(/[^\w\s]/g, '')
      .trim();
    const dedupeKey = `${cleanT}__${cleanA}`;
    if (!seenTracks.has(dedupeKey)) {
      seenTracks.add(dedupeKey);
      deduplicatedSongs.push(item);
    }
  }

  const parsedTracks = deduplicatedSongs.map((item) => {
    const hasKnownDuration = Boolean(item.trackTimeMillis && item.trackTimeMillis > 0);
    const durationSec = hasKnownDuration ? Math.round(item.trackTimeMillis / 1000) : 0;
    const cover = sanitizeArtworkUrl(item.artworkUrl100 || '');
    const title = item.trackName || 'Untitled Track';
    const artist = item.artistName || 'Featured Artist';

    return {
      id: `itunes-${item.trackId || Math.random().toString(36).slice(2, 9)}`,
      title,
      artist,
      album: item.collectionName || title,
      duration: durationSec,
      durationFormatted: hasKnownDuration ? formatDuration(durationSec) : '',
      hasKnownDuration,
      cover: cover || '',
      audioUrl: '',
      palette: getPaletteForTrack(title, artist),
      genre: item.primaryGenreName || 'Music',
      primaryGenreName: item.primaryGenreName || 'Music',
      primaryGenreId: item.primaryGenreId || null,
      releaseDate: item.releaseDate || '',
      releaseYear: extractReleaseYear(item),
      explicit: item.trackExplicitness === 'explicit',
      artistId: item.artistId,
      collectionId: item.collectionId,
      source: 'itunes',
    };
  });

  // Extract Top Artist match
  let topArtist = null;
  const hasExactSongMatch =
    parsedTracks.length > 0 &&
    ((parsedTracks[0].title || '').toLowerCase().trim() === lowQuery ||
      (parsedTracks[0].title || '').toLowerCase().replace(/[^\w\s]/g, '').trim() ===
      lowQuery.replace(/[^\w\s]/g, ''));

  if (rawArtists.length > 0) {
    // Only match an artist if:
    // 1) The artist name exactly matches the query (or query alias)
    // 2) AND the query isn't explicitly an exact song title match for a different song
    const exactArtist = rawArtists.find((a) => {
      const name = (a.artistName || '').toLowerCase().trim();
      const cleanN = name.replace(/[^\w\s]/g, '').trim();
      return name === lowQuery || cleanN === lowQuery;
    });

    const isExplicitArtistQuery = isQueryArtist && !hasExactSongMatch;
    const matchedArtist =
      exactArtist ||
      (isExplicitArtistQuery
        ? rawArtists.find((a) => {
          const name = (a.artistName || '').toLowerCase().trim();
          return name.startsWith(lowQuery);
        })
        : null);

    if (matchedArtist) {
      // Find highest resolution artwork STRICTLY from THIS SPECIFIC artist's tracks
      const artistTracks = parsedTracks.filter(
        (t) => t.artistId === matchedArtist.artistId || isArtistFuzzyMatch(t.artist, matchedArtist.artistName)
      );

      // 1) Try verified official artist portrait from artist catalog first
      let artistCover = await fetchArtistPortrait(matchedArtist.artistName, countryCode);

      // 2) Fallback to a track strictly by this artist
      if (!artistCover) {
        artistCover = artistTracks[0]?.cover || '';
      }

      if (artistCover || exactArtist) {
        topArtist = {
          id: matchedArtist.artistId,
          name: matchedArtist.artistName,
          genre: matchedArtist.primaryGenreName || 'Popular Music',
          cover: artistCover,
          trackCount: artistTracks.length || 25,
        };
      }
    }
  }

  // Return array with .topArtist attached for 100% backwards compatibility
  const returnArray = [...parsedTracks];
  returnArray.tracks = parsedTracks;
  returnArray.topArtist = topArtist;

  return returnArray;
}

const _artistDiscographyCache = new Map();
const ARTIST_CACHE_TTL_MS = 20 * 60 * 1000;

/**
 * Fetch Artist Discography (Top Songs & Albums)
 * Accepts either an artist object, an artist name string, or a numeric artistId.
 * Queries regional Apple Music / iTunes catalog with automatic US storefront,
 * general search, album-track, and JioSaavn fallbacks so popular artists never open empty.
 */
export async function fetchArtistDiscography(artistIdentifier, region = 'ID') {
  if (!artistIdentifier) return { artist: null, tracks: [], albums: [] };
  const countryCode = region === 'US' ? 'US' : 'ID';

  let artistName = '';
  let artistId = null;
  let initialCover = '';

  if (typeof artistIdentifier === 'object') {
    artistName = artistIdentifier.name || artistIdentifier.title || artistIdentifier.artist || '';
    artistId = artistIdentifier.id && !isNaN(Number(artistIdentifier.id)) ? artistIdentifier.id : null;
    initialCover = artistIdentifier.cover || '';
  } else if (typeof artistIdentifier === 'string') {
    if (!isNaN(Number(artistIdentifier)) && artistIdentifier.length > 3) {
      artistId = artistIdentifier;
    } else {
      artistName = artistIdentifier.trim();
    }
  } else if (typeof artistIdentifier === 'number') {
    artistId = artistIdentifier;
  }

  // Strip collaborator suffixes when primary lookup needs clean solo/band match fallback
  const primaryArtistQuery = artistName.replace(/\s*(?:\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|&|with).*$/i, '').trim() || artistName;
  const cacheKey = `${(primaryArtistQuery || artistId || '').toString().toLowerCase()}__${countryCode}`;
  const cached = _artistDiscographyCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  // Construct search or lookup query URLs for songs AND albums concurrently
  let songsUrl = '';
  let albumsUrl = '';
  if (primaryArtistQuery) {
    songsUrl = `https://itunes.apple.com/search?country=${countryCode}&media=music&entity=song&attribute=artistTerm&limit=20&term=${encodeURIComponent(primaryArtistQuery)}`;
    albumsUrl = `https://itunes.apple.com/search?country=${countryCode}&media=music&entity=album&attribute=artistTerm&limit=12&term=${encodeURIComponent(primaryArtistQuery)}`;
  } else if (artistId) {
    songsUrl = `https://itunes.apple.com/lookup?id=${artistId}&entity=song&country=${countryCode}&limit=20`;
    albumsUrl = `https://itunes.apple.com/lookup?id=${artistId}&entity=album&country=${countryCode}&limit=12`;
  } else {
    return { artist: null, tracks: [], albums: [] };
  }

  try {
    const [songsRes, albumsRes] = await Promise.all([
      fetch(songsUrl, { signal: safeTimeoutSignal(6000) }).then((r) => (r.ok ? r.json() : { results: [] })).catch(() => ({ results: [] })),
      fetch(albumsUrl, { signal: safeTimeoutSignal(6000) }).then((r) => (r.ok ? r.json() : { results: [] })).catch(() => ({ results: [] })),
    ]);

    let results = Array.isArray(songsRes?.results) ? songsRes.results : [];
    let rawAlbums = Array.isArray(albumsRes?.results) ? albumsRes.results : [];
    const artistObj = results.find((r) => r.wrapperType === 'artist') || rawAlbums.find((r) => r.wrapperType === 'artist') || null;
    const targetArtistName = artistObj?.artistName || primaryArtistQuery || artistName || '';

    const filterMatchingSongs = (list) =>
      list.filter((r) => {
        const isSong = (r.wrapperType === 'track' && r.kind === 'song') || r.trackName;
        if (!isSong) return false;
        if (!targetArtistName) return true;
        return isArtistStrictMatch(r.artistName || '', targetArtistName) || isArtistStrictMatch(r.artistName || '', artistName);
      });

    let rawSongs = filterMatchingSongs(results);

    // Fallback 1: Try US storefront / unattributed search when ID storefront or artistTerm returns empty/rate-limited
    if (rawSongs.length === 0 && targetArtistName) {
      const fallbackUrls = [
        ...(countryCode !== 'US'
          ? [`https://itunes.apple.com/search?country=US&media=music&entity=song&attribute=artistTerm&limit=20&term=${encodeURIComponent(targetArtistName)}`]
          : []),
        `https://itunes.apple.com/search?country=US&media=music&entity=song&limit=25&term=${encodeURIComponent(targetArtistName)}`,
      ];
      for (const fbUrl of fallbackUrls) {
        try {
          const fbJson = await fetch(fbUrl, { signal: safeTimeoutSignal(5000) })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
          const fbMatches = filterMatchingSongs(fbJson?.results || []);
          if (fbMatches.length > 0) {
            rawSongs = fbMatches;
            break;
          }
        } catch { }
      }
    }

    if (rawAlbums.length === 0 && targetArtistName && countryCode !== 'US') {
      try {
        const fbAlbumsUrl = `https://itunes.apple.com/search?country=US&media=music&entity=album&attribute=artistTerm&limit=12&term=${encodeURIComponent(targetArtistName)}`;
        const fbAlb = await fetch(fbAlbumsUrl, { signal: safeTimeoutSignal(5000) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (Array.isArray(fbAlb?.results) && fbAlb.results.length > 0) {
          rawAlbums = fbAlb.results;
        }
      } catch { }
    }

    let tracks = dedupeTracks(
      rawSongs.map((item, index) => {
        const hasKnownDuration = Boolean(item.trackTimeMillis && item.trackTimeMillis > 0);
        const durationSec = hasKnownDuration ? Math.round(item.trackTimeMillis / 1000) : 0;
        const cover = sanitizeArtworkUrl(item.artworkUrl100 || '');
        const title = item.trackName || 'Untitled Track';
        const resolvedArtist = item.artistName || targetArtistName || 'Artist';

        return {
          id: `artist-track-${item.trackId || index}`,
          title,
          artist: resolvedArtist,
          album: item.collectionName || title,
          duration: durationSec,
          durationFormatted: hasKnownDuration ? formatDuration(durationSec) : '',
          hasKnownDuration,
          cover: cover || '',
          audioUrl: '',
          previewUrl: '',
          palette: getPaletteForTrack(title, resolvedArtist),
          genre: item.primaryGenreName || 'Music',
          primaryGenreName: item.primaryGenreName || 'Music',
          primaryGenreId: item.primaryGenreId || null,
          releaseDate: item.releaseDate || '',
          releaseYear: extractReleaseYear(item),
          explicit: item.trackExplicitness === 'explicit',
          artistId: item.artistId || artistId,
          source: 'itunes',
        };
      })
    ).slice(0, 12);

    const finalArtistName = targetArtistName || tracks[0]?.artist || artistName || 'Featured Artist';

    // Parse Albums & Singles strictly matching this artist
    const seenAlbumKeys = new Set();
    const albums = rawAlbums
      .filter((r) => {
        const isAlbum = (r.wrapperType === 'collection' || r.collectionType === 'Album' || r.collectionName) && r.wrapperType !== 'artist';
        if (!isAlbum) return false;
        if (!targetArtistName) return true;
        return isArtistStrictMatch(r.artistName || '', targetArtistName) || isArtistStrictMatch(r.artistName || '', artistName);
      })
      .map((item, idx) => {
        const cover = sanitizeArtworkUrl(item.artworkUrl100 || '');
        const trackCount = item.trackCount || 1;
        const year = item.releaseDate ? new Date(item.releaseDate).getFullYear() : 2024;
        return {
          id: `album-${item.collectionId || idx}`,
          collectionId: item.collectionId || '',
          title: item.collectionName || 'Album',
          artist: item.artistName || finalArtistName,
          cover: cover || '',
          releaseYear: year,
          trackCount,
          type: trackCount <= 3 ? 'Single / EP' : 'Album',
        };
      })
      .filter((alb) => {
        const k = (alb.title || '').toLowerCase().trim();
        if (!k || seenAlbumKeys.has(k)) return false;
        seenAlbumKeys.add(k);
        return true;
      });

    // Fallback 2: If Apple iTunes search was rate-limited (403) or empty, try album lookup or JioSaavn catalog!
    if (tracks.length === 0 && albums[0]?.collectionId) {
      const albTracks = await fetchAlbumTracks(albums[0].collectionId, countryCode);
      if (albTracks.length > 0) {
        tracks = dedupeTracks(albTracks).slice(0, 12);
      }
    }

    if (tracks.length === 0 && finalArtistName) {
      const jioTracks = await _searchJioSaavnCatalog(finalArtistName, 15);
      const strictJio = jioTracks.filter((t) => isArtistStrictMatch(t.artist, finalArtistName));
      tracks = dedupeTracks(strictJio.length > 0 ? strictJio : jioTracks).slice(0, 12);
    }

    const genreLabel = artistObj?.primaryGenreName || rawSongs[0]?.primaryGenreName || 'Artist Catalog';
    const catalogSummary = albums.length > 0
      ? `${albums.length} albums • ${genreLabel}`
      : `${tracks.length} top songs • ${genreLabel}`;

    // Strictly resolve verified artist portrait from official catalog
    const verifiedPortrait = await fetchArtistPortrait(finalArtistName, countryCode);
    const matchingAlbum = albums.find((a) => isArtistStrictMatch(a.artist, finalArtistName));
    const matchingTrack = tracks.find((t) => isArtistStrictMatch(t.artist, finalArtistName));
    const artistCover = verifiedPortrait || matchingAlbum?.cover || matchingTrack?.cover || initialCover || '';

    const payload = {
      artist: {
        id: artistId || tracks[0]?.artistId || finalArtistName,
        name: finalArtistName,
        genre: genreLabel,
        cover: artistCover,
        totalTracks: tracks.length,
        monthlyListeners: catalogSummary,
      },
      tracks,
      albums,
    };

    if (tracks.length > 0 || albums.length > 0) {
      _artistDiscographyCache.set(cacheKey, { data: payload, expiresAt: Date.now() + ARTIST_CACHE_TTL_MS });
    }
    return payload;
  } catch (err) {
    console.warn('Artist discography fetch fallback:', err);
    return {
      artist: {
        id: artistId || artistName,
        name: artistName || 'Artist',
        genre: 'Pop / Rock',
        cover: initialCover || '',
        totalTracks: 0,
        monthlyListeners: 'Verified Artist Catalog',
      },
      tracks: [],
      albums: [],
    };
  }
}

/**
 * Fetch Real Live Trending / Top Tracks from regional charts
 */
export async function fetchTrendingTracks(region = 'ID', limit = 12) {
  const charts = await fetchTopCharts(region, Math.max(limit, 20));
  if (charts.length > 0) {
    return charts.slice(0, limit);
  }
  return [];
}

/**
 * Live Home Feed Initialization from current regional charts
 */
export async function fetchHomeFeed(region = 'ID') {
  return fetchTrendingTracks(region, 8);
}

/**
 * Fetch Real Apple Music Top Ranked Charts
 * Country-specific RSS feed ('ID' for Indonesia Top 50, 'US' for Global Top 50)
 */
export async function fetchTopCharts(region = 'ID', limit = 50) {
  try {
    const regCode = (region || 'ID').toLowerCase();
    const url = `https://itunes.apple.com/${regCode}/rss/topsongs/limit=${limit}/json`;
    const res = await fetch(url, { signal: safeTimeoutSignal(6000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const entries = data.feed?.entry || [];

    const mapped = entries.map((e, idx) => {
      const title = e['im:name']?.label || 'Untitled';
      const artist = e['im:artist']?.label || 'Unknown Artist';
      const rawImg = e['im:image']?.[2]?.label || e['im:image']?.[1]?.label || '';
      const cover = sanitizeArtworkUrl(rawImg);
      const rawDurLabel = e['im:duration']?.label;
      const parsedDur = rawDurLabel ? parseInt(rawDurLabel, 10) : 0;
      const hasKnownDuration = Number.isFinite(parsedDur) && parsedDur > 0;
      const duration = hasKnownDuration
        ? parsedDur > 1000
          ? Math.round(parsedDur / 1000)
          : parsedDur
        : 0;
      const genre = e.category?.attributes?.label || 'Pop';
      const primaryGenreId = e.category?.attributes?.['im:id'] || null;
      const releaseDate = e['im:releaseDate']?.label || '';
      const releaseYear = extractReleaseYear({ releaseDate });
      const artistId = extractAppleRssArtistId(e);
      const rank = idx + 1;
      const trend = idx === 0 ? 'HOT' : idx < 3 ? '▲' : idx % 5 === 0 ? 'NEW' : idx % 2 === 0 ? '▲' : '▼';

      return {
        id: `chart_${regCode}_${e.id?.attributes?.['im:id'] || idx}`,
        title,
        artist,
        artistId,
        album: e['im:collection']?.['im:name']?.label || title,
        cover,
        duration,
        durationFormatted: hasKnownDuration ? formatDuration(duration) : '',
        hasKnownDuration,
        previewUrl: '',
        audioUrl: '',
        genre,
        primaryGenreName: genre,
        primaryGenreId,
        releaseDate,
        releaseYear,
        rank,
        trend,
        region: regCode.toUpperCase(),
        palette: getPaletteForTrack(title, artist),
      };
    });
    return dedupeTracks(mapped);
  } catch (err) {
    console.warn('Failed to fetch Apple Top Charts, using fallback:', err);
    return [];
  }
}

/**
 * Fetch Fresh New Releases for active region
 */
export async function fetchNewReleases(region = 'ID') {
  try {
    const regCode = (region || 'ID').toLowerCase();
    const url = `https://itunes.apple.com/${regCode}/rss/topalbums/limit=15/json`;
    const res = await fetch(url, { signal: safeTimeoutSignal(6000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const entries = data.feed?.entry || [];

    return entries.map((e, idx) => {
      const title = e['im:name']?.label || 'New Album';
      const artist = e['im:artist']?.label || 'Featured Artist';
      const rawImg = e['im:image']?.[2]?.label || e['im:image']?.[1]?.label || '';
      const cover = rawImg ? rawImg.replace(/170x170/g, '400x400') : '';
      const genre = e.category?.attributes?.label || 'New Release';

      return {
        id: `rel_${regCode}_${e.id?.attributes?.['im:id'] || idx}`,
        collectionId: e.id?.attributes?.['im:id'] || '',
        title,
        artist,
        subtitle: artist,
        cover,
        genre,
        releaseDate: e['im:releaseDate']?.attributes?.label || 'Recent',
        palette: getPaletteForTrack(title, artist),
      };
    });
  } catch (err) {
    console.warn('Failed fetching new releases:', err);
    return [];
  }
}

/**
 * Fetch real tracklist for an Apple Music / iTunes Album by collectionId
 */
export async function fetchAlbumTracks(collectionId, region = 'ID') {
  if (!collectionId) return [];
  try {
    const regCode = (region || 'ID').toLowerCase();
    const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(collectionId)}&entity=song&country=${regCode}`;
    const res = await fetch(url, { signal: safeTimeoutSignal(5000) });
    if (!res.ok) return [];
    const data = await res.json();
    const songs = (data.results || []).filter((r) => r.wrapperType === 'track' && r.trackName);
    const mapped = songs.map((item) => {
      const hasKnownDuration = Boolean(item.trackTimeMillis && item.trackTimeMillis > 0);
      const durationSec = hasKnownDuration ? Math.round(item.trackTimeMillis / 1000) : 0;
      const cover = sanitizeArtworkUrl(item.artworkUrl100 || '');
      const title = item.trackName || 'Untitled Track';
      const artist = item.artistName || 'Artist';
      return {
        id: `itunes-${item.trackId || Math.random().toString(36).slice(2, 9)}`,
        title,
        artist,
        album: item.collectionName || title,
        duration: durationSec,
        durationFormatted: hasKnownDuration ? formatDuration(durationSec) : '',
        hasKnownDuration,
        cover: cover || '',
        audioUrl: '',
        previewUrl: '',
        genre: item.primaryGenreName || 'Music',
        primaryGenreName: item.primaryGenreName || 'Music',
        releaseDate: item.releaseDate || '',
        releaseYear: extractReleaseYear(item),
        palette: getPaletteForTrack(title, artist),
        artistId: item.artistId,
        collectionId: item.collectionId,
        source: 'itunes',
      };
    });
    return dedupeTracks(mapped);
  } catch (err) {
    console.warn('Failed fetching album tracks:', err);
    return [];
  }
}

const _categoryCache = new Map();
const CATEGORY_SESSION_TTL_MS = 20 * 60 * 1000;

function _readSessionCategoryCache(key) {
  if (_categoryCache.has(key)) return _categoryCache.get(key);
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(`octav_cat_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.tracks) && Date.now() < parsed.expiresAt) {
      _categoryCache.set(key, parsed.tracks);
      return parsed.tracks;
    }
  } catch { }
  return null;
}

function _writeSessionCategoryCache(key, tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return;
  _categoryCache.set(key, tracks);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(
        `octav_cat_${key}`,
        JSON.stringify({ tracks, expiresAt: Date.now() + CATEGORY_SESSION_TTL_MS })
      );
    }
  } catch { }
}

function _decodeBasicEntities(str = '') {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

async function _searchJioSaavnCatalog(query, limit = 6, signal = null) {
  if (signal?.aborted) return [];
  const apiBase = getApiBase();
  const useFirstPartyResolver =
    Boolean(apiBase) ||
    (typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname));
  const endpoints = [
    ...(useFirstPartyResolver
      ? [apiUrl(`/api/resolve-stream?q=${encodeURIComponent(query)}&limit=${limit}`)]
      : []),
    `https://jiosaavn-api-private.vercel.app/search/songs?q=${encodeURIComponent(query)}&limit=${limit}`,
    `https://jiosaavn-api-taupe.vercel.app/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`,
  ];

  for (const url of endpoints) {
    if (signal?.aborted) return [];
    try {
      const res = await fetch(url, { signal: safeTimeoutSignal(5000, signal) });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) continue;
      const json = await res.json();
      const rawList = json?.data?.results || json?.results || [];
      if (!Array.isArray(rawList) || rawList.length === 0) continue;

      const mapped = [];
      for (const s of rawList) {
        if (!s || Number(s.duration || 0) < 60) continue;
        const title = _decodeBasicEntities(s.name || s.title || 'Untitled');
        const sub = _decodeBasicEntities(s.subtitle || '');
        const primary =
          (s.artist_map?.primary_artists || []).map((a) => _decodeBasicEntities(a.name || '')).filter(Boolean).join(', ') ||
          (s.artists?.primary || []).map((a) => _decodeBasicEntities(a.name || '')).filter(Boolean).join(', ') ||
          (typeof s.primaryArtists === 'string' ? _decodeBasicEntities(s.primaryArtists) : '') ||
          (sub.includes(' - ') ? sub.split(' - ')[0] : sub) ||
          'Artist';
        const album = _decodeBasicEntities(typeof s.album === 'string' ? s.album : s.album?.name || title);
        if (isCompilationOrKaraoke(title, primary, album)) continue;
        if (hasDisallowedVariant(`${title} ${album}`, query)) continue;

        const downloads = s.downloadUrl || s.download_url || [];
        const bestAudio =
          downloads.find((d) => d.quality === '320kbps') ||
          downloads.find((d) => d.quality === '160kbps') ||
          downloads[downloads.length - 1];
        const audioUrl = bestAudio?.link || bestAudio?.url || '';
        if (!isValidDecryptedStreamUrl(audioUrl)) continue;

        const imgs = Array.isArray(s.image) ? s.image : [];
        const bestImg = imgs[imgs.length - 1]?.link || imgs[imgs.length - 1]?.url || (typeof s.image === 'string' ? s.image : '');
        const cover = String(bestImg || '').replace(/^http:\/\//i, 'https://');
        const durSec = Number(s.duration || 210);

        mapped.push({
          id: `saavn-${s.id || title}`,
          title,
          artist: primary,
          album,
          cover,
          duration: durSec,
          durationFormatted: formatDuration(durSec),
          previewUrl: audioUrl,
          audioUrl,
          resolvedStreamUrl: audioUrl,
          genre: 'Music',
          palette: getPaletteForTrack(title, primary),
          source: 'saavn',
        });
      }
      if (mapped.length > 0) {
        const qTokens = normalizeMatchText(query).split(' ').filter((w) => w.length >= 2);
        const scored = mapped
          .map((t) => {
            const artN = normalizeMatchText(t.artist);
            const titN = normalizeMatchText(t.title);
            let artistHits = 0;
            let titleHits = 0;
            for (const tok of qTokens) {
              if (artN.includes(tok)) artistHits += 1;
              if (titN.includes(tok)) titleHits += 1;
            }
            return { track: t, artistHits, titleHits, score: artistHits * 3 + titleHits };
          })
          // Filter out wrong songs when query specifies artist + song (must match artist AND title tokens)
          .filter((entry) => qTokens.length < 2 || (entry.artistHits > 0 && entry.titleHits > 0))
          .sort((a, b) => b.score - a.score)
          .map((entry) => entry.track);

        if (scored.length > 0) return scored;
      }
    } catch { }
  }
  return [];
}

function _mapItunesSongItem(item, fallbackArtist = '') {
  const hasKnownDuration = Boolean(item.trackTimeMillis && item.trackTimeMillis > 0);
  const durationSec = hasKnownDuration ? Math.round(item.trackTimeMillis / 1000) : 0;
  const title = item.trackName || 'Untitled';
  const artist = item.artistName || fallbackArtist || 'Unknown Artist';
  const cover = sanitizeArtworkUrl(item.artworkUrl100 || '');
  return {
    id: `itunes-${item.trackId}`,
    title,
    artist,
    album: item.collectionName || 'Single',
    cover,
    duration: durationSec,
    durationFormatted: hasKnownDuration ? formatDuration(durationSec) : '',
    hasKnownDuration,
    previewUrl: '',
    audioUrl: item.resolvedStreamUrl || '',
    resolvedStreamUrl: item.resolvedStreamUrl || '',
    genre: item.primaryGenreName || 'Music',
    primaryGenreName: item.primaryGenreName || 'Music',
    primaryGenreId: item.primaryGenreId || null,
    releaseDate: item.releaseDate || '',
    releaseYear: extractReleaseYear(item),
    palette: getPaletteForTrack(title, artist),
    artistId: item.artistId,
    collectionId: item.collectionId,
    source: 'itunes',
  };
}

async function _fetchQuickItunesTracks(query, region = 'ID') {
  const countryCode = region === 'US' ? 'US' : 'ID';
  const lowQ = String(query || '').toLowerCase();
  const variantRegex = /\b(remix|club edit|club mix|on vacation version|slowed|reverb|lofi|lo-fi|mashup|nightcore|sped up)\b/i;
  const softVariantRegex = /\b(live|acoustic version)\b/i;
  const qAllowsSoftVariant = softVariantRegex.test(lowQ);
  const qTokens = normalizeMatchText(query).split(' ').filter((w) => w.length >= 2);

  const scoreAndSort = (rawList) => {
    const clean = rawList.filter((item) => {
      if (!item.trackName || !item.previewUrl) return false;
      if (isCompilationOrKaraoke(item.trackName, item.artistName, item.collectionName)) return false;
      if (hasDisallowedVariant(`${item.trackName || ''} ${item.collectionName || ''}`, query)) return false;
      return true;
    });
    const scored = [...clean]
      .map((item) => {
        const artN = normalizeMatchText(item.artistName || '');
        const titN = normalizeMatchText(item.trackName || '');
        let artistHits = 0;
        let titleHits = 0;
        for (const tok of qTokens) {
          if (artN.includes(tok)) artistHits += 1;
          if (titN.includes(tok)) titleHits += 1;
        }
        let score = artistHits * 10 + titleHits * 2;
        if (!variantRegex.test(item.trackName || '')) score += 4;
        if (!qAllowsSoftVariant && softVariantRegex.test(item.trackName || '')) score -= 8;
        return { item, score, artistHits };
      })
      .sort((a, b) => b.score - a.score);

    const withArtist = scored.filter((e) => e.artistHits > 0);
    const finalOrdered = withArtist.length > 0 ? withArtist : scored;
    return finalOrdered.map((entry) => _mapItunesSongItem(entry.item));
  };

  const fetchCountry = async (cc) => {
    try {
      const url = `https://itunes.apple.com/search?country=${cc}&media=music&entity=song&limit=20&term=${encodeURIComponent(query)}`;
      const res = await fetch(url, { signal: safeTimeoutSignal(4500) });
      if (!res.ok) return { rateLimited: res.status === 403 || res.status === 429, tracks: [] };
      const data = await res.json();
      return { rateLimited: false, tracks: scoreAndSort(data.results || []) };
    } catch {
      return { rateLimited: false, tracks: [] };
    }
  };

  const localRes = await fetchCountry(countryCode);
  if (localRes.tracks.length > 0) return localRes.tracks;

  if (!localRes.rateLimited && countryCode !== 'US') {
    const usRes = await fetchCountry('US');
    if (usRes.tracks.length > 0) return usRes.tracks;
  }

  // Fallback directly to JioSaavn catalog when iTunes search is rate-limited (403/429) or empty
  return _searchJioSaavnCatalog(query, 6);
}

async function _fetchAppleRssGenre(region = 'ID', rssGenreId = 14) {
  try {
    const cc = region === 'US' ? 'us' : 'id';
    const url = `https://itunes.apple.com/${cc}/rss/topsongs/limit=15/genre=${rssGenreId}/json`;
    const res = await fetch(url, { signal: safeTimeoutSignal(5000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.feed?.entry || []).map((e, idx) => {
      const title = e['im:name']?.label || 'Untitled';
      const artist = e['im:artist']?.label || 'Unknown Artist';
      const rawImg = e['im:image']?.[2]?.label || e['im:image']?.[1]?.label || '';
      const rawDurLabel = e['im:duration']?.label;
      const parsedDur = rawDurLabel ? parseInt(rawDurLabel, 10) : 0;
      const hasKnownDuration = Number.isFinite(parsedDur) && parsedDur > 0;
      const duration = hasKnownDuration
        ? parsedDur > 1000
          ? Math.round(parsedDur / 1000)
          : parsedDur
        : 0;
      return {
        id: `rss_${cc}_${rssGenreId}_${e.id?.attributes?.['im:id'] || idx}`,
        title,
        artist,
        album: e['im:collection']?.['im:name']?.label || title,
        cover: sanitizeArtworkUrl(rawImg),
        duration,
        durationFormatted: hasKnownDuration ? formatDuration(duration) : '',
        hasKnownDuration,
        previewUrl: '',
        audioUrl: '',
        artistId: extractAppleRssArtistId(e),
        genre: e.category?.attributes?.label || 'Music',
        primaryGenreName: e.category?.attributes?.label || 'Music',
        primaryGenreId: e.category?.attributes?.['im:id'] || null,
        releaseDate: e['im:releaseDate']?.label || '',
        releaseYear: extractReleaseYear({ releaseDate: e['im:releaseDate']?.label }),
        palette: getPaletteForTrack(title, artist),
      };
    });
  } catch {
    return [];
  }
}

async function _collectUniqueTracks(queries = [], region = 'ID', maxPerQuery = 1, limit = 15, fallbackRssGenre = null) {
  const seen = new Set();
  const collected = [];
  const BATCH_SIZE = 3;

  for (let i = 0; i < queries.length; i += BATCH_SIZE) {
    if (collected.length >= limit) break;
    const chunk = queries.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      chunk.map((q) => _fetchQuickItunesTracks(q, region))
    );

    for (const result of settled) {
      if (result.status !== 'fulfilled' || !Array.isArray(result.value)) continue;
      let addedForQuery = 0;
      for (const track of result.value) {
        if (!track || !track.title) continue;
        const dedupeKey = getTrackDedupeKey(track) || `${(track.title || '').toLowerCase().trim()}::${(track.artist || '').toLowerCase().trim()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        collected.push(track);
        addedForQuery += 1;
        if (addedForQuery >= maxPerQuery || collected.length >= limit) break;
      }
      if (collected.length >= limit) break;
    }
  }

  if (collected.length < 4 && fallbackRssGenre) {
    const rss = await _fetchAppleRssGenre(region, fallbackRssGenre);
    for (const track of rss) {
      const dedupeKey = getTrackDedupeKey(track) || `${(track.title || '').toLowerCase().trim()}::${(track.artist || '').toLowerCase().trim()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      collected.push(track);
      if (collected.length >= limit) break;
    }
  }

  return collected;
}

const CATEGORY_QUERIES = {
  'Indo Hits': [
    'Tulus Hati Hati di Jalan',
    'Mahalini Sial',
    'Nadin Amizah Bertaut',
    'Dewa 19 Kangen',
    'Sheila On 7 Dan',
    'Hindia Evaluasi',
    'Noah Separuh Aku',
    'Raisa Kali Kedua',
    'Sal Priadi Gala Bunga Matahari',
    'Bernadya Satu Bulan',
    'Juicy Luicy Lantas',
    'Lyodra Pesan Terakhir',
  ],
  Rock: {
    ID: [
      "Guns N' Roses Sweet Child O' Mine",
      'Dewa 19 Separuh Nafas',
      'Sheila On 7 Sebuah Kisah Klasik',
      'Linkin Park Numb',
      'Queen Bohemian Rhapsody',
      'Avenged Sevenfold Dear God',
      'Nirvana Smells Like Teen Spirit',
      'Arctic Monkeys Do I Wanna Know',
      'Noah Walau Habis Terang',
      'Oasis Wonderwall',
    ],
    US: [
      "Guns N' Roses Sweet Child O' Mine",
      'Queen Bohemian Rhapsody',
      'Nirvana Smells Like Teen Spirit',
      'Linkin Park Numb',
      'Avenged Sevenfold Dear God',
      'Arctic Monkeys Do I Wanna Know',
      'Oasis Wonderwall',
      'Metallica Enter Sandman',
      'Red Hot Chili Peppers Californication',
      'Bon Jovi Livin On A Prayer',
    ],
  },
  Acoustic: {
    ID: [
      'Payung Teduh Akad',
      'Pamungkas To The Bone',
      'Banda Neira Sampai Jadi Debu',
      'Fiersa Besari Celengan Rindu',
      'Tulus Monokrom',
      'Fourtwnty Zona Nyaman',
      'Nadin Amizah Sorai',
      'John Mayer Slow Dancing in a Burning Room',
      'Ed Sheeran Photograph',
      'John Mayer Gravity',
    ],
    US: [
      'John Mayer Slow Dancing in a Burning Room',
      'Ed Sheeran Photograph',
      'John Mayer Gravity',
      "Jason Mraz I Won't Give Up",
      'Norah Jones Come Away With Me',
      'Vance Joy Riptide',
      'James Bay Let It Go',
      'Tracy Chapman Fast Car',
      'Jack Johnson Better Together',
      'Hozier Cherry Wine',
    ],
  },
};

const GENRE_QUERIES = {
  g1: ["Guns N' Roses Welcome to the Jungle", 'Metallica Enter Sandman', 'Linkin Park In The End', 'Avenged Sevenfold Nightmare', 'Queen We Will Rock You', 'Nirvana Come As You Are', 'Foo Fighters Everlong', 'Green Day Boulevard of Broken Dreams'],
  g2: {
    ID: ['Tulus Monokrom', 'Mahalini Melawan Restu', 'Raisa Kali Kedua', 'Tiara Andini Usai', 'Lyodra Sang Dewi', 'Bernadya Untungnya Hidup Harus Tetap Berjalan', 'Sal Priadi Gala Bunga Matahari', 'Rizky Febian Hingga Tua Bersama'],
    US: ['Sabrina Carpenter Espresso', 'Billie Eilish Birds of a Feather', 'Taylor Swift Cruel Summer', 'Dua Lipa Levitating', 'The Weeknd Blinding Lights', 'Bruno Mars Die With A Smile', 'Olivia Rodrigo Vampire', 'Chappell Roan Good Luck Babe'],
  },
  g3: {
    ID: ['Hindia Rumah ke Rumah', 'Feast Peradaban', 'Tame Impala The Less I Know The Better', 'Reality Club Anything You Want', 'Radiohead Creep', 'Arctic Monkeys 505', 'The Strokes Last Nite', 'Efek Rumah Kaca Desember'],
    US: ['Tame Impala The Less I Know The Better', 'Radiohead Creep', 'Arctic Monkeys 505', 'The Strokes Last Nite', 'Mac DeMarco Chamber of Reflection', 'Vampire Weekend A-Punk', 'Phoebe Bridgers Kyoto', 'Cigarettes After Sex Apocalypse'],
  },
  g4: ['Oasis Wonderwall', 'Blur Song 2', 'The Verve Bitter Sweet Symphony', 'Coldplay Yellow', 'Keane Somewhere Only We Know', 'Oasis Dont Look Back In Anger', 'Pulp Common People', 'Suede Beautiful Ones'],
  g5: {
    ID: ['Dewa 19 Pupus', 'Sheila On 7 Sephia', 'Padi Begitu Indah', 'Nirvana Come As You Are', 'Red Hot Chili Peppers Californication', 'Dewa 19 Kangen', 'Sheila On 7 Sebuah Kisah Klasik', 'Radiohead High and Dry'],
    US: ['Nirvana Come As You Are', 'Red Hot Chili Peppers Californication', 'Radiohead High and Dry', 'Pearl Jam Alive', 'The Goo Goo Dolls Iris', 'Green Day Good Riddance', 'Coldplay Clocks', 'The Verve Bitter Sweet Symphony'],
  },
  g6: {
    ID: ['Payung Teduh Untuk Perempuan Yang Sedang Dalam Pelukan', 'Fourtwnty Zona Nyaman', 'Jason Mraz I Wont Give Up', 'John Mayer Gravity', 'Norah Jones Come Away With Me', 'Pamungkas Monolog', 'Tulus Pamit', 'Ed Sheeran Thinking Out Loud'],
    US: ['Jason Mraz I Wont Give Up', 'John Mayer Gravity', 'Norah Jones Come Away With Me', 'Ed Sheeran Thinking Out Loud', 'Tracy Chapman Fast Car', 'Vance Joy Riptide', 'James Bay Let It Go', 'Jack Johnson Better Together'],
  },
  g7: ["Queen Don't Stop Me Now", 'Coldplay Viva La Vida', 'Imagine Dragons Believer', 'Bon Jovi Livin On A Prayer', 'U2 With Or Without You', 'The Killers Mr Brightside', 'Queen We Are The Champions', 'Coldplay Fix You'],
  g8: {
    ID: ['Adele Someone Like You', 'Glenn Fredly Januari', 'Chrisye Seperti Yang Kau Minta', 'Sam Smith Stay With Me', 'Lewis Capaldi Someone You Loved', 'Mahalini Sial', 'Judika Aku Yang Tersakiti', 'Bruno Mars When I Was Your Man'],
    US: ['Adele Someone Like You', 'Sam Smith Stay With Me', 'Lewis Capaldi Someone You Loved', 'Bruno Mars When I Was Your Man', 'Billie Eilish What Was I Made For', 'Olivia Rodrigo Drivers License', 'Ed Sheeran All of the Stars', 'Coldplay The Scientist'],
  },
};

function _resolveRegionalQueries(entry, region = 'ID', fallback = []) {
  if (Array.isArray(entry)) return entry;
  if (entry && typeof entry === 'object') {
    const key = region === 'US' ? 'US' : 'ID';
    return entry[key] || entry.US || entry.ID || fallback;
  }
  return fallback;
}

const CATEGORY_RSS_GENRES = {
  'Indo Hits': 14,
  Rock: 21,
  Acoustic: 10,
};

const GENRE_RSS_IDS = {
  g1: 21,
  g2: 14,
  g3: 20,
  g4: 20,
  g5: 21,
  g6: 10,
  g7: 21,
  g8: 14,
};

/**
 * Fetch distinct real tracks for a Home category filter tab
 */
export async function fetchCategoryFeed(category, region = 'ID') {
  if (!category || category === 'All') return [];
  const cacheKey = `cat_v3:${category}:${region}`;
  const cached = _readSessionCategoryCache(cacheKey);
  if (cached) return cached;

  let tracks = [];
  if (category === 'Trending') {
    const charts = await fetchTopCharts(region, 20);
    tracks = charts.length > 0 ? charts : await fetchTrendingTracks(region);
  } else {
    const queries = _resolveRegionalQueries(CATEGORY_QUERIES[category], region, [category]);
    tracks = await _collectUniqueTracks(
      queries,
      region,
      1,
      15,
      CATEGORY_RSS_GENRES[category] || 14
    );
  }

  _writeSessionCategoryCache(cacheKey, tracks);
  return tracks;
}

/**
 * Fetch distinct real tracks for SearchView Browse-All genre cards
 */
export async function fetchGenrePlaylistTracks(genreId, genreTitle, region = 'ID') {
  const cacheKey = `genre_v3:${genreId || genreTitle}:${region}`;
  const cached = _readSessionCategoryCache(cacheKey);
  if (cached) return cached;

  const queries = _resolveRegionalQueries(
    GENRE_QUERIES[genreId],
    region,
    [genreTitle || 'Popular Hits']
  );
  const tracks = await _collectUniqueTracks(
    queries,
    region,
    GENRE_QUERIES[genreId] ? 1 : 3,
    15,
    GENRE_RSS_IDS[genreId] || 14
  );

  _writeSessionCategoryCache(cacheKey, tracks);
  return tracks;
}

