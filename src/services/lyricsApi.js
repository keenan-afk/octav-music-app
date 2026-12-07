/**
 * Real-Time Synced Lyrics Service (LRCLIB)
 * Queries LRCLIB exact `/api/get` + `/api/search` with clean title/artist,
 * strict variant & duration matching, and accurate LRC parsing.
 * ZERO fake/AI lyrics allowed.
 */

import { safeTimeoutSignal } from './musicApi.js';

const VARIANT_MODIFIERS = [
  'remix',
  'sped up',
  'slowed',
  'reverb',
  'nightcore',
  'karaoke',
  'instrumental',
  'cover',
  'acoustic',
  'live',
  'radio edit',
  '8d',
];

export function cleanTrackTitle(title = '') {
  return String(title || '')
    .replace(/\s*\(feat\.[^)]*\)/gi, '')
    .replace(/\s*\(ft\.[^)]*\)/gi, '')
    .replace(/\s*\(with\s+[^)]+\)/gi, '')
    .replace(/\s*\(remaster(?:ed)?(?:\s*\d{4})?\)/gi, '')
    .replace(/\s*\(official(?:\s*music)?(?:\s*video)?\)/gi, '')
    .replace(/\s*\(album\s*version\)/gi, '')
    .replace(/\s*\(radio\s*version\)/gi, '')
    .replace(/\s*\(live(?:\s*at\s*[^)]+)?\)/gi, '')
    .replace(/\s*-\s*from\s*["'][^"']+["']/gi, '')
    .replace(/\s*-\s*single/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*-\s*remastered.*/gi, '')
    .trim();
}

export function cleanArtistName(artist = '') {
  return String(artist || '')
    .replace(/\s*feat\..*/gi, '')
    .replace(/\s*ft\..*/gi, '')
    .replace(/\s*&\s*.*/g, '')
    .replace(/,.*$/, '')
    .trim();
}

function normalizeTokens(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function scoreCandidate(candidate, cleanTitle, cleanArtist, rawTrackName, audioDuration) {
  const candTitle = String(candidate.trackName || candidate.name || '').toLowerCase();
  const candArtist = String(candidate.artistName || '').toLowerCase();
  const rawLower = String(rawTrackName || '').toLowerCase();

  const titleTokens = normalizeTokens(cleanTitle);
  const candTitleTokens = new Set(normalizeTokens(candTitle));
  if (titleTokens.length > 0) {
    const matchedTitle = titleTokens.filter((t) => candTitleTokens.has(t)).length;
    if (matchedTitle === 0) return -999;
  }

  const artistTokens = normalizeTokens(cleanArtist);
  const candArtistTokens = new Set(normalizeTokens(candArtist));
  let artistMatches = 0;
  for (const t of artistTokens) {
    if (candArtistTokens.has(t) || candArtist.includes(t)) artistMatches += 1;
  }
  if (artistTokens.length > 0 && artistMatches === 0) {
    return -999;
  }

  let score = artistMatches * 25;

  // Reject unrequested alternate versions (remix, slowed, sped up, karaoke, etc.)
  for (const mod of VARIANT_MODIFIERS) {
    if (candTitle.includes(mod) && !rawLower.includes(mod)) {
      score -= 120;
    }
  }

  if (audioDuration > 25 && candidate.duration > 0) {
    const diff = Math.abs(candidate.duration - audioDuration);
    if (diff > 12) return -999; // Never sync lyrics from a mismatched cut (>12s drift)
    if (diff <= 2) score += 60;
    else if (diff <= 5) score += 35;
    else score += Math.max(0, 20 - diff * 2);
  }

  return score;
}

/**
 * Accurate LRC Timestamp Parser
 * - Supports [mm:ss.xx], [m:ss.xxx], [mm:ss], and multi-timestamp lines ([00:12.00][01:45.00]Text)
 * - Honors [offset:+/-ms] LRC header tags
 */
export function parseLRC(lrcText) {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const lines = lrcText.split(/\r?\n/);
  const rawEntries = [];
  let headerOffsetSec = 0;
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const offsetMatch = trimmed.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (offsetMatch) {
      const ms = parseInt(offsetMatch[1], 10);
      if (Number.isFinite(ms)) {
        headerOffsetSec = ms / 1000;
      }
      continue;
    }

    if (/^\[(ar|ti|by|al|length|re|ve):/i.test(trimmed)) continue;

    const times = [];
    tagRegex.lastIndex = 0;
    let m;
    while ((m = tagRegex.exec(trimmed)) !== null) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracRaw = m[3] || '';
      let fracSec = 0;
      if (fracRaw.length === 1) fracSec = parseInt(fracRaw, 10) / 10;
      else if (fracRaw.length === 2) fracSec = parseInt(fracRaw, 10) / 100;
      else if (fracRaw.length >= 3) fracSec = parseInt(fracRaw.slice(0, 3), 10) / 1000;
      times.push(mins * 60 + secs + fracSec);
    }

    if (times.length === 0) continue;

    const text = trimmed.replace(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, '').trim();
    if (!text) continue;

    // Skip LRC creator watermarks at 00:00
    if (/^(?:作词|作曲|编曲|lyrics?\s*by|sync(?:ed)?\s*by)\s*[:：]/i.test(text) && times[0] < 3) {
      continue;
    }

    for (const t of times) {
      rawEntries.push({ time: t, text });
    }
  }

  return rawEntries
    .map((entry) => ({
      time: Math.max(0, Number((entry.time - headerOffsetSec).toFixed(3))),
      text: entry.text,
    }))
    .sort((a, b) => a.time - b.time);
}

/**
 * Shared lyric timing resolver across Player, Dynamic Island & Poster Studio.
 * Guarantees intro remains in waiting state (-1) until the first vocal cue arrives.
 */
export function getSyncedLyricState(syncedLyrics, currentTime = 0, lyricsOffsetSec = 0) {
  const list = Array.isArray(syncedLyrics) ? syncedLyrics : [];
  if (list.length === 0) {
    return { activeIndex: -1, activeLine: null, prevLine: null, nextLine: null, isIntro: false };
  }

  const effectiveTime = Math.max(0, Number(currentTime || 0) + Number(lyricsOffsetSec || 0));
  const firstTime = list[0]?.time ?? 0;

  // Before the first vocal cue enters (with tiny 0.08s grace), stay in Intro state!
  if (effectiveTime + 0.08 < firstTime) {
    return {
      activeIndex: -1,
      activeLine: null,
      prevLine: null,
      nextLine: list[0] || null,
      isIntro: true,
    };
  }

  let activeIndex = -1;
  for (let i = 0; i < list.length; i += 1) {
    const lineTime = list[i].time;
    const nextTime = list[i + 1]?.time ?? Infinity;
    if (effectiveTime + 0.08 >= lineTime && effectiveTime + 0.08 < nextTime) {
      activeIndex = i;
      break;
    }
  }

  return {
    activeIndex,
    activeLine: activeIndex >= 0 ? list[activeIndex] : null,
    prevLine: activeIndex > 0 ? list[activeIndex - 1] : null,
    nextLine: activeIndex >= 0 && activeIndex + 1 < list.length ? list[activeIndex + 1] : null,
    isIntro: false,
  };
}

function pickBestSyncedResult(results, cleanTitle, cleanArtist, rawTrackName, audioDuration) {
  if (!Array.isArray(results) || results.length === 0) return null;

  const scored = results
    .filter((r) => r && r.syncedLyrics && r.syncedLyrics.trim().length > 0)
    .map((r) => ({
      item: r,
      score: scoreCandidate(r, cleanTitle, cleanArtist, rawTrackName, audioDuration),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  for (const entry of scored) {
    const parsed = parseLRC(entry.item.syncedLyrics);
    if (parsed.length > 0) {
      return {
        syncedLyrics: parsed,
        plainLyrics: entry.item.plainLyrics || null,
        matchedDuration: Number(entry.item.duration || 0),
      };
    }
  }

  return null;
}

/**
 * Fetch Time-Synced Lyrics from LRCLIB
 * 1. Exact `/api/get` with duration when known (`audioDuration > 25`)
 * 2. Exact `/api/search?track_name=...&artist_name=...` with strict duration + variant scoring
 * 3. General search fallback `/api/search?q=...`
 */
export async function fetchSyncedLyrics(artistName, trackName, audioDuration = 0, externalSignal = null) {
  if (!trackName || externalSignal?.aborted) return { syncedLyrics: [], plainLyrics: null };

  const cleanTitle = cleanTrackTitle(trackName);
  const cleanArtist = cleanArtistName(artistName);
  const targetDuration = audioDuration > 25 ? Math.round(audioDuration) : 0;

  // Step 1: Exact duration-matched LRCLIB /api/get when duration is known
  if (targetDuration > 0 && cleanArtist) {
    try {
      const getUrl = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(
        cleanArtist
      )}&track_name=${encodeURIComponent(cleanTitle)}&duration=${targetDuration}`;

      const res = await fetch(getUrl, { signal: safeTimeoutSignal(4500, externalSignal) });
      if (externalSignal?.aborted) return { syncedLyrics: [], plainLyrics: null };
      if (res.ok) {
        const data = await res.json();
        const durDiff = data?.duration ? Math.abs(data.duration - targetDuration) : 0;
        if (data?.syncedLyrics && durDiff <= 8) {
          const parsed = parseLRC(data.syncedLyrics);
          if (parsed.length > 0) {
            return {
              syncedLyrics: parsed,
              plainLyrics: data.plainLyrics || null,
              matchedDuration: Number(data.duration || targetDuration),
            };
          }
        }
      }
    } catch {}
  }

  // Step 2: Structured artist + track search with strict duration & variant scoring
  try {
    const searchUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(
      cleanTitle
    )}&artist_name=${encodeURIComponent(cleanArtist)}`;

    const res = await fetch(searchUrl, { signal: safeTimeoutSignal(5000, externalSignal) });
    if (externalSignal?.aborted) return { syncedLyrics: [], plainLyrics: null };
    if (!res.ok) throw new Error(`LRCLIB responded with ${res.status}`);

    const results = await res.json();
    const best = pickBestSyncedResult(results, cleanTitle, cleanArtist, trackName, targetDuration);
    if (best) return best;

    const withPlain = Array.isArray(results)
      ? results.find((r) => r.plainLyrics && r.plainLyrics.trim().length > 0)
      : null;
    if (withPlain) {
      return {
        syncedLyrics: [],
        plainLyrics: withPlain.plainLyrics,
      };
    }
  } catch (err) {
    console.warn('LRCLIB exact lookup error:', err.message);
  }

  // Step 3: General search query fallback
  if (externalSignal?.aborted) return { syncedLyrics: [], plainLyrics: null };
  try {
    const generalUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(
      `${cleanTitle} ${cleanArtist}`
    )}`;

    const res = await fetch(generalUrl, { signal: safeTimeoutSignal(4500, externalSignal) });
    if (externalSignal?.aborted) return { syncedLyrics: [], plainLyrics: null };
    if (res.ok) {
      const results = await res.json();
      const best = pickBestSyncedResult(results, cleanTitle, cleanArtist, trackName, targetDuration);
      if (best) return best;

      const withPlain = Array.isArray(results)
        ? results.find((r) => r.plainLyrics && r.plainLyrics.trim().length > 0)
        : null;
      if (withPlain) {
        return {
          syncedLyrics: [],
          plainLyrics: withPlain.plainLyrics,
        };
      }
    }
  } catch (err) {
    console.warn('LRCLIB general search fallback error:', err.message);
  }

  // Clean empty state - ZERO FAKE AI LYRICS
  return {
    syncedLyrics: [],
    plainLyrics: null,
  };
}
