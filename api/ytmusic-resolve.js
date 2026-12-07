// Serverless Official YouTube Music Song Resolver for Octav
// Tier-2 full-length engine when JioSaavn lacks regional/viral catalog tracks (e.g. Indonesian & TikTok hits).
// Strictly searches YTMusic Songs (not random user videos), enforces artist/title/duration/variant checks,
// and verifies oEmbed playability so 0 songs ever fall back to 30-second previews.

const BANNED_VARIANT_PATTERNS = [
  /\bremix\b/i,
  /\blo[\s-]?fi\b/i,
  /\bslowed\b/i,
  /\breverb\b/i,
  /\bsped[\s-]?up\b|\bspeed[\s-]?up\b/i,
  /\bnightcore\b/i,
  /\bmashup\b/i,
  /\b8d(?:\s*audio)?\b/i,
  /\bkaraoke\b/i,
  /\bcover\b/i,
  /\btribute\b/i,
  /\binstrumental\b/i,
  /\bacoustic\b/i,
  /\blive\b/i,
  /\bfunkot\b/i,
  /\bkoplo\b/i,
  /\bdj\b/i,
  /\breprise\b/i,
];

function normalizeText(str = '') {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’`]/g, "'")
    .toLowerCase()
    .replace(/\b(feat\.|ft\.|featuring|with)\b.*$/gi, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/\[.*?\]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isStrictArtistMatch(returnedArtist = '', targetArtist = '') {
  if (!returnedArtist || !targetArtist) return false;
  const r = returnedArtist.toLowerCase().trim();
  const t = targetArtist.toLowerCase().trim();
  if (r === t) return true;

  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const nr = norm(r);
  const nt = norm(t);
  if (nr && nt && (nr === nt || nr === `the ${nt}` || nt === `the ${nr}`)) return true;

  const splitRe = /\s*(?:\bfeat\.?\b|\bfeaturing\b|\bft\.?\b|\bwith\b|,|\s&\s|•)\s*/i;
  const rTokens = r.split(splitRe).map(norm).filter(Boolean);
  const tTokens = t.split(splitRe).map(norm).filter(Boolean);
  if (rTokens.includes(nt) || tTokens.includes(nr)) return true;
  if (rTokens.length > 0 && tTokens.length > 0 && rTokens.some((rt) => tTokens.includes(rt))) {
    return true;
  }
  return false;
}

function parseDurationToSeconds(meta = '') {
  const m = String(meta || '').match(/(?:(\d+):)?(\d{1,2}):(\d{2})/);
  if (!m) return 0;
  const hrs = m[1] ? Number(m[1]) : 0;
  const mins = Number(m[2] || 0);
  const secs = Number(m[3] || 0);
  return hrs * 3600 + mins * 60 + secs;
}

function parseYtmCandidates(ytmJson) {
  const items = [];
  const walk = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (obj.musicResponsiveListItemRenderer) {
      const r = obj.musicResponsiveListItemRenderer;
      const vid =
        r.playlistItemData?.videoId ||
        r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
          ?.playNavigationEndpoint?.watchEndpoint?.videoId;
      const cols = (r.flexColumns || []).map((c) =>
        (c.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((x) => x.text).join('')
      );
      if (vid && /^[a-zA-Z0-9_-]{11}$/.test(vid) && cols.length >= 2) {
        const metaStr = cols[1] || '';
        const metaParts = metaStr.split('•').map((s) => s.trim());
        const durationSeconds = parseDurationToSeconds(metaStr);
        items.push({
          videoId: vid,
          title: (cols[0] || '').trim(),
          artist: metaParts[0] || '',
          album: metaParts[1] || '',
          durationSeconds,
          rawMeta: metaStr,
        });
      }
    }
    for (const k of Object.keys(obj)) {
      walk(obj[k]);
    }
  };
  walk(ytmJson);
  return items;
}

function hasDisallowedVariant(candText = '', reqTitle = '', reqArtist = '') {
  const cand = String(candText || '');
  const req = `${reqTitle || ''} ${reqArtist || ''}`;
  return BANNED_VARIANT_PATTERNS.some((re) => re.test(cand) && !re.test(req));
}

export async function resolveYtMusicSong({ title = '', artist = '', duration = 0, region = 'ID' }, signal = null) {
  const reqTitle = String(title || '').trim();
  const reqArtist = String(artist || '').trim();
  if (!reqTitle) return null;

  const gl = region === 'US' ? 'US' : 'ID';
  const query = reqArtist ? `${reqArtist} ${reqTitle}` : reqTitle;

  const res = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20241127.01.00',
          hl: 'en',
          gl,
        },
      },
      query,
      // Filter strictly to YTMusic Songs tab
      params: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D',
    }),
    signal: signal || AbortSignal.timeout(5500),
  });

  if (!res.ok) return null;
  const json = await res.json();
  const rawCandidates = parseYtmCandidates(json);
  if (rawCandidates.length === 0) return null;

  const targetTitleNorm = normalizeText(reqTitle);
  const targetTitleTokens = targetTitleNorm.split(' ').filter(Boolean);
  const targetDur = Number(duration || 0);

  const scored = [];
  for (const cand of rawCandidates) {
    if (cand.durationSeconds > 0 && cand.durationSeconds < 60) continue;
    if (targetDur >= 60 && cand.durationSeconds > 0 && Math.abs(cand.durationSeconds - targetDur) > 25) {
      continue;
    }
    if (hasDisallowedVariant(`${cand.title} ${cand.artist} ${cand.album}`, reqTitle, reqArtist)) {
      continue;
    }

    const candTitleNorm = normalizeText(cand.title);
    if (!candTitleNorm) continue;

    let titleScore = 0;
    if (candTitleNorm === targetTitleNorm) {
      titleScore = 120;
    } else if (targetTitleTokens.length > 1) {
      const cTokens = new Set(candTitleNorm.split(' ').filter(Boolean));
      const matched = targetTitleTokens.filter((tok) => cTokens.has(tok)).length;
      const ratio = matched / Math.max(targetTitleTokens.length, cTokens.size);
      if (matched < targetTitleTokens.length || ratio < 0.72) continue;
      titleScore = Math.round(70 + ratio * 30);
    } else {
      continue;
    }

    if (reqArtist && !isStrictArtistMatch(cand.artist, reqArtist)) continue;

    const durBonus = targetDur >= 60 && cand.durationSeconds > 0 ? Math.max(0, 20 - Math.abs(cand.durationSeconds - targetDur)) : 0;
    scored.push({ cand, score: titleScore + 100 + durBonus });
  }

  scored.sort((a, b) => b.score - a.score);

  // Verify embeddability via oEmbed across top candidates (fast parallel check of top 3)
  for (const entry of scored.slice(0, 3)) {
    if (signal?.aborted) return null;
    try {
      const oe = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${entry.cand.videoId}&format=json`,
        { signal: signal || AbortSignal.timeout(3500) }
      );
      if (oe.ok) {
        return {
          videoId: entry.cand.videoId,
          streamRef: `yt://${entry.cand.videoId}`,
          title: entry.cand.title,
          artist: entry.cand.artist,
          durationSeconds: entry.cand.durationSeconds,
        };
      }
    } catch { }
  }

  return null;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const title = String(req.query?.title || '').trim();
  const artist = String(req.query?.artist || '').trim();
  const duration = Number(req.query?.duration || 0);
  const region = String(req.query?.region || 'ID').toUpperCase();

  if (!title) {
    return res.status(400).json({ success: false, error: 'Missing title' });
  }

  try {
    const resolved = await resolveYtMusicSong({ title, artist, duration, region });
    if (resolved) {
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
      return res.status(200).json({ success: true, ...resolved });
    }
    return res.status(200).json({ success: false });
  } catch (err) {
    return res.status(200).json({ success: false, message: err?.message || 'YTMusic lookup error' });
  }
}
