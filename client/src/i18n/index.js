// Labels live in ./en.js. To add a language: copy en.js to e.g. fr.js, translate the values,
// then register it below. Placeholders like {n} stay as they are. Missing keys fall back to English.
import en from './en.js';

export const LOCALES = { en };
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
