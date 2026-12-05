export type LiquidThemeId =
  | 'obsidian-prism'
  | 'glacier-silk'
  | 'amber-velvet'
  | 'emerald-aurora';

export interface LiquidThemeMeta {
  id: LiquidThemeId;
  name: string;
  tagline: string;
  swatch: [string, string];
}

export const LIQUID_THEMES: LiquidThemeMeta[] = [
  {
    id: 'obsidian-prism',
    name: 'Obsidian Prism',
    tagline: 'Deep midnight crystal & electric cyan refraction',
    swatch: ['#38bdf8', '#818cf8'],
  },
  {
    id: 'glacier-silk',
    name: 'Glacier Silk',
    tagline: 'Cool sapphire mist & luminous frost highlight',
    swatch: ['#67e8f9', '#60a5fa'],
  },
  {
    id: 'amber-velvet',
    name: 'Sunset Velvet',
    tagline: 'Smoked bronze glass & warm champagne amber',
    swatch: ['#fbbf24', '#fb7185'],
  },
  {
    id: 'emerald-aurora',
    name: 'Emerald Aurora',
    tagline: 'Northern sanctuary jade & soft violet glow',
    swatch: ['#34d399', '#a78bfa'],
  },
];

const THEME_STORAGE_KEY = 'all_access_liquid_theme';

export function getSavedTheme(): LiquidThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (LIQUID_THEMES.some((t) => t.id === raw)) {
      return raw as LiquidThemeId;
    }
  } catch {
    // Ignore storage restriction
  }
  return 'obsidian-prism';
}

export function applyTheme(theme: LiquidThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
}

export function saveTheme(theme: LiquidThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage restriction
  }
  applyTheme(theme);
}
