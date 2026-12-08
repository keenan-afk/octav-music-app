/**
 * Safe bridge to Octav Android native services (Capacitor APK).
 * On Web/PWA, methods use clean browser fallbacks or no-op without errors.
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
    const cues = Array.isArray(payload?.lyrics)
      ? payload.lyrics
          .filter((l) => l && Number.isFinite(Number(l.time)) && l.text)
          .map((l) => ({ time: Number(l.time), text: String(l.text) }))
      : [];
    await plugin.updateState({
      title: String(payload?.title || ''),
      artist: String(payload?.artist || ''),
      cover: String(payload?.cover || ''),
      lyric: String(payload?.lyric || ''),
      lyricsJson: cues.length > 0 ? JSON.stringify(cues) : '',
      lyricsOffset: Number(payload?.lyricsOffset || 0),
      playbackRate: Number(payload?.playbackRate || 1.0),
      isPlaying: Boolean(payload?.isPlaying),
      duration: Number(payload?.duration || 0),
      currentTime: Number(payload?.currentTime || 0),
      overlayEnabled: Boolean(payload?.overlayEnabled),
      fitCamera: payload?.fitCamera !== false,
      contentMode: String(payload?.contentMode || 'cover_lyric'),
      pillStyle: String(payload?.pillStyle || 'oled'),
      cameraGap: Number(payload?.cameraGap || 28),
    });
  } catch {}
}

export async function savePngToDevice(dataUrl, filename = 'Octav-Export.png') {
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new Error('Empty image data');
  }
  const plugin = getPlaybackPlugin();
  if (plugin && typeof plugin.savePngImage === 'function') {
    const res = await plugin.savePngImage({ dataUrl, filename });
    if (!res?.saved) {
      throw new Error('Could not save PNG to device gallery');
    }
    return { saved: true, method: 'native', path: res.path || 'Pictures/Octav' };
  }

  if (typeof document === 'undefined') {
    throw new Error('Download unavailable in this environment');
  }
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { saved: true, method: 'web' };
}

export async function sharePngFromDevice(dataUrl, filename = 'Octav-Share.png', title = 'Share from Octav') {
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new Error('Empty image data');
  }
  const plugin = getPlaybackPlugin();
  if (plugin && typeof plugin.sharePngImage === 'function') {
    const res = await plugin.sharePngImage({ dataUrl, filename, title });
    return { shared: Boolean(res?.shared), method: 'native' };
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof fetch === 'function') {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], filename, { type: 'image/png' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return { shared: true, method: 'web' };
    }
  }
  throw new Error('Sharing is not supported on this device');
}

export async function openExternalOAuthUrl(url) {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.openExternalAuth !== 'function') {
    return false;
  }
  const res = await plugin.openExternalAuth({ url });
  return Boolean(res?.opened);
}

export async function consumePendingAuthUrl() {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.consumePendingAuthUrl !== 'function') {
    return '';
  }
  try {
    const res = await plugin.consumePendingAuthUrl();
    return String(res?.url || '');
  } catch {
    return '';
  }
}

export async function cacheOfflineAudioNative(trackId, url) {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.cacheOfflineAudio !== 'function') return null;
  const res = await plugin.cacheOfflineAudio({ trackId: String(trackId), url: String(url) });
  return res?.cached ? res : null;
}

export async function getOfflineAudioUrlNative(trackId) {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.getOfflineAudioPath !== 'function') return '';
  try {
    const res = await plugin.getOfflineAudioPath({ trackId: String(trackId) });
    if (res?.exists && res?.path && typeof window.Capacitor?.convertFileSrc === 'function') {
      return window.Capacitor.convertFileSrc(res.path);
    }
  } catch {}
  return '';
}

export async function deleteOfflineAudioNative(trackId = '') {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.deleteOfflineAudio !== 'function') return;
  try {
    await plugin.deleteOfflineAudio({ trackId: String(trackId || '') });
  } catch {}
}

export function addNativeAuthCallbackListener(handler) {
  const plugin = getPlaybackPlugin();
  if (!plugin || typeof plugin.addListener !== 'function' || typeof handler !== 'function') {
    return () => {};
  }
  let handle = null;
  try {
    Promise.resolve(
      plugin.addListener('authCallback', (data) => {
        if (data?.url) handler(data.url);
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
