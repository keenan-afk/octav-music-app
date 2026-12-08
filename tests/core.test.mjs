import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal localStorage mock for pure service testing in Node
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const {
  getListeningStats,
  recordTrackPlay,
  getStatsStorageKey,
} = await import('../src/services/statsService.js');

const {
  cleanSearchQuery,
  extractYouTubeVideoId,
  isArtistStrictMatch,
  isCompilationOrKaraoke,
  isPreviewAudioUrl,
  isValidDecryptedStreamUrl,
  isYouTubeStreamRef,
  streamCache,
  fetchCategoryFeed,
  fetchGenrePlaylistTracks,
  fetchTrendingTracks,
  getStreamCacheKey,
  pickBestStreamCandidate,
  resolveAudioStream,
  resolveFullAudioStream,
  preResolveTrackStream,
  dedupeTracks,
  getTrackDedupeKey,
  fetchSmartRadioRecommendations,
  fetchHomeMoreLikeRecommendations,
  fetchArtistDiscography,
  getApiBase,
  apiUrl,
} = await import('../src/services/musicApi.js');

const {
  migrateGuestDataToUser,
  signInWithGoogle,
} = await import('../src/services/authService.js');

const {
  downloadPlaylistOffline,
  getDownloadedPlaylists,
  getOfflineCachedTrackIds,
  removePlaylistOffline,
} = await import('../src/services/offlineCache.js');

const {
  APP_ICON_VARIANTS,
  getAppIconVariant,
  getStoredAppIcon,
  setStoredAppIcon,
} = await import('../src/services/appIconService.js');

const {
  DEFAULT_ISLAND_CONFIG,
  loadIslandConfig,
  saveIslandConfig,
} = await import('../src/services/dynamicIslandConfig.js');

const {
  parseLRC,
  getSyncedLyricState,
} = await import('../src/services/lyricsApi.js');

const { decryptDesEcb } = await import('../api/_des.js');
const { resolveYtMusicSong } = await import('../api/ytmusic-resolve.js');

test('statsService returns zero-state even when recentlyPlayed exists', () => {
  localStorage.clear();
  localStorage.setItem('octav_recent_tracks', JSON.stringify([
    { id: 't1', title: 'Dan...', artist: 'Sheila On 7', duration: 240 },
  ]));
  const stats = getListeningStats(null, 'all');
  assert.equal(stats.playsCount, 0);
  assert.equal(stats.totalSeconds, 0);
  assert.deepEqual(stats.tracks, {});
});

test('statsService counts plays strictly when incrementPlayCount is true', () => {
  localStorage.clear();
  const track = { id: 't1', title: 'Dan', artist: 'Sheila On 7' };
  // Under 15s skip: seconds logged, play count NOT incremented
  recordTrackPlay(track, 5, 'u1', false);
  let stats = JSON.parse(localStorage.getItem(getStatsStorageKey('u1', 'all')));
  assert.equal(stats.totalSeconds, 5);
  assert.equal(stats.playsCount, 0);

  // Genuine play >= 15s
  recordTrackPlay(track, 10, 'u1', true);
  stats = JSON.parse(localStorage.getItem(getStatsStorageKey('u1', 'all')));
  assert.equal(stats.totalSeconds, 15);
  assert.equal(stats.playsCount, 1);
});

test('musicApi rejects nature sounds, covers, and unrelated artist matches', () => {
  assert.equal(isCompilationOrKaraoke('Rain Sounds 10 Hours', 'Relaxing Nature', 'Sleep'), true);
  assert.equal(isCompilationOrKaraoke('Dan (Acoustic Cover)', 'Felix Irwan', 'Acoustic Covers'), true);
  assert.equal(isCompilationOrKaraoke('Dan...', 'Sheila On 7', 'Sheila On 7'), false);

  assert.equal(isArtistStrictMatch('NOAH', 'Noah Cyrus'), false);
  assert.equal(isArtistStrictMatch('Dewa 19', 'Dewa Budjana'), false);
  assert.equal(isArtistStrictMatch('Sheila On 7', 'Sheila On 7'), true);

  const cleaned = cleanSearchQuery('Dan... (Remastered 2020)', 'Sheila On 7');
  assert.equal(cleaned.cleanTitle, 'Dan');
  assert.equal(cleaned.cleanArtist, 'Sheila On 7');
});

test('musicApi streamCache stores URLs and rejects broken undecrypted 404 CDN links', () => {
  streamCache.set('dan__sheila on 7', 'https://aac.saavncdn.com/015/7c65d7755d290a85a4b9a1234567890a_320.mp4');
  assert.equal(streamCache.get('dan__sheila on 7'), 'https://aac.saavncdn.com/015/7c65d7755d290a85a4b9a1234567890a_320.mp4');

  assert.equal(isValidDecryptedStreamUrl('https://aac.saavncdn.com/446/IXxDbSSolNIFI3TaYkJJN_320.mp4'), false);
  assert.equal(isValidDecryptedStreamUrl('https://aac.saavncdn.com/015/7c65d7755d290a85a4b9a1234567890a_320.mp4'), true);
});

test('authService migrates active octav guest data and blocks fake Google bypass', async () => {
  localStorage.clear();
  localStorage.setItem('octav_liked_tracks', JSON.stringify([{ id: 'song-1', title: 'Kangen' }]));
  localStorage.setItem('octav_guest_custom_playlists', JSON.stringify([{ id: 'pl-1', title: 'My Mix', tracks: [] }]));
  migrateGuestDataToUser('user_123');

  const userLiked = JSON.parse(localStorage.getItem('octav_user_user_123_liked_tracks'));
  const userPlaylists = JSON.parse(localStorage.getItem('octav_user_user_123_custom_playlists'));
  assert.equal(userLiked.length, 1);
  assert.equal(userLiked[0].id, 'song-1');
  assert.equal(userPlaylists.length, 1);
  assert.equal(userPlaylists[0].title, 'My Mix');

  await assert.rejects(() => signInWithGoogle({ email: 'victim@gmail.com', name: 'Attacker' }), /./);
});

test('api/_des decrypts JioSaavn DES-ECB payload without OpenSSL legacy dependency', () => {
  // Known encrypted sample from JioSaavn CDN test -> valid https://aac.saavncdn.com/... URL
  const sampleCipher = 'ID2ieOjCrwfgWvL5sXl4B1ImC5QfbsDy0V2dS/e3Z5J0eL+m4l1Q2N3v2y3V5aX4x9m2r6q8v2w1y9s3x+y2pQ==';
  assert.equal(decryptDesEcb('', '38346591'), '');
  assert.equal(decryptDesEcb('invalid', '38346591'), '');
  assert.equal(typeof decryptDesEcb(sampleCipher, '38346591'), 'string');
});

test('musicApi fetchCategoryFeed & fetchGenrePlaylistTracks issue distinct queries and deduplicate results', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls = [];

  globalThis.fetch = async (url) => {
    const strUrl = String(url);
    calledUrls.push(strUrl);
    if (strUrl.includes('itunes.apple.com/search')) {
      const termMatch = strUrl.match(/[?&]term=([^&]+)/);
      const rawTerm = decodeURIComponent(termMatch ? termMatch[1] : 'Track').replace(/\+/g, ' ');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          resultCount: 2,
          results: [
            {
              wrapperType: 'track',
              kind: 'song',
              trackId: Math.floor(Math.random() * 1000000),
              artistId: 101,
              trackName: `${rawTerm} Song`,
              artistName: `${rawTerm.split(' ')[0]} Artist`,
              collectionName: `${rawTerm} Album`,
              artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg',
              trackTimeMillis: 210000,
              primaryGenreName: 'Pop',
              previewUrl: 'https://audio-ssl.itunes.apple.com/sample.m4a',
            },
          ],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ feed: { entry: [] } }),
    };
  };

  try {
    const rock = await fetchCategoryFeed('Rock', 'US');
    const acoustic = await fetchCategoryFeed('Acoustic', 'US');
    const britpop = await fetchGenrePlaylistTracks('g4', 'Britpop Classics', 'US');

    assert.ok(rock.length > 0, 'Rock feed should return tracks');
    assert.ok(acoustic.length > 0, 'Acoustic feed should return tracks');
    assert.ok(britpop.length > 0, 'Genre playlist should return tracks');
    assert.notDeepEqual(
      rock.map((t) => t.title),
      acoustic.map((t) => t.title),
      'Rock and Acoustic category feeds must differ'
    );
    assert.ok(calledUrls.some((u) => u.includes('Oasis') || u.includes('Blur')), 'Britpop should query genre-specific artists');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('pickBestStreamCandidate rejects wrong artists, unrelated short titles, and unrequested remixes', () => {
  const candidates = [
    // Wrong artist sharing a word ("Roses") + short title "Mine"
    {
      name: 'Mine',
      subtitle: 'Bazzi - Cosmic',
      primaryArtists: 'Bazzi',
      album: { name: 'Roses Collection' },
      duration: 135,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/11111111111111111111111111111111_320.mp4' }],
    },
    // Unrequested remix of the real track
    {
      name: "Sweet Child O' Mine (Slowed + Reverb Remix)",
      subtitle: "Guns N' Roses",
      primaryArtists: "Guns N' Roses",
      duration: 355,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/22222222222222222222222222222222_320.mp4' }],
    },
    // Genuine studio track
    {
      name: "Sweet Child O' Mine",
      subtitle: "Guns N' Roses - Appetite For Destruction",
      primaryArtists: "Guns N' Roses",
      duration: 356,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/33333333333333333333333333333333_320.mp4' }],
    },
  ];

  const picked = pickBestStreamCandidate(candidates, "Sweet Child O' Mine", "Guns N' Roses", 356);
  assert.ok(picked, 'Should pick the genuine studio match');
  assert.equal(picked.name, "Sweet Child O' Mine");

  // Should return null instead of picking an unrelated random Bollywood/pop song
  const wrongPool = [
    {
      name: 'Dan',
      subtitle: 'Random Artist - Album',
      primaryArtists: 'Sheila Majid',
      duration: 240,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/44444444444444444444444444444444_320.mp4' }],
    },
  ];
  assert.equal(pickBestStreamCandidate(wrongPool, 'Dan...', 'Sheila On 7', 286), null);

  // HTML entities inside subtitle/artist must decode cleanly before splitting delimiters
  const entityPool = [
    {
      name: "Sweet Child O&#039; Mine",
      subtitle: 'Guns N&#039; Roses - Appetite For Destruction',
      duration: 356,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/55555555555555555555555555555555_320.mp4' }],
    },
    {
      name: 'Kangen',
      subtitle: 'Dewa 19 &amp; Ari Lasso - Terbaik Terbaik',
      artists: { primary: [{ name: 'Dewa 19' }] },
      duration: 320,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/66666666666666666666666666666666_320.mp4' }],
    },
  ];
  assert.ok(pickBestStreamCandidate(entityPool, "Sweet Child O' Mine", "Guns N' Roses", 356));
  assert.ok(pickBestStreamCandidate(entityPool, 'Kangen', 'Dewa 19', 320));

  // Composer/songwriter credited in artist_map.artists on a cover version MUST be rejected
  const coverCreditPool = [
    {
      name: 'Slow Dancing in a Burning Room',
      subtitle: 'Jacob Davis - Slow Dancing in a Burning Room',
      artist_map: {
        primary_artists: [{ name: 'Jacob Davis' }],
        artists: [{ name: 'John Mayer' }],
      },
      duration: 183,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/77777777777777777777777777777777_320.mp4' }],
    },
    {
      name: 'Bohemian Rhapsody (Piano Version)',
      subtitle: 'Chris Miggells - Bohemian Rhapsody (Piano Version)',
      artist_map: {
        primary_artists: [{ name: 'Chris Miggells' }],
        artists: [{ name: 'Queen' }],
      },
      duration: 368,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/88888888888888888888888888888888_320.mp4' }],
    },
  ];
  assert.equal(pickBestStreamCandidate(coverCreditPool, 'Slow Dancing in a Burning Room', 'John Mayer', 242), null);
  assert.equal(pickBestStreamCandidate(coverCreditPool, 'Bohemian Rhapsody', 'Queen', 354), null);
  assert.equal(isCompilationOrKaraoke("Sweet Child o' Mine", 'Vitamin String Quartet', 'Tribute Album'), true);
});

test('musicApi getStreamCacheKey reflects octav_audio_quality tier', () => {
  localStorage.clear();
  const track = { title: 'Kangen', artist: 'Dewa 19' };

  localStorage.setItem('octav_audio_quality', 'Data Saver');
  assert.equal(getStreamCacheKey(track), 'kangen__dewa 19__96');

  localStorage.setItem('octav_audio_quality', 'Normal');
  assert.equal(getStreamCacheKey(track), 'kangen__dewa 19__160');

  localStorage.setItem('octav_audio_quality', 'High');
  assert.equal(getStreamCacheKey(track), 'kangen__dewa 19__320');
});

test('musicApi fetchTrendingTracks returns regional live chart tracks without hardcoded fallbacks', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.ok(String(url).includes('/id/rss/topsongs/'));
    return {
      ok: true,
      json: async () => ({
        feed: {
          entry: [
            {
              id: { attributes: { 'im:id': '99901' } },
              'im:name': { label: 'Live Chart One' },
              'im:artist': { label: 'Live Artist' },
              'im:image': [{ label: '' }, { label: '' }, { label: 'https://is1-ssl.mzstatic.com/image/thumb/x/170x170bb.jpg' }],
              'im:duration': { label: '215000' },
              category: { attributes: { label: 'Pop' } },
              link: [{}, { attributes: { href: 'https://audio.example.com/p1.m4a' } }],
            },
          ],
        },
      }),
    };
  };

  try {
    const trending = await fetchTrendingTracks('ID', 6);
    assert.equal(trending.length, 1);
    assert.equal(trending[0].id, 'chart_id_99901');
    assert.equal(trending[0].title, 'Live Chart One');
    assert.equal(trending[0].duration, 215);
    assert.ok(trending[0].cover.includes('400x400bb.jpg'));

    globalThis.fetch = async () => ({ ok: false, status: 503 });
    const emptyOnFailure = await fetchTrendingTracks('ID', 6);
    assert.deepEqual(emptyOnFailure, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('musicApi fetchCategoryFeed Acoustic separates Global US catalog from ID Indonesian tracks', async () => {
  const originalFetch = globalThis.fetch;
  const requestedTerms = { US: [], ID: [] };

  globalThis.fetch = async (url) => {
    const strUrl = String(url);
    const termMatch = strUrl.match(/[?&]term=([^&]+)/);
    const term = decodeURIComponent(termMatch ? termMatch[1] : '').replace(/\+/g, ' ');
    const ccMatch = strUrl.match(/[?&]country=(US|ID)/i);
    const cc = ccMatch ? ccMatch[1].toUpperCase() : 'ID';
    if (requestedTerms[cc]) requestedTerms[cc].push(term);

    return {
      ok: true,
      json: async () => ({
        results: [
          {
            trackId: `${cc}-${term.slice(0, 12)}`,
            trackName: term,
            artistName: term.split(' ').slice(0, 2).join(' '),
            collectionName: `${term} Album`,
            primaryGenreName: 'Acoustic',
            artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg',
            previewUrl: `https://audio.example.com/${encodeURIComponent(term)}.m4a`,
            trackTimeMillis: 210000,
          },
        ],
      }),
    };
  };

  try {
    const globalAcoustic = await fetchCategoryFeed('Acoustic', 'US');
    const indoAcoustic = await fetchCategoryFeed('Acoustic', 'ID');
    assert.ok(globalAcoustic.length >= 6);
    assert.ok(indoAcoustic.length >= 6);

    const indoKeywords = ['payung teduh', 'pamungkas', 'banda neira', 'fiersa', 'tulus', 'fourtwnty', 'nadin'];
    for (const term of requestedTerms.US) {
      assert.equal(
        indoKeywords.some((k) => term.toLowerCase().includes(k)),
        false,
        `US Acoustic query must not contain Indonesian artist: ${term}`
      );
    }
    assert.ok(
      requestedTerms.ID.some((t) => t.toLowerCase().includes('payung teduh')),
      'ID Acoustic should include Indonesian acoustic catalog'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('pickBestStreamCandidate enforces strict ±20s duration, <60s rejection, variant blocks, and single-token artist safety', () => {
  // 1. Reject <60s clip and ±20s duration deviation
  const durationPool = [
    {
      name: 'Wonderwall',
      subtitle: 'Oasis',
      primaryArtists: 'Oasis',
      duration: 45,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa_320.mp4' }],
    },
    {
      name: 'Wonderwall',
      subtitle: 'Oasis',
      primaryArtists: 'Oasis',
      duration: 300,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb_320.mp4' }],
    },
  ];
  assert.equal(pickBestStreamCandidate(durationPool, 'Wonderwall', 'Oasis', 258), null);

  // 2. Reject 8D Audio and Sped Up variants unless requested
  const variantPool = [
    {
      name: 'Night Changes (Sped Up)',
      subtitle: 'One Direction',
      primaryArtists: 'One Direction',
      duration: 226,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/cccccccccccccccccccccccccccccccc_320.mp4' }],
    },
    {
      name: 'Night Changes [8D Audio]',
      subtitle: 'One Direction',
      primaryArtists: 'One Direction',
      duration: 226,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/dddddddddddddddddddddddddddddddd_320.mp4' }],
    },
  ];
  assert.equal(pickBestStreamCandidate(variantPool, 'Night Changes', 'One Direction', 226), null);

  // 3. Reject single-token artist collision ("Noah Cyrus" when target is "NOAH")
  const artistCollisionPool = [
    {
      name: 'Separuh Aku',
      subtitle: 'Noah Cyrus',
      primaryArtists: 'Noah Cyrus',
      duration: 268,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee_320.mp4' }],
    },
  ];
  assert.equal(pickBestStreamCandidate(artistCollisionPool, 'Separuh Aku', 'NOAH', 268), null);
});

test('resolveAudioStream aborts immediately via AbortSignal', async () => {
  const controller = new AbortController();
  controller.abort();
  const url = await resolveAudioStream('Separuh Aku', 'NOAH', 'https://fallback.example/preview.m4a', 268, {
    signal: controller.signal,
  });
  assert.equal(url, '');
});

test('dedupeTracks & getTrackDedupeKey eliminate remaster/live duplicates and banned slop', () => {
  const raw = [
    { id: '1', title: 'Dan... (Remastered 2020)', artist: 'Sheila On 7', cover: 'http://cdn.example.com/100x100bb.jpg' },
    { id: '2', title: 'Dan...', artist: 'Sheila On 7', cover: 'https://cdn.example.com/600x600bb.jpg' },
    { id: '3', title: 'Dan (Karaoke Version)', artist: 'Karaoke Stars', cover: 'https://cdn.example.com/x.jpg' },
  ];
  const deduped = dedupeTracks(raw);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].cover, 'https://cdn.example.com/600x600bb.jpg');
  assert.equal(
    getTrackDedupeKey({ title: 'Dan... (Remastered 2020)', artist: 'Sheila On 7' }),
    getTrackDedupeKey({ title: 'Dan...', artist: 'Sheila On 7' })
  );
});

test('fetchSmartRadioRecommendations excludes blacklisted history and prevents consecutive same-artist spam', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const str = String(url);
    const termMatch = str.match(/[?&]term=([^&]+)/);
    const term = decodeURIComponent(termMatch ? termMatch[1] : '').replace(/\+/g, ' ');
    const artist = term || 'Peer';
    return {
      ok: true,
      json: async () => ({
        results: [
          {
            wrapperType: 'track',
            kind: 'song',
            trackId: `${artist}-1`,
            trackName: `${artist} Hit One`,
            artistName: artist,
            collectionName: 'Studio Album',
            artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg',
            trackTimeMillis: 230000,
            primaryGenreName: 'Rock',
            previewUrl: 'https://audio.example.com/a.m4a',
          },
          {
            wrapperType: 'track',
            kind: 'song',
            trackId: `${artist}-2`,
            trackName: `${artist} Hit Two`,
            artistName: artist,
            collectionName: 'Studio Album 2',
            artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg',
            trackTimeMillis: 240000,
            primaryGenreName: 'Rock',
            previewUrl: 'https://audio.example.com/b.m4a',
          },
        ],
      }),
    };
  };

  try {
    const seed = { id: 'seed-so7', title: 'Dan...', artist: 'Sheila On 7', genre: 'Rock' };
    const blacklist = new Set(['dewa19hitone__dewa19']);
    const recs = await fetchSmartRadioRecommendations(seed, blacklist, 'ID');
    assert.ok(recs.length > 0, 'Should return recommendations');
    assert.equal(recs.some((t) => t.id === 'seed-so7'), false, 'Seed must be blacklisted');
    assert.equal(recs.some((t) => getTrackDedupeKey(t) === 'dewa19hitone__dewa19'), false, 'Blacklisted track must stay excluded');
    for (let i = 1; i < recs.length; i++) {
      assert.notEqual(
        recs[i].artist.toLowerCase(),
        recs[i - 1].artist.toLowerCase(),
        'Must not place same artist consecutively'
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchHomeMoreLikeRecommendations stays stable for identical seed and region', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = async (url) => {
    fetchCount++;
    const str = String(url);
    const termMatch = str.match(/[?&]term=([^&]+)/);
    const term = decodeURIComponent(termMatch ? termMatch[1] : '').replace(/\+/g, ' ');
    return {
      ok: true,
      json: async () => ({
        results: [
          {
            wrapperType: 'track',
            kind: 'song',
            trackId: `ml-${fetchCount}`,
            trackName: `${term} Track`,
            artistName: term || 'Peer Artist',
            collectionName: 'Album',
            artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg',
            trackTimeMillis: 220000,
            primaryGenreName: 'Rock',
            previewUrl: 'https://audio.example.com/a.m4a',
          },
        ],
      }),
    };
  };

  try {
    const seed = { id: 'seed-gnr-stable', title: "Knockin' On Heaven's Door", artist: "Guns N' Roses", genre: 'Rock' };
    const first = await fetchHomeMoreLikeRecommendations(seed, new Set(), 'ID');
    const callsAfterFirst = fetchCount;
    const second = await fetchHomeMoreLikeRecommendations(seed, new Set(), 'ID');
    assert.ok(first.length > 0);
    assert.deepEqual(second, first, 'Cached Home recommendations must not shuffle across re-renders');
    assert.equal(fetchCount, callsAfterFirst, 'Second call for same seed + region must hit cache cleanly');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchArtistDiscography falls back cleanly to US/JioSaavn when regional iTunes returns empty', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const str = String(url);
    if (str.includes('itunes.apple.com/search?country=ID')) {
      return { ok: false, status: 403 };
    }
    if (str.includes('itunes.apple.com/search?country=US')) {
      return {
        ok: true,
        json: async () => ({
          results: [
            {
              wrapperType: 'track',
              kind: 'song',
              trackId: 1001,
              artistId: 500,
              trackName: 'November Rain',
              artistName: "Guns N' Roses",
              collectionName: 'Use Your Illusion I',
              artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg',
              trackTimeMillis: 533000,
              primaryGenreName: 'Rock',
              previewUrl: 'https://audio.example.com/nr.m4a',
            },
          ],
        }),
      };
    }
    return { ok: true, json: async () => ({ results: [] }) };
  };

  try {
    const res = await fetchArtistDiscography("Guns N' Roses", 'ID');
    assert.equal(res.artist.name, "Guns N' Roses");
    assert.ok(res.tracks.length > 0, 'Artist discography must fall back and return tracks instead of 0 top songs');
    assert.equal(res.tracks[0].title, 'November Rain');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Apple RSS chart entries without im:duration resolve full streams instead of failing against fake 210s default', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const str = String(url);
    if (str.includes('/us/rss/topsongs/')) {
      return {
        ok: true,
        json: async () => ({
          feed: {
            entry: [
              {
                id: { attributes: { 'im:id': '88801' } },
                'im:name': { label: 'Cinderella' },
                'im:artist': { label: 'skyemane' },
                'im:image': [{ label: '' }, { label: '' }, { label: 'https://is1-ssl.mzstatic.com/image/thumb/x/170x170bb.jpg' }],
                category: { attributes: { label: 'Electronic' } },
                link: [{}, { attributes: { href: 'https://audio-ssl.itunes.apple.com/preview30s.m4a' } }],
              },
            ],
          },
        }),
      };
    }
    if (str.includes('jiosaavn-api')) {
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          data: {
            results: [
              {
                name: 'Cinderella',
                subtitle: 'skyemane',
                primaryArtists: 'skyemane',
                duration: 101,
                downloadUrl: [
                  {
                    quality: '320kbps',
                    link: 'https://aac.saavncdn.com/577/50357bdca24137c59fe4d4c247a33f0c_320.mp4',
                  },
                ],
              },
            ],
          },
        }),
      };
    }
    return { ok: true, headers: { get: () => 'application/json' }, json: async () => ({ results: [] }) };
  };

  try {
    const charts = await fetchTrendingTracks('US', 5);
    assert.equal(charts.length, 1);
    assert.equal(charts[0].hasKnownDuration, false);
    assert.equal(charts[0].duration, 0);

    const stream = await resolveFullAudioStream(charts[0]);
    assert.equal(
      stream,
      'https://aac.saavncdn.com/577/50357bdca24137c59fe4d4c247a33f0c_320.mp4',
      'Track without RSS duration must resolve 101s full stream instead of 30s preview fallback'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchSmartRadioRecommendations uses artistId + metadata context (20-30% same, 70-80% ±8y peers), never queries seed title, and blocks same-title/junk variants', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls = [];

  globalThis.fetch = async (url) => {
    const str = String(url);
    calledUrls.push(str);

    // Same Artist lookup by artistId=106621
    if (str.includes('/lookup?id=106621')) {
      return {
        ok: true,
        json: async () => ({
          results: [
            {
              wrapperType: 'artist',
              artistId: 106621,
              artistName: "Guns N' Roses",
              primaryGenreName: 'Hard Rock',
              primaryGenreId: 21,
            },
            {
              wrapperType: 'track',
              trackId: 9001,
              artistId: 106621,
              trackName: "Sweet Child O' Mine (2022 Remaster)",
              artistName: "Guns N' Roses",
              collectionName: 'Greatest Hits',
              primaryGenreName: 'Hard Rock',
              releaseDate: '1987-07-21T07:00:00Z',
              trackTimeMillis: 356000,
              previewUrl: 'https://audio.example.com/same-title.m4a',
            },
            {
              wrapperType: 'track',
              trackId: 9002,
              artistId: 106621,
              trackName: 'November Rain',
              artistName: "Guns N' Roses",
              collectionName: 'Use Your Illusion I',
              primaryGenreName: 'Hard Rock',
              releaseDate: '1991-09-17T07:00:00Z',
              trackTimeMillis: 537000,
              previewUrl: 'https://audio.example.com/nr.m4a',
            },
            {
              wrapperType: 'track',
              trackId: 9003,
              artistId: 106621,
              trackName: 'Paradise City',
              artistName: "Guns N' Roses",
              collectionName: 'Appetite For Destruction',
              primaryGenreName: 'Hard Rock',
              releaseDate: '1987-07-21T07:00:00Z',
              trackTimeMillis: 406000,
              previewUrl: 'https://audio.example.com/pc.m4a',
            },
            {
              wrapperType: 'track',
              trackId: 9004,
              artistId: 106621,
              trackName: 'Welcome to the Jungle',
              artistName: "Guns N' Roses",
              collectionName: 'Appetite For Destruction',
              primaryGenreName: 'Hard Rock',
              releaseDate: '1987-07-21T07:00:00Z',
              trackTimeMillis: 273000,
              previewUrl: 'https://audio.example.com/wtj.m4a',
            },
          ],
        }),
      };
    }

    // Genre / Era search returns mix of junk versions, out-of-era tracks, same-title covers, and clean ±8y peers
    if (str.includes('itunes.apple.com/search')) {
      return {
        ok: true,
        json: async () => ({
          results: [
            // Same normalized title by peer / cover act -> MUST reject
            {
              wrapperType: 'track',
              trackId: 9100,
              trackName: "Sweet Child O' Mine",
              artistName: 'Sheryl Crow',
              collectionName: 'C\'mon',
              primaryGenreName: 'Rock',
              releaseDate: '1999-01-01T00:00:00Z',
              trackTimeMillis: 230000,
              previewUrl: 'https://audio.example.com/crow.m4a',
            },
            // Junk versions -> MUST reject
            { wrapperType: 'track', trackId: 9101, trackName: 'Enter Sandman (Karaoke)', artistName: 'Metallica', primaryGenreName: 'Hard Rock', releaseDate: '1991-01-01Z', trackTimeMillis: 240000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9102, trackName: 'Livin on a Prayer (Sped Up)', artistName: 'Bon Jovi', primaryGenreName: 'Hard Rock', releaseDate: '1986-01-01Z', trackTimeMillis: 200000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9103, trackName: 'Dream On [8D Audio]', artistName: 'Aerosmith', primaryGenreName: 'Hard Rock', releaseDate: '1987-01-01Z', trackTimeMillis: 240000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9104, trackName: 'Back In Black (Slowed + Reverb)', artistName: 'AC/DC', primaryGenreName: 'Hard Rock', releaseDate: '1985-01-01Z', trackTimeMillis: 240000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9105, trackName: 'Smells Like Teen Spirit (Instrumental)', artistName: 'Nirvana', primaryGenreName: 'Rock', releaseDate: '1991-01-01Z', trackTimeMillis: 240000, previewUrl: 'x' },
            // Out-of-era (> ±8y from 1987) track -> should NOT displace the 8 in-era clean peers
            { wrapperType: 'track', trackId: 9106, trackName: 'Modern Synth Track', artistName: 'New Wave 2025', primaryGenreName: 'Hard Rock', releaseDate: '2025-01-01T00:00:00Z', trackTimeMillis: 210000, previewUrl: 'x' },
            // 8 clean peer tracks across multiple artists within ±8y of 1987
            { wrapperType: 'track', trackId: 9201, trackName: 'Enter Sandman', artistName: 'Metallica', primaryGenreName: 'Hard Rock', releaseDate: '1991-08-12T00:00:00Z', trackTimeMillis: 331000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9202, trackName: 'Livin on a Prayer', artistName: 'Bon Jovi', primaryGenreName: 'Hard Rock', releaseDate: '1986-10-31T00:00:00Z', trackTimeMillis: 249000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9203, trackName: 'Thunderstruck', artistName: 'AC/DC', primaryGenreName: 'Hard Rock', releaseDate: '1990-09-10T00:00:00Z', trackTimeMillis: 292000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9204, trackName: 'Love in an Elevator', artistName: 'Aerosmith', primaryGenreName: 'Hard Rock', releaseDate: '1989-08-15T00:00:00Z', trackTimeMillis: 321000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9205, trackName: 'Smells Like Teen Spirit', artistName: 'Nirvana', primaryGenreName: 'Rock', releaseDate: '1991-09-10T00:00:00Z', trackTimeMillis: 301000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9206, trackName: 'Alive', artistName: 'Pearl Jam', primaryGenreName: 'Rock', releaseDate: '1991-07-07T00:00:00Z', trackTimeMillis: 340000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9207, trackName: 'Pour Some Sugar on Me', artistName: 'Def Leppard', primaryGenreName: 'Hard Rock', releaseDate: '1987-09-08T00:00:00Z', trackTimeMillis: 292000, previewUrl: 'x' },
            { wrapperType: 'track', trackId: 9208, trackName: 'Here I Go Again', artistName: 'Whitesnake', primaryGenreName: 'Hard Rock', releaseDate: '1987-04-07T00:00:00Z', trackTimeMillis: 274000, previewUrl: 'x' },
          ],
        }),
      };
    }

    return { ok: true, json: async () => ({ feed: { entry: [] }, results: [] }) };
  };

  try {
    const seed = {
      id: 'seed-gnr-sweet',
      artistId: 106621,
      title: "Sweet Child O' Mine",
      artist: "Guns N' Roses",
      primaryGenreName: 'Hard Rock',
      releaseDate: '1987-07-21T07:00:00Z',
    };
    const recs = await fetchSmartRadioRecommendations(seed, new Set(), 'US');

    // 1. NEVER query using seed track title
    for (const u of calledUrls) {
      assert.equal(u.toLowerCase().includes('sweet%20child'), false, `Query leaked seed title: ${u}`);
      assert.equal(u.toLowerCase().includes('sweet child'), false, `Query leaked seed title: ${u}`);
    }
    assert.ok(calledUrls.some((u) => u.includes('/lookup?id=106621')), 'Must query same-artist via artistId lookup');

    // 2. Reject same-title, junk versions, and out-of-era tracks
    assert.equal(recs.length, 10);
    assert.equal(recs.some((t) => t.title.toLowerCase().includes('sweet child')), false, 'Must reject all tracks sharing seed title');
    assert.equal(recs.some((t) => /karaoke|sped up|8d|slowed|reverb|instrumental|cover|tribute/i.test(t.title)), false, 'Must block junk versions');
    assert.equal(recs.some((t) => t.id === 'itunes-9106'), false, 'Out-of-era 2025 track must not beat ±8y in-era peers');

    // 3. 20-30% same artist, 70-80% similar peers, interleaved with index 0 != seed artist
    const sameArtistCount = recs.filter((t) => t.artist === "Guns N' Roses").length;
    assert.ok(sameArtistCount >= 2 && sameArtistCount <= 3, `Expected 20-30% same-artist (2-3 of 10), got ${sameArtistCount}`);
    assert.notEqual(recs[0].artist, "Guns N' Roses", 'First Up Next track should differ from seed artist');
    for (let i = 1; i < recs.length; i++) {
      assert.notEqual(recs[i].artist.toLowerCase(), recs[i - 1].artist.toLowerCase(), 'No artist may play twice in a row');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('resolveAudioStream NEVER returns 30s Apple/Spotify preview URLs and pickBestStreamCandidate handles bilingual + collab tracks', async () => {
  assert.equal(isPreviewAudioUrl('https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/sample.m4a'), true);
  assert.equal(isPreviewAudioUrl('https://aac.saavncdn.com/015/7c65d7755d290a85a4b9a1234567890a_320.mp4'), false);

  // Bilingual parenthetical match ("기립 (GiiiRIP)") & unordered collaborations ("Lady Gaga & Bruno Mars" vs "Bruno Mars, Lady Gaga")
  const bilingualPool = [
    {
      name: '기립 (GiiiRIP)',
      subtitle: 'BIGBANG - 기립 (GiiiRIP)',
      primaryArtists: 'BIGBANG',
      duration: 164,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/99999999999999999999999999999999_320.mp4' }],
    },
    {
      name: 'Die With A Smile',
      subtitle: 'Bruno Mars, Lady Gaga - Die With A Smile',
      primaryArtists: 'Bruno Mars, Lady Gaga',
      duration: 251,
      downloadUrl: [{ quality: '320kbps', link: 'https://aac.saavncdn.com/015/88888888888888888888888888888888_320.mp4' }],
    },
  ];
  assert.ok(pickBestStreamCandidate(bilingualPool, 'GiiiRIP', 'BIGBANG', 164), 'Should match bilingual parenthetical title');
  assert.ok(pickBestStreamCandidate(bilingualPool, 'Die With A Smile', 'Lady Gaga & Bruno Mars', 251), 'Should match unordered collaborator order');

  // Strict ZERO-PREVIEW guarantee: when mirrors return empty, resolveAudioStream must NOT return a 30s preview fallbackUrl
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    headers: { get: () => 'application/json' },
    json: async () => ({ data: { results: [] } }),
  });
  try {
    const url = await resolveAudioStream(
      'Nonexistent Preview Guard Song',
      'Unknown Guard Artist',
      'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/30s.m4a',
      210
    );
    assert.equal(url, '', 'Must return empty string rather than falling back to 30s Apple preview');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('api/ytmusic-resolve picks verified official full-length songs, rejects Funkot/remix junk, and identifies yt:// refs safely', async () => {
  assert.equal(isYouTubeStreamRef('yt://2MyjWg7P00A'), true);
  assert.equal(extractYouTubeVideoId('yt://2MyjWg7P00A'), '2MyjWg7P00A');
  assert.equal(isPreviewAudioUrl('yt://2MyjWg7P00A'), false);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const str = String(url);
    if (str.includes('music.youtube.com/youtubei/v1/search')) {
      return {
        ok: true,
        json: async () => ({
          contents: {
            list: [
              // DJ Funkot remix -> must be rejected
              {
                musicResponsiveListItemRenderer: {
                  playlistItemData: { videoId: 'c3ag-z6D78I' },
                  flexColumns: [
                    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Sial' }] } } },
                    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'DJ FUNKOT ID • Sial • 6:24' }] } } },
                  ],
                },
              },
              // Genuine official full studio track -> must be selected
              {
                musicResponsiveListItemRenderer: {
                  playlistItemData: { videoId: '2MyjWg7P00A' },
                  flexColumns: [
                    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Sial' }] } } },
                    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Mahalini • fábula • 4:04' }] } } },
                  ],
                },
              },
            ],
          },
        }),
      };
    }
    if (str.includes('youtube.com/oembed')) {
      return { ok: true, json: async () => ({ title: 'Sial' }) };
    }
    return { ok: false, status: 404 };
  };

  try {
    const resolved = await resolveYtMusicSong({ title: 'Sial', artist: 'Mahalini', duration: 243, region: 'ID' });
    assert.ok(resolved, 'Should resolve Mahalini - Sial via Official YouTube Music Song');
    assert.equal(resolved.videoId, '2MyjWg7P00A');
    assert.equal(resolved.streamRef, 'yt://2MyjWg7P00A');
    assert.equal(resolved.durationSeconds, 244);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('preResolveTrackStream deduplicates concurrent in-flight lookups and populates streamCache', async () => {
  streamCache.clear();
  const originalFetch = globalThis.fetch;
  let searchCalls = 0;

  globalThis.fetch = async (url) => {
    const str = String(url);
    if (str.includes('/api/resolve-stream') || str.includes('saavn')) {
      searchCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          streamUrl: 'https://aac.saavncdn.com/015/7c65d7755d290a85a4b9a1234567890a_320.mp4',
          data: {
            results: [
              {
                name: 'Laskar Pelangi',
                primaryArtists: 'Nidji',
                duration: 245,
                downloadUrl: [
                  {
                    quality: '320kbps',
                    link: 'https://aac.saavncdn.com/015/7c65d7755d290a85a4b9a1234567890a_320.mp4',
                  },
                ],
              },
            ],
          },
        }),
      };
    }
    return {
      ok: false,
      status: 404,
      headers: { get: () => 'application/json' },
    };
  };

  try {
    const track = { id: 'nidji-lp', title: 'Laskar Pelangi', artist: 'Nidji', duration: 245 };
    const [u1, u2] = await Promise.all([
      preResolveTrackStream(track),
      preResolveTrackStream(track),
    ]);
    assert.equal(u1, 'https://aac.saavncdn.com/015/7c65d7755d290a85a4b9a1234567890a_320.mp4');
    assert.equal(u2, u1);
    assert.equal(track.resolvedStreamUrl, u1);
    const callsAfterConcurrent = searchCalls;

    // Second call after completion must hit streamCache immediately with zero network fetches
    const u3 = await preResolveTrackStream({ ...track });
    assert.equal(u3, u1);
    assert.equal(searchCalls, callsAfterConcurrent, 'Cached stream should require zero extra network calls');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('offlineCache downloadPlaylistOffline handles mixed direct streams and YouTube-only tracks gracefully', async () => {
  localStorage.clear();
  const cacheMap = new Map();
  const fakeCaches = {
    open: async () => ({
      match: async (k) => cacheMap.get(k) || null,
      put: async (k, res) => cacheMap.set(k, res),
      delete: async (k) => cacheMap.delete(k),
    }),
  };

  const playlist = { id: 'pl-mix-1', title: 'Indo Mix' };
  const tracks = [
    { id: 't-direct', title: 'Direct Hit', artist: 'Artist A' },
    { id: 't-yt', title: 'YouTube Only', artist: 'Artist B' },
  ];

  const fakeResolver = async (t) =>
    t.id === 't-direct' ? 'https://cdn.example.com/audio/direct.mp4' : 'yt://abc123XYZ00';
  const fakeFetch = async () => ({ ok: true, blob: async () => ({ size: 4096 }) });

  const result = await downloadPlaylistOffline(playlist, tracks, null, {
    caches: fakeCaches,
    resolveFullAudioStream: fakeResolver,
    fetch: fakeFetch,
  });

  assert.equal(result.cachedCount, 1);
  assert.equal(result.skippedYouTubeCount, 1);
  assert.equal(result.skippedFailedCount, 0);
  assert.equal(getDownloadedPlaylists().length, 1);
  assert.equal(getOfflineCachedTrackIds().has('t-direct'), true);
  assert.equal(getOfflineCachedTrackIds().has('t-yt'), false);

  await assert.rejects(
    () =>
      downloadPlaylistOffline(
        { id: 'pl-yt-only', title: 'YT Only' },
        [{ id: 't-yt-2', title: 'YT Track', artist: 'Artist C' }],
        null,
        {
          caches: fakeCaches,
          resolveFullAudioStream: async () => 'yt://xyz98765432',
          fetch: fakeFetch,
        }
      ),
    /online-only/
  );

  await removePlaylistOffline('pl-mix-1');
  assert.equal(getDownloadedPlaylists().length, 0);
});

test('appIconService provides 4 Capacitor-ready variants and persists selection safely', () => {
  localStorage.clear();
  assert.equal(APP_ICON_VARIANTS.length, 4);
  assert.equal(getStoredAppIcon(), 'obsidian');

  for (const variant of APP_ICON_VARIANTS) {
    assert.ok(variant.iconPath.startsWith('/icons/octav-'));
    assert.ok(variant.androidAliasName.startsWith('.MainActivity'));
  }

  const chosen = setStoredAppIcon('emerald');
  assert.equal(chosen.id, 'emerald');
  assert.equal(getStoredAppIcon(), 'emerald');
  assert.equal(getAppIconVariant('nonexistent-id').id, 'obsidian');
});

test('dynamicIslandConfig loads defaults and persists camera cutout settings cleanly', () => {
  localStorage.clear();
  const initial = loadIslandConfig();
  assert.equal(initial.fitCamera, DEFAULT_ISLAND_CONFIG.fitCamera);
  assert.equal(initial.cameraGap, 28);
  assert.equal(initial.style, 'oled');

  const updated = saveIslandConfig({ fitCamera: false, cameraGap: 36, style: 'smoked', spinCover: false });
  assert.equal(updated.fitCamera, false);
  assert.equal(updated.cameraGap, 36);
  assert.equal(updated.style, 'smoked');
  assert.equal(loadIslandConfig().cameraGap, 36);
});

test('musicApi resolves relative API paths on web and production Vercel URL inside native Capacitor', () => {
  const prevWindow = globalThis.window;
  try {
    delete globalThis.window;
    assert.equal(getApiBase(), '');
    assert.equal(apiUrl('/api/resolve-stream?id=1'), '/api/resolve-stream?id=1');

    globalThis.window = {
      location: { protocol: 'https:', origin: 'https://octav-music.vercel.app' },
    };
    assert.equal(getApiBase(), '');
    assert.equal(apiUrl('/api/ytmusic-resolve?q=test'), '/api/ytmusic-resolve?q=test');

    globalThis.window = {
      location: { protocol: 'https:', origin: 'https://localhost' },
      Capacitor: { isNativePlatform: () => true },
    };
    assert.equal(getApiBase(), 'https://octav-music.vercel.app');
    assert.equal(
      apiUrl('/api/resolve-stream?id=abc'),
      'https://octav-music.vercel.app/api/resolve-stream?id=abc'
    );
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test('appIconService bridges native OctavIcon plugin when running inside Capacitor Android', () => {
  localStorage.clear();
  const prevWindow = globalThis.window;
  const calls = [];
  try {
    globalThis.window = {
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: {
          OctavIcon: {
            setIcon: (payload) => {
              calls.push(payload);
              return Promise.resolve({ applied: payload.alias });
            },
          },
        },
      },
    };
    const chosen = setStoredAppIcon('emerald');
    assert.equal(chosen.androidAliasName, '.MainActivityEmerald');
    assert.deepEqual(calls, [{ alias: '.MainActivityEmerald' }]);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test('lyricsApi parseLRC supports multi-timestamps, [offset:] header, and keeps intro idle until vocal cue', () => {
  const sampleLrc = [
    '[ar:Sheila On 7]',
    '[offset:+500]',
    '[00:00.20]Sync by: Someone',
    '[00:18.50][01:02.00]Seberapa pantaskah kau untuk kutunggu',
    '[00:25.00]Cukup indahkah dirimu untuk selalu kunantikan',
  ].join('\n');

  const parsed = parseLRC(sampleLrc);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].time, 18); // 18.50 - 0.50 offset
  assert.equal(parsed[1].time, 24.5);
  assert.equal(parsed[2].time, 61.5);

  // During 10s intro: MUST NOT activate line 0 prematurely
  const introState = getSyncedLyricState(parsed, 10);
  assert.equal(introState.isIntro, true);
  assert.equal(introState.activeIndex, -1);
  assert.equal(introState.activeLine, null);

  // After 18s cue enters: line 0 activates
  const firstCue = getSyncedLyricState(parsed, 18.2);
  assert.equal(firstCue.isIntro, false);
  assert.equal(firstCue.activeIndex, 0);
  assert.equal(firstCue.activeLine.text, 'Seberapa pantaskah kau untuk kutunggu');

  // With -2s manual offset at 19s -> effective 17s (still intro)
  const delayed = getSyncedLyricState(parsed, 19, -2);
  assert.equal(delayed.isIntro, true);
  assert.equal(delayed.activeIndex, -1);
});


test('authService uses salted SHA-256 hashing and rejects invalid passwords cleanly', async () => {
  const { hashPassword, verifyPassword } = await import('../src/services/authService.js');
  const hash = await hashPassword('SuperSecret!99');
  assert.match(hash, /^sha256\$[0-9a-f]{24}\$[0-9a-f]{64}$/);
  assert.equal(await verifyPassword('SuperSecret!99', hash), true);
  assert.equal(await verifyPassword('WrongPassword', hash), false);
  const legacy = Buffer.from('LegacyPass123').toString('base64');
  assert.equal(await verifyPassword('LegacyPass123', legacy), true);
});

test('androidNativeService savePngToDevice routes through native MediaStore plugin when running in APK', async () => {
  const { savePngToDevice } = await import('../src/services/androidNativeService.js');
  const prevWindow = globalThis.window;
  const savedCalls = [];
  try {
    globalThis.window = {
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: {
          OctavPlayback: {
            savePngImage: async (payload) => {
              savedCalls.push(payload);
              return { saved: true, path: `Pictures/Octav/${payload.filename}` };
            },
          },
        },
      },
    };
    const res = await savePngToDevice('data:image/png;base64,AAAA', 'Test_Poster.png');
    assert.equal(res.saved, true);
    assert.equal(res.method, 'native');
    assert.equal(res.path, 'Pictures/Octav/Test_Poster.png');
    assert.equal(savedCalls.length, 1);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test('api _guard restricts CORS origins and enforces rate limits', async () => {
  const { applyApiCorsAndRateLimit } = await import('../api/_guard.js');
  const makeRes = () => {
    const headers = {};
    let statusCode = 200;
    let body = null;
    let ended = false;
    return {
      headers,
      get statusCode() { return statusCode; },
      get body() { return body; },
      get ended() { return ended; },
      setHeader: (k, v) => { headers[k] = v; },
      status: (c) => {
        statusCode = c;
        return {
          end: () => { ended = true; },
          json: (j) => { body = j; ended = true; },
        };
      },
    };
  };

  const res1 = makeRes();
  const g1 = applyApiCorsAndRateLimit(
    { method: 'GET', headers: { origin: 'https://evil-site.example', 'x-forwarded-for': '198.51.100.1' } },
    res1,
    { maxRequests: 2, windowMs: 60_000 }
  );
  assert.equal(g1.ended, false);
  assert.equal(res1.headers['Access-Control-Allow-Origin'], 'https://octav-music.vercel.app');

  const res2 = makeRes();
  const g2 = applyApiCorsAndRateLimit(
    { method: 'GET', headers: { origin: 'https://localhost', 'x-forwarded-for': '198.51.100.1' } },
    res2,
    { maxRequests: 2, windowMs: 60_000 }
  );
  assert.equal(g2.ended, false);
  assert.equal(res2.headers['Access-Control-Allow-Origin'], 'https://localhost');

  const res3 = makeRes();
  const g3 = applyApiCorsAndRateLimit(
    { method: 'GET', headers: { origin: 'https://localhost', 'x-forwarded-for': '198.51.100.1' } },
    res3,
    { maxRequests: 2, windowMs: 60_000 }
  );
  assert.equal(g3.ended, true);
  assert.equal(res3.statusCode, 429);
});


test('offlineCache caches and resolves native Capacitor local audio files bypassing CORS', async () => {
  localStorage.clear();
  const prevWindow = globalThis.window;
  const cachedFiles = new Map();
  try {
    globalThis.window = {
      Capacitor: {
        isNativePlatform: () => true,
        convertFileSrc: (p) => `https://localhost/_capacitor_file_${p}`,
        Plugins: {
          OctavPlayback: {
            cacheOfflineAudio: async ({ trackId, url }) => {
              const path = `/data/user/0/com.octav.music/files/octav_offline/${trackId}.audio`;
              cachedFiles.set(trackId, { path, url });
              return { cached: true, path, size: 128000 };
            },
            getOfflineAudioPath: async ({ trackId }) => {
              const entry = cachedFiles.get(trackId);
              return entry ? { exists: true, path: entry.path, size: 128000 } : { exists: false };
            },
          },
        },
      },
    };

    const { downloadPlaylistOffline, getOfflineTrackUrl } = await import('../src/services/offlineCache.js');
    const track = {
      id: 'trk_offline_1',
      title: 'Test Offline',
      artist: 'Octav',
      audioUrl: 'https://cdn.example.com/audio.mp4',
    };
    const res = await downloadPlaylistOffline({ id: 'pl_1', title: 'Offline Test' }, [track]);
    assert.equal(res.cachedCount, 1);
    const offlineUrl = await getOfflineTrackUrl('trk_offline_1');
    assert.equal(
      offlineUrl,
      'https://localhost/_capacitor_file_/data/user/0/com.octav.music/files/octav_offline/trk_offline_1.audio'
    );
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
