// Theme engine. Colours, fonts and shapes are CSS variables that are changed at run time, so no rebuild is needed.
// Admin chooses the organisation theme (Settings > Customize); every person can switch dark mode for themselves.
import { useSyncExternalStore } from 'react';

// dark = the dark-mode page and card colours; pop = the two lively accent colours used for highlights.
export const PRESETS = {
  ocean:    { label: 'Ocean',    primary: '#4a6783', header: '#243447', page: '#f3f6f9', dark: ['#12171e', '#1a222c'], pop: ['#38bdf8', '#818cf8'] },
  forest:   { label: 'Forest',   primary: '#3d6b54', header: '#22372d', page: '#f3f7f4', dark: ['#111816', '#18221e'], pop: ['#34d399', '#a3e635'] },
  sunset:   { label: 'Sunset',   primary: '#a9593a', header: '#3a2a24', page: '#faf6f3', dark: ['#181413', '#231c1a'], pop: ['#fb923c', '#f472b6'] },
  plum:     { label: 'Plum',     primary: '#6a5d86', header: '#2d2640', page: '#f6f4f9', dark: ['#16131c', '#1f1b29'], pop: ['#c084fc', '#f472b6'] },
  graphite: { label: 'Graphite', primary: '#4b5563', header: '#1f2937', page: '#f4f5f6', dark: ['#12151a', '#1b2027'], pop: ['#38bdf8', '#a78bfa'] },
  midnight: { label: 'Midnight', primary: '#4f6fa8', header: '#141c2b', page: '#f2f5fa', dark: ['#12151d', '#1a1f2b'], pop: ['#818cf8', '#22d3ee'] },
};
export const FONTS = {
  system:   { label: 'System default', css: 'ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  humanist: { label: 'Friendly', css: 'Candara, Calibri, "Segoe UI", "Trebuchet MS", sans-serif' },
  classic:  { label: 'Classic serif', css: 'Georgia, Cambria, "Times New Roman", serif' },
  compact:  { label: 'Compact', css: 'Tahoma, "Segoe UI", Geneva, Arial, sans-serif' },
};
export const DEFAULTS = { preset: 'ocean', header: 'dark', font: 'system', size: '16', density: 'comfortable', radius: 'soft', button_shape: 'match', button_style: 'solid' };
const RADIUS = { sharp: ['2px', '3px', '4px', '6px'], soft: ['4px', '6px', '8px', '12px'], round: ['8px', '12px', '16px', '22px'] };

// ---- colour helpers
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v * (1 - t) + y[i] * t)); }; // t=0 -> a, t=1 -> b
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const onColor = (bg) => (lum(bg) > 0.38 ? '#1f2933' : '#ffffff');

export function themeVars(theme = {}, dark = false) {
  const th = { ...DEFAULTS, ...theme };
  const p = PRESETS[th.preset] || PRESETS.ocean;
  const primary = th.primary || p.primary;
  const pop = dark ? p.pop.map((c) => mix(c, '#8a9099', 0.5)) : p.pop.map((c) => mix(c, '#000000', 0.12));
  const v = { '--pop-a': pop[0], '--pop-b': pop[1] };
  let surface, headerBg, headerEnd, brand;
  if (!dark) {
    surface = '#ffffff'; brand = primary;
    Object.assign(v, {
      '--color-brand-50': mix(primary, '#ffffff', 0.92), '--color-brand-100': mix(primary, '#ffffff', 0.84), '--color-brand-200': mix(primary, '#ffffff', 0.68),
      '--color-brand-600': primary, '--color-brand-700': mix(primary, '#000000', 0.18),
      '--color-slate-50': p.page, '--color-white': '#ffffff',
    });
    headerBg = th.header === 'brand' ? primary : th.header === 'light' ? '#ffffff' : p.header;
    headerEnd = th.header === 'light' ? '#ffffff' : mix(headerBg, primary, 0.4);
  } else {
    surface = p.dark[1]; brand = mix(primary, '#ffffff', 0.38); // soft, not neon
    Object.assign(v, {
      '--color-white': surface, '--color-slate-50': p.dark[0],
      '--color-brand-50': mix(brand, surface, 0.86), '--color-brand-100': mix(brand, surface, 0.76), '--color-brand-200': mix(brand, surface, 0.6),
      '--color-brand-600': brand, '--color-brand-700': mix(brand, '#ffffff', 0.25),
    });
    [['100', 0.06], ['200', 0.13], ['300', 0.22], ['400', 0.45], ['500', 0.64], ['600', 0.77], ['700', 0.87], ['800', 0.93], ['900', 0.98]]
      .forEach(([k, t]) => { v[`--color-slate-${k}`] = mix(surface, '#ffffff', t); });
    headerBg = th.header === 'light' ? surface : mix(p.dark[1], '#000000', 0.25);
    headerEnd = th.header === 'light' ? surface : mix(p.dark[1], primary, 0.25);
  }
  const fg = onColor(headerBg);
  Object.assign(v, {
    '--header-bg': headerBg, '--header-fg': fg, '--header-image': `linear-gradient(90deg, ${headerBg}, ${headerEnd})`,
    '--header-hover': fg === '#ffffff' ? 'rgb(255 255 255 / .12)' : 'rgb(0 0 0 / .06)',
    '--header-active': fg === '#ffffff' ? 'rgb(255 255 255 / .20)' : mix(primary, '#ffffff', 0.85),
    '--login-from': dark ? mix(p.dark[0], '#000000', 0.2) : p.header, '--login-to': dark ? mix(primary, p.dark[0], 0.45) : primary,
  });
  // buttons
  const base = th.button_color || (dark ? mix(primary, '#ffffff', 0.12) : primary);
  if (th.button_style === 'soft') {
    v['--btn-bg'] = mix(base, dark ? surface : '#ffffff', dark ? 0.7 : 0.86);
    v['--btn-bg-hover'] = mix(base, dark ? surface : '#ffffff', dark ? 0.55 : 0.74);
    v['--btn-fg'] = dark ? mix(base, '#ffffff', 0.55) : mix(base, '#000000', 0.2);
    v['--btn-border'] = mix(base, dark ? surface : '#ffffff', 0.5);
    v['--btn-image'] = 'none';
  } else {
    v['--btn-bg'] = base; v['--btn-bg-hover'] = dark ? mix(base, '#ffffff', 0.14) : mix(base, '#000000', 0.15);
    v['--btn-fg'] = onColor(base); v['--btn-border'] = dark ? mix(base, '#ffffff', 0.15) : base;
    v['--btn-image'] = 'none';
  }
  v['--btn-glow'] = 'none';
  const r = RADIUS[th.radius] || RADIUS.soft;
  Object.assign(v, { '--radius-sm': r[0], '--radius-md': r[1], '--radius-lg': r[2], '--radius-xl': r[3],
    '--btn-radius': th.button_shape === 'pill' ? '9999px' : th.button_shape === 'square' ? '0px' : r[1],
    '--pad-y': th.density === 'compact' ? '0.3rem' : '0.65rem', '--btn-pad-y': th.density === 'compact' ? '0.2rem' : '0.42rem' });
  return { vars: v, font: (FONTS[th.font] || FONTS.system).css, size: Number(th.size) || 16 };
}

export function applyTheme(theme, dark) {
  const { vars, font, size } = themeVars(theme, dark);
  let el = document.getElementById('td-theme');
  if (!el) { el = document.createElement('style'); el.id = 'td-theme'; document.head.appendChild(el); }
  el.textContent = `:root{${Object.entries(vars).map(([k, x]) => `${k}:${x}`).join(';')}}html{font-size:${size}px}body{font-family:${font}}`;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

// ---- dark mode (kept per browser, so each person chooses for themselves)
const KEY = 'testdeck.dark', THEME_KEY = 'testdeck.theme';
const listeners = new Set();
const readDark = () => {
  try { const s = localStorage.getItem(KEY); if (s === '1') return true; if (s === '0') return false; } catch { /* storage blocked */ }
  return !!globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches;
};
let dark = readDark();
export const setDark = (value) => { dark = value; try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* ignore */ } listeners.forEach((f) => f()); };
export const useDark = () => [useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => dark), setDark];

// The last theme is remembered so the screen does not flash the default colours while the settings load.
export const cachedTheme = () => { try { return JSON.parse(localStorage.getItem(THEME_KEY)) || {}; } catch { return {}; } };
export const cacheTheme = (theme) => { try { localStorage.setItem(THEME_KEY, JSON.stringify(theme || {})); } catch { /* ignore */ } };
export const startTheme = () => applyTheme(cachedTheme(), dark);
