// Serverless Deezer Related Artists bridge for Octav Radio Engine
// Avoids browser CORS blocks on api.deezer.com and requires zero API keys.

function normalizeArtistName(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchDeezerRelatedArtists(artistName = '', limit = 8, signal = null) {
  const cleanName = String(artistName || '').trim();
  if (!cleanName) return [];

  const searchRes = await fetch(
    `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanName)}&limit=5`,
    { signal: signal || AbortSignal.timeout(4500) }
  );
  if (!searchRes.ok) return [];
  const searchJson = await searchRes.json();
  const candidates = Array.isArray(searchJson?.data) ? searchJson.data : [];
  if (candidates.length === 0) return [];

  const targetNorm = normalizeArtistName(cleanName);
  const exact =
    candidates.find((c) => normalizeArtistName(c.name) === targetNorm) ||
    candidates.find((c) => normalizeArtistName(c.name).includes(targetNorm)) ||
    candidates[0];

  if (!exact?.id) return [];

  const relRes = await fetch(
    `https://api.deezer.com/artist/${exact.id}/related?limit=${Math.min(12, Math.max(1, limit))}`,
    { signal: signal || AbortSignal.timeout(4500) }
  );
  if (!relRes.ok) return [];
  const relJson = await relRes.json();
  const related = Array.isArray(relJson?.data) ? relJson.data : [];

  return related
    .map((a) => ({
      id: a.id,
      name: a.name || '',
      picture: a.picture_medium || a.picture || '',
    }))
    .filter((a) => a.name && normalizeArtistName(a.name) !== targetNorm);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const artist = String(req.query?.artist || '').trim();
  const limit = Math.min(12, Math.max(1, Number(req.query?.limit || 8)));
  if (!artist) {
    return res.status(400).json({ error: 'Missing artist query parameter', relatedArtists: [] });
  }

  try {
    const relatedArtists = await fetchDeezerRelatedArtists(artist, limit);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=7200');
    return res.status(200).json({
      success: relatedArtists.length > 0,
      artist,
      relatedArtists,
    });
  } catch (err) {
    return res.status(200).json({
      success: false,
      artist,
      relatedArtists: [],
      message: err?.message || 'Related artist lookup unavailable',
    });
  }
}
