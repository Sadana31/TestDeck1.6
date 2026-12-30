// Labels live in ./en.js. To add a language: copy en.js to e.g. fr.js, translate the values,
// then register it below. Placeholders like {n} stay as they are. Missing keys fall back to English.
import en from './en.js';

import fr from './fr.js'; import de from './de.js'; import es from './es.js'; import hi from './hi.js';
import pt from './pt.js'; import it from './it.js'; import ja from './ja.js'; import zh from './zh.js';

// Other languages only hold the most visible labels; everything else falls back to English.
export const LOCALES = { en, fr, de, es, hi, pt, it, ja, zh };
export const LANG_NAMES = { en: 'English', fr: 'Français', de: 'Deutsch', es: 'Español', hi: 'हिन्दी', pt: 'Português', it: 'Italiano', ja: '日本語', zh: '中文 (简体)' };
const KEY = 'testdeck.lang';
let lang = 'en';
try { const s = localStorage.getItem(KEY); if (LOCALES[s]) lang = s; } catch { /* storage blocked */ }

export const getLang = () => lang;
export const setLang = (l) => { try { localStorage.setItem(KEY, l); } catch { /* ignore */ } location.reload(); };

export function t(key, vars) {
  let s = LOCALES[lang][key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
// Status names come from the database; a label "status.<name>" translates them, otherwise the name is shown.
export const tStatus = (name) => LOCALES[lang][`status.${name}`] ?? en[`status.${name}`] ?? name;
