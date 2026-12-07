import { useState, useEffect, useCallback } from 'react';

export const STORAGE_KEY_THEME_MODE = 'octav_theme_mode';

export function resolveSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function getStoredThemeMode() {
  try {
    const val = localStorage.getItem(STORAGE_KEY_THEME_MODE);
    if (val === 'dark' || val === 'light' || val === 'system') return val;
  } catch {}
  return 'dark';
}

export function useTheme() {
  const [themeMode, setThemeModeState] = useState(() => getStoredThemeMode());
  const [systemTheme, setSystemTheme] = useState(() => resolveSystemTheme());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const sync = () => setSystemTheme(mq.matches ? 'light' : 'dark');
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const resolvedTheme = themeMode === 'system' ? systemTheme : themeMode;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    document.documentElement.style.colorScheme = resolvedTheme;

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', resolvedTheme === 'light' ? '#F2F4F8' : '#050507');
    }
  }, [resolvedTheme]);

  const setThemeMode = useCallback((nextMode) => {
    const valid =
      nextMode === 'light' || nextMode === 'dark' || nextMode === 'system'
        ? nextMode
        : 'dark';
    setThemeModeState(valid);
    try {
      localStorage.setItem(STORAGE_KEY_THEME_MODE, valid);
    } catch {}
  }, []);

  return {
    themeMode,
    resolvedTheme,
    setThemeMode,
    isLight: resolvedTheme === 'light',
  };
}
