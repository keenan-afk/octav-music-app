const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/octav-music\.vercel\.app$/i,
  /^https:\/\/[a-z0-9-]+-octav.*\.vercel\.app$/i,
  /^https?:\/\/localhost(?::\d+)?$/i,
  /^https?:\/\/127\.0\.0\.1(?::\d+)?$/i,
  /^capacitor:\/\/localhost$/i,
];

const rateBuckets = new Map();

export function applyApiCorsAndRateLimit(req, res, options = {}) {
  const windowMs = Number(options.windowMs || 60_000);
  const maxRequests = Number(options.maxRequests || 90);
  const origin = String(req?.headers?.origin || '').trim();

  const isAllowedOrigin =
    !origin || ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));

  if (origin && isAllowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://octav-music.vercel.app');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req?.method === 'OPTIONS') {
    res.status(200).end();
    return { ended: true };
  }

  const forwardedFor = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const clientKey = forwardedFor || req?.socket?.remoteAddress || 'anon';
  const now = Date.now();

  let bucket = rateBuckets.get(clientKey);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    bucket = { windowStart: now, count: 1 };
    rateBuckets.set(clientKey, bucket);
  } else {
    bucket.count += 1;
  }

  // Bound in-memory map size across warm serverless invocations
  if (rateBuckets.size > 500) {
    for (const [k, b] of rateBuckets.entries()) {
      if (now - b.windowStart >= windowMs) rateBuckets.delete(k);
    }
  }

  if (bucket.count > maxRequests) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.windowStart + windowMs - now) / 1000)));
    res.status(429).json({ success: false, error: 'Rate limit exceeded. Please try again shortly.' });
    return { ended: true };
  }

  return { ended: false };
}
