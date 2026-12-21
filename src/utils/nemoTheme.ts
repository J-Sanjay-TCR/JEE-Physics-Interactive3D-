export type NemoThemeId = 'ocean' | 'aurora' | 'nebula' | 'solar' | 'graphite';

export type NemoFontSize = 'normal' | 'large';

export interface NemoThemePreset {
  id: NemoThemeId;
  label: string;
  description: string;
  c1: string;
  c2: string;
  c3: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  borderStrong: string;
  userBg: string;
  glowRgba: string;
  swatchGradient: string;
  ambient: string;
  surface: string;
  surfaceHeader: string;
  surfaceComposer: string;
  surfaceInput: string;
}

export const NEMO_THEME_STORAGE_KEY = 'nemo_tutor_theme_v1';
export const NEMO_FONT_STORAGE_KEY = 'nemo_tutor_font_v1';
export const NEMO_THEME_EVENT = 'nemo-theme-change';

export const NEMO_THEMES: Record<NemoThemeId, NemoThemePreset> = {
  ocean: {
    id: 'ocean',
    label: 'Ocean',
    description: 'Calm cyan & cobalt',
    c1: '#22d3ee',
    c2: '#38bdf8',
    c3: '#6366f1',
    accent: '#38bdf8',
    accentHover: '#7dd3fc',
    accentSoft: 'rgba(56, 189, 248, 0.14)',
    borderStrong: 'rgba(56, 189, 248, 0.48)',
    userBg: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
    glowRgba: 'rgba(34, 211, 238, 0.46)',
    swatchGradient: 'linear-gradient(135deg, #22d3ee 0%, #3b82f6 55%, #6366f1 100%)',
    ambient:
      'radial-gradient(ellipse 80% 44% at 50% 0%, rgba(56, 189, 248, 0.11) 0%, transparent 72%), radial-gradient(ellipse 65% 38% at 96% 100%, rgba(99, 102, 241, 0.09) 0%, transparent 70%)',
    surface: '#0b1220',
    surfaceHeader: 'rgba(13, 21, 38, 0.94)',
    surfaceComposer: 'rgba(11, 18, 32, 0.96)',
    surfaceInput: 'rgba(18, 28, 48, 0.92)',
  },
  aurora: {
    id: 'aurora',
    label: 'Aurora',
    description: 'Fresh emerald & teal',
    c1: '#34d399',
    c2: '#2dd4bf',
    c3: '#38bdf8',
    accent: '#2dd4bf',
    accentHover: '#5eead4',
    accentSoft: 'rgba(45, 212, 191, 0.14)',
    borderStrong: 'rgba(45, 212, 191, 0.48)',
    userBg: 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
    glowRgba: 'rgba(45, 212, 191, 0.46)',
    swatchGradient: 'linear-gradient(135deg, #34d399 0%, #2dd4bf 55%, #0ea5e9 100%)',
    ambient:
      'radial-gradient(ellipse 80% 44% at 50% 0%, rgba(45, 212, 191, 0.11) 0%, transparent 72%), radial-gradient(ellipse 65% 38% at 96% 100%, rgba(56, 189, 248, 0.08) 0%, transparent 70%)',
    surface: '#0a1417',
    surfaceHeader: 'rgba(12, 25, 29, 0.94)',
    surfaceComposer: 'rgba(10, 20, 23, 0.96)',
    surfaceInput: 'rgba(16, 33, 37, 0.92)',
  },
  nebula: {
    id: 'nebula',
    label: 'Nebula',
    description: 'Cosmic violet & plum',
    c1: '#a78bfa',
    c2: '#e879f9',
    c3: '#818cf8',
    accent: '#c084fc',
    accentHover: '#d8b4fe',
    accentSoft: 'rgba(192, 132, 252, 0.15)',
    borderStrong: 'rgba(192, 132, 252, 0.48)',
    userBg: 'linear-gradient(135deg, #7c3aed 0%, #a21caf 100%)',
    glowRgba: 'rgba(167, 139, 250, 0.48)',
    swatchGradient: 'linear-gradient(135deg, #818cf8 0%, #a78bfa 50%, #e879f9 100%)',
    ambient:
      'radial-gradient(ellipse 80% 44% at 50% 0%, rgba(167, 139, 250, 0.12) 0%, transparent 72%), radial-gradient(ellipse 65% 38% at 96% 100%, rgba(232, 121, 249, 0.08) 0%, transparent 70%)',
    surface: '#110d1f',
    surfaceHeader: 'rgba(21, 16, 38, 0.94)',
    surfaceComposer: 'rgba(17, 13, 31, 0.96)',
    surfaceInput: 'rgba(28, 22, 48, 0.92)',
  },
  solar: {
    id: 'solar',
    label: 'Solar',
    description: 'Warm amber & coral',
    c1: '#fbbf24',
    c2: '#fb923c',
    c3: '#f472b6',
    accent: '#fbbf24',
    accentHover: '#fcd34d',
    accentSoft: 'rgba(251, 191, 36, 0.14)',
    borderStrong: 'rgba(251, 146, 60, 0.48)',
    userBg: 'linear-gradient(135deg, #d97706 0%, #ea580c 100%)',
    glowRgba: 'rgba(251, 146, 60, 0.44)',
    swatchGradient: 'linear-gradient(135deg, #fbbf24 0%, #fb923c 55%, #f472b6 100%)',
    ambient:
      'radial-gradient(ellipse 80% 44% at 50% 0%, rgba(251, 146, 60, 0.11) 0%, transparent 72%), radial-gradient(ellipse 65% 38% at 96% 100%, rgba(244, 114, 182, 0.08) 0%, transparent 70%)',
    surface: '#15100c',
    surfaceHeader: 'rgba(28, 20, 14, 0.94)',
    surfaceComposer: 'rgba(21, 16, 12, 0.96)',
    surfaceInput: 'rgba(36, 26, 19, 0.92)',
  },
  graphite: {
    id: 'graphite',
    label: 'Graphite',
    description: 'Minimal calm slate',
    c1: '#cbd5e1',
    c2: '#7dd3fc',
    c3: '#94a3b8',
    accent: '#93c5fd',
    accentHover: '#bfdbfe',
    accentSoft: 'rgba(147, 197, 253, 0.12)',
    borderStrong: 'rgba(148, 163, 184, 0.46)',
    userBg: 'linear-gradient(135deg, #334155 0%, #475569 100%)',
    glowRgba: 'rgba(148, 163, 184, 0.36)',
    swatchGradient: 'linear-gradient(135deg, #e2e8f0 0%, #7dd3fc 55%, #64748b 100%)',
    ambient:
      'radial-gradient(ellipse 80% 44% at 50% 0%, rgba(148, 163, 184, 0.08) 0%, transparent 72%), radial-gradient(ellipse 65% 38% at 96% 100%, rgba(125, 211, 252, 0.06) 0%, transparent 70%)',
    surface: '#0f1115',
    surfaceHeader: 'rgba(20, 23, 29, 0.95)',
    surfaceComposer: 'rgba(15, 17, 21, 0.96)',
    surfaceInput: 'rgba(25, 29, 36, 0.94)',
  },
};

export const NEMO_THEME_LIST: NemoThemePreset[] = [
  NEMO_THEMES.ocean,
  NEMO_THEMES.aurora,
  NEMO_THEMES.nebula,
  NEMO_THEMES.solar,
  NEMO_THEMES.graphite,
];

export function isValidNemoTheme(value: unknown): value is NemoThemeId {
  return typeof value === 'string' && value in NEMO_THEMES;
}

export function loadNemoTheme(): NemoThemeId {
  if (typeof window === 'undefined') return 'ocean';
  try {
    const saved = window.localStorage.getItem(NEMO_THEME_STORAGE_KEY);
    if (isValidNemoTheme(saved)) return saved;
  } catch {}
  return 'ocean';
}

export function saveNemoTheme(themeId: NemoThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NEMO_THEME_STORAGE_KEY, themeId);
    window.dispatchEvent(new CustomEvent(NEMO_THEME_EVENT, { detail: themeId }));
  } catch {}
}

export function loadNemoFontSize(): NemoFontSize {
  if (typeof window === 'undefined') return 'normal';
  try {
    const saved = window.localStorage.getItem(NEMO_FONT_STORAGE_KEY);
    return saved === 'large' ? 'large' : 'normal';
  } catch {}
  return 'normal';
}

export function saveNemoFontSize(size: NemoFontSize): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NEMO_FONT_STORAGE_KEY, size);
  } catch {}
}
