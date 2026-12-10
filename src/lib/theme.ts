import type { AccentColor } from '../types/workspace';

export interface AccentPalette {
  id: AccentColor;
  label: string;
  primary: string;
  primaryHover: string;
  softLight: string;
  softDark: string;
  textLight: string;
  textDark: string;
  ring: string;
  swatch: string;
}

export const ACCENT_PALETTES: Record<AccentColor, AccentPalette> = {
  indigo: {
    id: 'indigo',
    label: 'Indigo',
    primary: '#4f46e5',
    primaryHover: '#4338ca',
    softLight: '#eef2ff',
    softDark: 'rgba(99, 102, 241, 0.16)',
    textLight: '#4338ca',
    textDark: '#a5b4fc',
    ring: 'rgba(99, 102, 241, 0.35)',
    swatch: '#4f46e5',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    primary: '#059669',
    primaryHover: '#047857',
    softLight: '#ecfdf5',
    softDark: 'rgba(16, 185, 129, 0.16)',
    textLight: '#047857',
    textDark: '#6ee7b7',
    ring: 'rgba(16, 185, 129, 0.35)',
    swatch: '#10b981',
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    primary: '#e11d48',
    primaryHover: '#be123c',
    softLight: '#fff1f2',
    softDark: 'rgba(244, 63, 94, 0.16)',
    textLight: '#be123c',
    textDark: '#fda4af',
    ring: 'rgba(244, 63, 94, 0.35)',
    swatch: '#f43f5e',
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    primary: '#d97706',
    primaryHover: '#b45309',
    softLight: '#fffbeb',
    softDark: 'rgba(245, 158, 11, 0.16)',
    textLight: '#b45309',
    textDark: '#fcd34d',
    ring: 'rgba(245, 158, 11, 0.35)',
    swatch: '#f59e0b',
  },
  cyan: {
    id: 'cyan',
    label: 'Cyan',
    primary: '#0891b2',
    primaryHover: '#0e7490',
    softLight: '#ecfeff',
    softDark: 'rgba(6, 182, 212, 0.16)',
    textLight: '#0e7490',
    textDark: '#67e8f9',
    ring: 'rgba(6, 182, 212, 0.35)',
    swatch: '#06b6d4',
  },
  violet: {
    id: 'violet',
    label: 'Violet',
    primary: '#7c3aed',
    primaryHover: '#6d28d9',
    softLight: '#f5f3ff',
    softDark: 'rgba(139, 92, 246, 0.16)',
    textLight: '#6d28d9',
    textDark: '#c4b5fd',
    ring: 'rgba(139, 92, 246, 0.35)',
    swatch: '#8b5cf6',
  },
};

export function applyThemeAndAccent(theme: 'light' | 'dark', accent: AccentColor): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const palette = ACCENT_PALETTES[accent] ?? ACCENT_PALETTES.indigo;
  root.style.setProperty('--accent-primary', palette.primary);
  root.style.setProperty('--accent-hover', palette.primaryHover);
  root.style.setProperty('--accent-soft', theme === 'dark' ? palette.softDark : palette.softLight);
  root.style.setProperty('--accent-text', theme === 'dark' ? palette.textDark : palette.textLight);
  root.style.setProperty('--accent-ring', palette.ring);
}
