export const STORAGE_KEY_APP_ICON = 'octav_app_icon';

/**
 * Octav App Icon Catalog (PWA + Capacitor Android <activity-alias> ready)
 * Note: `androidAliasName` aligns 1:1 with future AndroidManifest activity-alias entries
 * when wrapping with Capacitor (@capacitor/app-icon / native alias bridge).
 */
export const APP_ICON_VARIANTS = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    subtitle: 'Signature emerald',
    iconPath: '/icons/octav-obsidian.svg',
    androidAliasName: '.MainActivityObsidian',
    bgColor: '#050507',
    markColor: '#1ED760',
    secondaryColor: '#1ED760',
    ringColor: 'rgba(255,255,255,0.16)',
  },
  {
    id: 'light',
    name: 'Light Minimal',
    subtitle: 'Frosted daylight',
    iconPath: '/icons/octav-light.svg',
    androidAliasName: '.MainActivityLight',
    bgColor: '#F4F6FA',
    markColor: '#111827',
    secondaryColor: '#10B954',
    ringColor: 'rgba(15,20,30,0.14)',
  },
  {
    id: 'emerald',
    name: 'Emerald',
    subtitle: 'Vivid studio',
    iconPath: '/icons/octav-emerald.svg',
    androidAliasName: '.MainActivityEmerald',
    bgColor: '#1ED760',
    markColor: '#050706',
    secondaryColor: '#050706',
    ringColor: 'rgba(255,255,255,0.45)',
  },
  {
    id: 'mono',
    name: 'Monochrome',
    subtitle: 'Architectural slate',
    iconPath: '/icons/octav-mono.svg',
    androidAliasName: '.MainActivityMono',
    bgColor: '#14151B',
    markColor: '#F8FAFC',
    secondaryColor: '#CBD5E1',
    ringColor: 'rgba(255,255,255,0.22)',
  },
];

let activeManifestBlobUrl = null;

export function getAppIconVariant(id) {
  return APP_ICON_VARIANTS.find((v) => v.id === id) || APP_ICON_VARIANTS[0];
}

export function getStoredAppIcon() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_APP_ICON);
    return getAppIconVariant(saved).id;
  } catch {
    return 'obsidian';
  }
}

function applyNativeAppIcon(variant) {
  if (typeof window === 'undefined' || !variant?.androidAliasName) return;
  try {
    const cap = window.Capacitor;
    const isNative = typeof cap?.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
    const setIcon = cap?.Plugins?.OctavIcon?.setIcon;
    if (isNative && typeof setIcon === 'function') {
      Promise.resolve(setIcon({ alias: variant.androidAliasName })).catch(() => {});
    }
  } catch {}
}

export function setStoredAppIcon(id) {
  const variant = getAppIconVariant(id);
  try {
    localStorage.setItem(STORAGE_KEY_APP_ICON, variant.id);
  } catch {}
  applyAppIconToDocument(variant.id);
  applyNativeAppIcon(variant);
  return variant;
}

export function applyAppIconToDocument(id) {
  const variant = getAppIconVariant(id);
  if (typeof document === 'undefined') return variant;

  const absoluteIconUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${variant.iconPath}`
      : variant.iconPath;

  const iconLink = document.querySelector('link[rel="icon"]');
  if (iconLink) {
    iconLink.setAttribute('type', 'image/svg+xml');
    iconLink.setAttribute('href', variant.iconPath);
  }

  const appleLink = document.querySelector('link[rel="apple-touch-icon"]');
  if (appleLink) {
    appleLink.setAttribute('href', variant.iconPath);
  }

  // Dynamically update PWA web manifest so install prompts follow the active icon variant
  const manifestLink = document.querySelector('link[rel="manifest"]');
  if (manifestLink && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const manifestPayload = {
        short_name: 'Octav',
        name: 'Octav Music',
        icons: [
          {
            src: absoluteIconUrl,
            type: 'image/svg+xml',
            sizes: '512x512',
            purpose: 'any maskable',
          },
        ],
        start_url: `${origin}/`,
        background_color: variant.bgColor,
        theme_color: variant.bgColor,
        display: 'standalone',
        orientation: 'portrait',
      };
      const blob = new Blob([JSON.stringify(manifestPayload)], { type: 'application/manifest+json' });
      const nextBlobUrl = URL.createObjectURL(blob);
      if (activeManifestBlobUrl) {
        try {
          URL.revokeObjectURL(activeManifestBlobUrl);
        } catch {}
      }
      activeManifestBlobUrl = nextBlobUrl;
      manifestLink.setAttribute('href', nextBlobUrl);
    } catch {}
  }

  return variant;
}
