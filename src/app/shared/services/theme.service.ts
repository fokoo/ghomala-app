import { Injectable, signal } from '@angular/core';

export interface Theme {
  key: string;
  label: string;
  vars: Record<string, string>;
}

export const THEMES: Theme[] = [
  {
    key: 'dark-amber',
    label: 'Dark Amber',
    vars: {
      '--bg-deep':    '#0d0c0b',
      '--bg-surface': '#161512',
      '--bg-elevated':'#1e1c19',
      '--bg-card':    '#242220',
      '--border':     '#2e2b27',
      '--border-light':'#3a3632',
      '--amber':      '#d4843a',
      '--amber-light':'#e8a056',
      '--text-primary':'#f0ebe3',
      '--text-secondary':'#9e9589',
      '--text-muted': '#5e5a55',
    },
  },
  {
    key: 'dark-blue',
    label: 'Dark Blue',
    vars: {
      '--bg-deep':    '#070c14',
      '--bg-surface': '#0d1520',
      '--bg-elevated':'#121e2d',
      '--bg-card':    '#162436',
      '--border':     '#1e3048',
      '--border-light':'#26415f',
      '--amber':      '#4a9aba',
      '--amber-light':'#6ab8d8',
      '--text-primary':'#e8f0f8',
      '--text-secondary':'#8aaccb',
      '--text-muted': '#4a6480',
    },
  },
  {
    key: 'dark-green',
    label: 'Dark Green',
    vars: {
      '--bg-deep':    '#080d09',
      '--bg-surface': '#0f1a10',
      '--bg-elevated':'#162218',
      '--bg-card':    '#1c2b1e',
      '--border':     '#253628',
      '--border-light':'#2f4534',
      '--amber':      '#5cb85c',
      '--amber-light':'#7dd67d',
      '--text-primary':'#e8f5ea',
      '--text-secondary':'#89b88d',
      '--text-muted': '#4a6b4e',
    },
  },
  {
    key: 'light',
    label: 'Light',
    vars: {
      '--bg-deep':    '#f5f3ef',
      '--bg-surface': '#ffffff',
      '--bg-elevated':'#f0ede8',
      '--bg-card':    '#ffffff',
      '--border':     '#e0dbd2',
      '--border-light':'#ccc6bb',
      '--amber':      '#b5621a',
      '--amber-light':'#d4783a',
      '--text-primary':'#1a1714',
      '--text-secondary':'#5a5248',
      '--text-muted': '#9e9589',
    },
  },
  {
    key: 'dark-purple',
    label: 'Dark Purple',
    vars: {
      '--bg-deep':    '#0c0a14',
      '--bg-surface': '#13101e',
      '--bg-elevated':'#1a1628',
      '--bg-card':    '#201c30',
      '--border':     '#2c2840',
      '--border-light':'#3a3555',
      '--amber':      '#9b72cf',
      '--amber-light':'#b896e8',
      '--text-primary':'#ede8f8',
      '--text-secondary':'#9e8ec0',
      '--text-muted': '#5e5480',
    },
  },
];

const STORAGE_KEY = 'ghomala-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  currentTheme = signal<string>('dark-amber');

  constructor() {
    const saved = localStorage.getItem(STORAGE_KEY) ?? 'dark-amber';
    this.applyTheme(saved);
  }

  applyTheme(key: string): void {
    const theme = THEMES.find(t => t.key === key) ?? THEMES[0];
    const root = document.documentElement;
    for (const [prop, val] of Object.entries(theme.vars)) {
      root.style.setProperty(prop, val);
    }
    // amber-dim and amber-glow are derived from --amber
    root.style.setProperty('--amber-dim',  this.hexToRgba(theme.vars['--amber'], 0.15));
    root.style.setProperty('--amber-glow', this.hexToRgba(theme.vars['--amber'], 0.08));
    // text-inverse = the colour used on top of the amber (accent) background.
    // For dark themes this is the dark bg colour; for light theme it's white.
    const isLight = theme.key === 'light';
    root.style.setProperty('--text-inverse', isLight ? '#ffffff' : theme.vars['--bg-deep']);

    this.currentTheme.set(key);
    localStorage.setItem(STORAGE_KEY, key);
  }

  private hexToRgba(hex: string, alpha: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
}
