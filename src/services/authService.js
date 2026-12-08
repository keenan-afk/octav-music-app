/**
 * Octav Hybrid Authentication & Cloud Sync Engine
 * Seamlessly pairs Supabase Cloud Auth & Metadata with Instant Local Offline Storage
 */
import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { isNativeAndroid, openExternalOAuthUrl } from './androidNativeService.js';

const STORAGE_KEY_USERS = 'octav_users_db';
const LEGACY_STORAGE_KEY_USERS = 'vetra_users_db';
const STORAGE_KEY_SESSION = 'octav_auth_session';
const LEGACY_STORAGE_KEY_SESSION = 'vetra_auth_session';

function createRandomSalt(byteLen = 12) {
  const bytes = new Uint8Array(byteLen);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLen; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password, salt = createRandomSalt()) {
  const input = `${salt}:${String(password || '')}`;
  const subtle = globalThis.crypto?.subtle;
  if (subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return `sha256$${salt}$${hex}`;
  }
  throw new Error('Secure WebCrypto hashing is unavailable in this environment.');
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  if (storedHash.startsWith('sha256$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const recomputed = await hashPassword(password, parts[1]);
    return recomputed === storedHash;
  }
  // Backward-compatible legacy check for older local records before upgrading to salted SHA-256
  try {
    return typeof btoa === 'function' && storedHash === btoa(password);
  } catch {
    return false;
  }
}

/**
 * Get 1-2 uppercase clean initials for fallback avatars
 * Prevents awkward name clipping (e.g. "keenannn" clipping to "keena")
 */
export function getInitials(name) {
  if (!name) return 'O';
  const clean = name.trim().replace(/^@/, '');
  const parts = clean.split(/[\s_.-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

/**
 * Format a Supabase User object into Octav's unified User model
 */
export function formatSupabaseUser(supabaseUser) {
  if (!supabaseUser) return null;
  const meta = supabaseUser.user_metadata || {};
  const email = supabaseUser.email || '';
  const username = meta.username || email.split('@')[0].replace(/[^a-z0-9_]/g, '');
  const displayName = meta.display_name || meta.full_name || username;
  const initials = getInitials(displayName);
  const avatar =
    meta.avatar_url ||
    meta.avatar ||
    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(initials)}&backgroundColor=1ed760&textColor=000000&chars=2`;

  return {
    id: supabaseUser.id,
    username,
    displayName,
    email,
    avatar,
    provider: supabaseUser.app_metadata?.provider || 'supabase',
    createdAt: new Date(supabaseUser.created_at || Date.now()).getTime(),
    verified: Boolean(supabaseUser.email_confirmed_at || supabaseUser.confirmed_at),
    isSupabase: true,
    cloudLibrary: {
      likedTracks: Array.isArray(meta.likedTracks) ? meta.likedTracks : null,
      customPlaylists: Array.isArray(meta.customPlaylists) ? meta.customPlaylists : null,
      followedArtists: Array.isArray(meta.followedArtists) ? meta.followedArtists : null,
      listeningStats: meta.listeningStats || null,
      lastSyncedAt: meta.lastSyncedAt || null,
    },
    rawUser: supabaseUser,
  };
}

/**
 * Local Users Database
 */
export function getUsersDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USERS) || localStorage.getItem(LEGACY_STORAGE_KEY_USERS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveUsersDB(users) {
  try {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  } catch (e) {
    console.warn('Failed saving users db:', e);
  }
}

/**
 * Active Session Management
 */
export function getCurrentSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SESSION) || localStorage.getItem(LEGACY_STORAGE_KEY_SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn('Failed reading auth session:', e);
    return null;
  }
}

export function saveSession(user) {
  try {
    if (user) {
      localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEY_SESSION);
      localStorage.removeItem(LEGACY_STORAGE_KEY_SESSION);
    }
  } catch (e) {
    console.warn('Failed updating auth session:', e);
  }
}

/**
 * Check Supabase and local storage for initial active session
 */
export async function getInitialSession() {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (!error && session?.user) {
        const formatted = formatSupabaseUser(session.user);
        saveSession(formatted);
        return formatted;
      }
    } catch (e) {
      console.warn('Supabase getInitialSession error:', e);
    }
  }
  return getCurrentSession();
}

/**
 * Sign Up with Username, Email, Password
 */
export async function signUp({ username, email, password, displayName }) {
  await new Promise((r) => setTimeout(r, 350)); // Tactile feedback

  const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanUsername || cleanUsername.length < 3) {
    throw new Error('Username must be at least 3 characters (letters, numbers, underscores).');
  }

  if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
    throw new Error('Please enter a valid email address.');
  }

  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const avatar = `https://api.dicebear.com/7.x/identicon/svg?seed=${cleanUsername}&backgroundColor=1ed760,050507`;

  // 1. Try Supabase Auth First
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          username: cleanUsername,
          display_name: displayName?.trim() || cleanUsername,
          avatar,
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (data?.user) {
      const formatted = formatSupabaseUser(data.user);
      saveSession(formatted);

      // Also record in local users registry for offline/username lookups
      const users = getUsersDB();
      if (!users.some((u) => u.id === formatted.id || u.email === cleanEmail)) {
        users.push({
          id: formatted.id,
          username: cleanUsername,
          displayName: formatted.displayName,
          email: cleanEmail,
          avatar,
          provider: 'supabase',
          createdAt: Date.now(),
        });
        saveUsersDB(users);
      }

      migrateGuestDataToUser(formatted.id);

      if (!data.session) {
        return {
          ...formatted,
          needsEmailVerification: true,
          verificationMessage: 'Account registered! Please check your email inbox to verify.',
        };
      }

      return formatted;
    }
  }

  // 2. Fallback to Local Auth DB if Supabase not configured
  const users = getUsersDB();

  if (users.some((u) => u.username === cleanUsername)) {
    throw new Error(`Username @${cleanUsername} is already taken.`);
  }

  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error(`An account with email ${cleanEmail} already exists.`);
  }

  const passwordHash = await hashPassword(password);
  const newUser = {
    id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    username: cleanUsername,
    displayName: displayName?.trim() || cleanUsername,
    email: cleanEmail,
    passwordHash,
    avatar,
    provider: 'password',
    createdAt: Date.now(),
    verified: true,
  };

  users.push(newUser);
  saveUsersDB(users);
  saveSession(newUser);
  migrateGuestDataToUser(newUser.id);

  return newUser;
}

/**
 * Sign In with (Email OR Username) + Password
 */
export async function signIn({ identifier, password }) {
  await new Promise((r) => setTimeout(r, 350));

  const cleanIdentifier = identifier.trim().toLowerCase();

  if (!cleanIdentifier) {
    throw new Error('Please enter your email address or username.');
  }

  if (!password) {
    throw new Error('Please enter your password.');
  }

  let targetEmail = cleanIdentifier;

  // Check if identifier is a username from our local registry
  const users = getUsersDB();
  const matchedUser = users.find(
    (u) =>
      u.email.toLowerCase() === cleanIdentifier ||
      u.username.toLowerCase() === cleanIdentifier.replace(/^@/, '')
  );

  if (matchedUser && matchedUser.email) {
    targetEmail = matchedUser.email;
  }

  // 1. Try Supabase Auth First
  if (isSupabaseConfigured && supabase && targetEmail.includes('@')) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: targetEmail,
      password,
    });

    if (error) {
      // If email not yet confirmed
      if (error.message.toLowerCase().includes('email not confirmed')) {
        throw new Error('Email not confirmed. Check your inbox or turn off "Confirm email" in Supabase Auth settings.');
      }
      // If not found in Supabase or wrong password, let's check error message
      throw new Error(error.message);
    }

    if (data?.user) {
      const formatted = formatSupabaseUser(data.user);
      saveSession(formatted);
      migrateGuestDataToUser(formatted.id);
      return formatted;
    }
  }

  // 2. Fallback to Local Auth DB
  if (!matchedUser) {
    throw new Error('No Octav account found with that email or username.');
  }

  if (matchedUser.passwordHash) {
    const valid = await verifyPassword(password, matchedUser.passwordHash);
    if (!valid) {
      throw new Error('Incorrect password. Please try again.');
    }
    if (!matchedUser.passwordHash.startsWith('sha256$')) {
      matchedUser.passwordHash = await hashPassword(password);
      saveUsersDB(users);
    }
  }

  saveSession(matchedUser);
  migrateGuestDataToUser(matchedUser.id);

  return matchedUser;
}

/**
 * Continue with Google (Strict Real Supabase OAuth)
 * - Web/PWA: redirects browser cleanly to Google OAuth
 * - Capacitor Android APK: launches system browser / Custom Tabs and catches `com.octav.music://auth-callback`
 */
export async function signInWithGoogle() {
  if (isSupabaseConfigured && supabase) {
    const native = isNativeAndroid();
    const redirectTo = native ? 'com.octav.music://auth-callback' : window.location.origin;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        ...(native ? { skipBrowserRedirect: true } : {}),
      },
    });

    if (error) {
      throw error;
    }

    if (data?.url) {
      if (native) {
        const opened = await openExternalOAuthUrl(data.url);
        if (!opened) {
          throw new Error('Could not launch external browser for Google Sign-In.');
        }
        return null;
      }
      window.location.href = data.url;
      return null;
    }
  }

  throw new Error('Google OAuth is not configured on this server. Please sign in with Email & Password.');
}

export async function handleOAuthCallbackUrl(rawUrl) {
  if (!rawUrl || !isSupabaseConfigured || !supabase) return null;
  try {
    const parsed = new URL(rawUrl);
    const code = parsed.searchParams.get('code');
    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data?.session?.user) {
        const formatted = formatSupabaseUser(data.session.user);
        saveSession(formatted);
        migrateGuestDataToUser(formatted.id);
        return formatted;
      }
    }

    const hashStr = String(parsed.hash || '').replace(/^#/, '');
    if (hashStr) {
      const hashParams = new URLSearchParams(hashStr);
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');
      if (accessToken && refreshToken) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (!error && data?.session?.user) {
          const formatted = formatSupabaseUser(data.session.user);
          saveSession(formatted);
          migrateGuestDataToUser(formatted.id);
          return formatted;
        }
      }
    }
  } catch (err) {
    console.warn('OAuth deep-link callback parse warning:', err);
  }
  return null;
}

/**
 * Sign Out
 */
export async function signOut() {
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('Supabase signOut error:', e);
    }
  }
  saveSession(null);
}

/**
 * Update Profile Details
 */
export async function updateProfile(userId, { displayName, avatar }) {
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.updateUser({
        data: {
          ...(displayName ? { display_name: displayName.trim() } : {}),
          ...(avatar ? { avatar_url: avatar } : {}),
        },
      });
    } catch (e) {
      console.warn('Supabase updateUser error:', e);
    }
  }

  const users = getUsersDB();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx !== -1) {
    if (displayName) users[idx].displayName = displayName.trim();
    if (avatar) users[idx].avatar = avatar;
    saveUsersDB(users);
  }

  const current = getCurrentSession();
  if (current && current.id === userId) {
    const updated = {
      ...current,
      ...(displayName ? { displayName: displayName.trim() } : {}),
      ...(avatar ? { avatar } : {}),
    };
    saveSession(updated);
    return updated;
  }
  return current;
}

/**
 * Migrate unauthenticated guest data to the user's isolated storage
 * Supports both active `octav_*` keys and legacy `spotify_liquid_*` / `vetra_*` keys.
 */
export function migrateGuestDataToUser(userId) {
  if (!userId) return;

  try {
    // 1. Liked Tracks
    const guestLiked =
      localStorage.getItem('octav_liked_tracks') ||
      localStorage.getItem('spotify_liquid_liked_tracks');
    if (guestLiked) {
      const parsedGuest = JSON.parse(guestLiked);
      if (Array.isArray(parsedGuest) && parsedGuest.length > 0) {
        const userKey = `octav_user_${userId}_liked_tracks`;
        const legacyKey = `vetra_user_${userId}_liked_tracks`;
        const existingUser = localStorage.getItem(userKey) || localStorage.getItem(legacyKey);
        const parsedUser = existingUser ? JSON.parse(existingUser) : [];

        const existingIds = new Set(parsedUser.map((t) => t.id));
        const merged = [...parsedUser];
        parsedGuest.forEach((t) => {
          if (t?.id && !existingIds.has(t.id)) {
            merged.push(t);
          }
        });
        localStorage.setItem(userKey, JSON.stringify(merged));
      }
    }

    // 2. Custom Playlists
    const guestPlaylists =
      localStorage.getItem('octav_guest_custom_playlists') ||
      localStorage.getItem('spotify_liquid_custom_playlists');
    if (guestPlaylists) {
      const parsedGuest = JSON.parse(guestPlaylists);
      if (Array.isArray(parsedGuest) && parsedGuest.length > 0) {
        const userKey = `octav_user_${userId}_custom_playlists`;
        const legacyKey = `vetra_user_${userId}_custom_playlists`;
        const existingUser = localStorage.getItem(userKey) || localStorage.getItem(legacyKey);
        const parsedUser = existingUser ? JSON.parse(existingUser) : [];

        const existingIds = new Set(parsedUser.map((p) => p.id));
        const merged = [...parsedUser];
        parsedGuest.forEach((p) => {
          if (p?.id && !existingIds.has(p.id)) {
            merged.push(p);
          }
        });
        localStorage.setItem(userKey, JSON.stringify(merged));
      }
    }

    // 3. Recently Played
    const guestRecent =
      localStorage.getItem('octav_recent_tracks') ||
      localStorage.getItem('spotify_liquid_recent_tracks');
    if (guestRecent) {
      const parsedGuest = JSON.parse(guestRecent);
      if (Array.isArray(parsedGuest) && parsedGuest.length > 0) {
        const userKey = `octav_user_${userId}_recent_tracks`;
        const existingUser = localStorage.getItem(userKey);
        const parsedUser = existingUser ? JSON.parse(existingUser) : [];
        const existingIds = new Set(parsedUser.map((t) => t.id));
        const merged = [...parsedUser];
        parsedGuest.forEach((t) => {
          if (t?.id && !existingIds.has(t.id)) {
            merged.push(t);
          }
        });
        localStorage.setItem(userKey, JSON.stringify(merged.slice(0, 25)));
      }
    }

    // 4. Followed Artists
    const guestFollowed =
      localStorage.getItem('octav_followed_artists') ||
      localStorage.getItem('vetra_followed_artists');
    if (guestFollowed) {
      const parsedGuest = JSON.parse(guestFollowed);
      if (Array.isArray(parsedGuest) && parsedGuest.length > 0) {
        const userKey = `octav_user_${userId}_followed_artists`;
        const legacyKey = `vetra_user_${userId}_followed_artists`;
        const existingUser = localStorage.getItem(userKey) || localStorage.getItem(legacyKey);
        const parsedUser = existingUser ? JSON.parse(existingUser) : [];

        const merged = Array.from(new Set([...parsedUser, ...parsedGuest]));
        localStorage.setItem(userKey, JSON.stringify(merged));
      }
    }
  } catch (e) {
    console.warn('Guest data migration note:', e);
  }
}
