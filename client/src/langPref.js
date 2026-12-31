import { api, getSession } from './api.js';
import { LOCALES, getLang, setLang } from './i18n/index.js';

// Choosing a language saves it with the account (when signed in) and in this browser, then reloads the page.
export async function chooseLang(l) {
  if (getSession()) await api('/me/lang', 'PUT', { lang: l }).catch(() => {});
  setLang(l);
}
// After sign-in: the language saved with the account wins.
export function applySavedLang(session) {
  if (session?.lang && LOCALES[session.lang] && session.lang !== getLang()) setLang(session.lang);
}
