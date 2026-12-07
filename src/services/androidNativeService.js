/**
 * Safe bridge to Octav Android native services (Capacitor APK).
 * On Web/PWA, all methods no-op cleanly without errors.
 */

function getPlaybackPlugin() {
  if (typeof window === 'undefined') return null;
  try {
    const cap = window.Capacitor;
    const isNative = typeof cap?.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
    if (!isNative) return null;
    return cap?.Plugins?.OctavPlayback || null;
  } catch {
    return null;
  }
}

export function isNativeAndroid() {
  return Boolean(getPlaybackPlugin());
}

export async function syncNativePlaybackState(payload) {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.updateState !== 'function') return;
  try {
    await plugin.updateState({
      title: String(payload?.title || ''),
      artist: String(payload?.artist || ''),
      cover: String(payload?.cover || ''),
      lyric: String(payload?.lyric || ''),
      isPlaying: Boolean(payload?.isPlaying),
      duration: Number(payload?.duration || 0),
      currentTime: Number(payload?.currentTime || 0),
      overlayEnabled: Boolean(payload?.overlayEnabled),
      pillStyle: String(payload?.pillStyle || 'oled'),
      cameraGap: Number(payload?.cameraGap || 28),
    });
  } catch {}
}

export async function getOverlayPermissionStatus() {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.canDrawOverlays !== 'function') {
    return { supported: false, granted: false };
  }
  try {
    const res = await plugin.canDrawOverlays();
    return { supported: true, granted: Boolean(res?.granted) };
  } catch {
    return { supported: true, granted: false };
  }
}

export async function requestOverlayPermission() {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.requestOverlayPermission !== 'function') return false;
  try {
    await plugin.requestOverlayPermission();
    return true;
  } catch {
    return false;
  }
}

export async function requestNotificationPermissionIfNeeded() {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.requestNotificationPermission !== 'function') return true;
  try {
    const res = await plugin.requestNotificationPermission();
    return Boolean(res?.granted ?? true);
  } catch {
    return true;
  }
}

export function addNativeMediaCommandListener(handler) {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.addListener !== 'function' || typeof handler !== 'function') {
    return () => {};
  }
  let handle = null;
  try {
    Promise.resolve(
      plugin.addListener('mediaCommand', (data) => {
        if (data?.action) handler(data.action);
      })
    ).then((listenerHandle) => {
      handle = listenerHandle;
    });
  } catch {}
  return () => {
    try {
      handle?.remove?.();
    } catch {}
  };
}
