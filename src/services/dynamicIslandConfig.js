export const STORAGE_KEY_ISLAND_CONFIG = 'octav_dynamic_island_config';

export const DEFAULT_ISLAND_CONFIG = {
  enabled: true,
  outsideApp: true, // Android system overlay pill when app goes to background
  fitCamera: true, // Split/anchor cleanly around front camera cutout
  cameraGap: 28, // Camera hole gap width in px (16 - 56)
  style: 'oled', // 'oled' | 'smoked' | 'frosted'
  content: 'cover_lyric', // 'cover_lyric' | 'cover_eq' | 'lyric_only'
  spinCover: true,
  showGlow: true,
  blurOtherLines: true,
  showProgress: true,
  autoClose: true,
};

export function loadIslandConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ISLAND_CONFIG);
    if (!raw) return { ...DEFAULT_ISLAND_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_ISLAND_CONFIG,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return { ...DEFAULT_ISLAND_CONFIG };
  }
}

export function saveIslandConfig(nextConfig) {
  const merged = { ...DEFAULT_ISLAND_CONFIG, ...(nextConfig || {}) };
  try {
    localStorage.setItem(STORAGE_KEY_ISLAND_CONFIG, JSON.stringify(merged));
    // Keep legacy boolean key synced for backwards compatibility
    localStorage.setItem('octav_dynamic_island_lyrics', String(Boolean(merged.enabled)));
  } catch {}
  return merged;
}
