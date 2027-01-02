import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { api, can, setSession } from './api.js';
import { ConfigContext } from './config.jsx';
import { t, getLang, LOCALES, LANG_NAMES } from './i18n/index.js';
import { applySavedLang, chooseLang } from './langPref.js';
import { ProjectGate, ProjectSwitch } from './components/ProjectGate.jsx';
import { StructureProvider } from './structure.jsx';
import { applyTheme, cacheTheme, useDark } from './theme.js';
import Sidebar from './components/Sidebar.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import Login from './pages/Login.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import DialogHost from './components/DialogHost.jsx';
import MyAppearance from './components/MyAppearance.jsx';

// Pages load on demand (lazy loading), so the first screen opens faster.
const TestCases = lazy(() => import('./pages/TestCases.jsx'));
const Suites = lazy(() => import('./pages/Suites.jsx'));
const Execution = lazy(() => import('./pages/Execution.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

const NAV_ICON = { 'test-cases': 'list', suites: 'suite', execution: 'play', dashboard: 'dashboard', settings: 'settings' };
const PAGES = ['test-cases', 'suites', 'execution', 'dashboard', 'settings'];

export default function App() {
  return <><Main /><DialogHost /></>;
}

function Main() {
  const [session, setSess] = useState(undefined); // undefined = still checking, null = logged out
  const [cfg, setCfg] = useState({ company_name: 'TestDeck', review: [], run: [], roles: [], theme: {} });
  const [error, setError] = useState('');
  const [hash, setHash] = useState(location.hash.slice(1));
  const [changingPw, setChangingPw] = useState(false);
  const [appearance, setAppearance] = useState(false);
  const [dark] = useDark();
  const [navOpen, setNavOpen] = useState(() => { try { const v = localStorage.getItem('testdeck.nav'); if (v) return v === '1'; } catch { /* ignore */ } return innerWidth >= 768; });
  const toggleNav = (v) => { setNavOpen(v); try { localStorage.setItem('testdeck.nav', v ? '1' : '0'); } catch { /* ignore */ } };

  const reloadConfig = useCallback(async () => setCfg(await api('/settings')), []);
  useEffect(() => { reloadConfig().catch(() => setError(t('app.unreachable'))); }, [reloadConfig]);
  useEffect(() => { document.documentElement.lang = getLang(); }, []);
  useEffect(() => { applyTheme({ ...cfg.theme, ...(session?.theme || {}) }, dark); }, [cfg.theme, session?.theme, dark]);
  useEffect(() => { if (cfg.review.length) cacheTheme(cfg.theme); }, [cfg.theme, cfg.review.length]);
  useEffect(() => {
    const onHash = () => setHash(location.hash.slice(1));
    const onLost = () => setSess(null);
    addEventListener('hashchange', onHash); addEventListener('td-logout', onLost);
    return () => { removeEventListener('hashchange', onHash); removeEventListener('td-logout', onLost); };
  }, []);
  // The cookie from an earlier visit may still be valid: ask the server who we are (also refreshes role permissions).
  useEffect(() => { api('/me').then((s) => { setSession(s); setSess(s); }).catch(() => setSess(null)); }, []);

  useEffect(() => { applySavedLang(session); }, [session]);
  // The browser tab names the page. (Hooks must stay above the early returns below.)
  useEffect(() => {
    const sec = hash.split('/')[0], pg = PAGES.includes(sec) ? sec : PAGES.includes(session?.landing) ? session.landing : 'test-cases';
    document.title = `${t(`nav.${pg}`)} · ${cfg.company_name}`;
  }, [hash, session, cfg.company_name]);
  const logout = async () => { await api('/logout', 'POST').catch(() => {}); setSession(null); setSess(null); setChangingPw(false); location.hash = ''; };

  if (error) return <p className="m-8 rounded bg-red-50 p-4 text-red-800">{error}</p>;
  if (session === undefined) return <p className="m-8 text-slate-500">{t('common.loading')}</p>;
  if (!session) return <ConfigContext.Provider value={cfg}><Login onLogin={setSess} /></ConfigContext.Provider>;
  if (session.must_change || changingPw)
    return <ConfigContext.Provider value={cfg}><ChangePassword session={session} forced={session.must_change} onDone={(s) => { setSess(s); setChangingPw(false); location.hash = '#' + s.landing; }}
      onLogout={session.must_change ? logout : undefined} onCancel={session.must_change ? undefined : () => setChangingPw(false)} /></ConfigContext.Provider>;

  const tabs = PAGES.filter((k) => k !== 'settings' || can('settings'));
  const section = hash.split('/')[0];
  // The landing page depends on the role; an explicit link such as #dashboard still wins.
  const page = tabs.includes(section) ? section : tabs.includes(session.landing) ? session.landing : 'test-cases';
  const Page = { 'test-cases': TestCases, suites: Suites, execution: Execution, dashboard: Dashboard }[page];
  return (
    <ConfigContext.Provider value={cfg}>
      <StructureProvider>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{t('app.skip')}</a>
        <div className="flex min-h-screen">
          <Sidebar brand={cfg.company_name} label="Main" toggleLabel={t('app.menu')} collapsed={!navOpen} onToggle={() => toggleNav(!navOpen)}
            current={page} onNavigate={() => innerWidth < 768 && setNavOpen(false)}
            sections={[{ items: tabs.map((k) => ({ id: k, icon: NAV_ICON[k], label: t(`nav.${k}`), href: '#' + k })) }]} />
          <div className="min-w-0 flex-1">
            <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-white px-4 py-2.5">
              <span className="mr-auto font-semibold">{t(`nav.${page}`)}</span>
              <ProjectSwitch />
              <ThemeToggle onPage />
              <UserMenu session={session} onPassword={() => setChangingPw(true)} onAppearance={() => setAppearance(true)} onLogout={logout} />
            </header>
            <main id="main" tabIndex={-1} className="mx-auto outline-none max-w-[96rem] p-4 sm:p-6">
              <Suspense fallback={<p className="text-slate-500">{t('common.loading')}</p>}>
                <ProjectGate onSettings={page === 'settings'}>
                  {page === 'settings' ? <Settings reloadConfig={reloadConfig} section={hash.split('/')[1] || 'general'} /> : <Page />}
                </ProjectGate>
              </Suspense>
            </main>
          </div>
          {navOpen && <button className="fixed inset-0 z-20 bg-black/40 md:hidden" aria-label={t('common.close')} onClick={() => setNavOpen(false)} />}
        </div>
        {appearance && <MyAppearance session={session} onClose={() => setAppearance(false)} onSaved={setSess} />}
      </StructureProvider>
    </ConfigContext.Provider>
  );
}

// Name and role with a small menu: change password, sign out.
function UserMenu({ session, onPassword, onAppearance, onLogout }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    addEventListener('mousedown', away);
    return () => removeEventListener('mousedown', away);
  }, []);
  const item = 'block w-full px-3 py-2 text-left text-sm hover:bg-slate-100';
  return (
    <div className="relative" ref={box}>
      <button className="flex items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-slate-100" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="leading-tight"><span className="block font-medium">{session.display_name || session.userid}</span><span className="block text-[11px] text-slate-500">{session.role_label}</span></span>
        <span className="text-xs text-slate-400" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 z-30 mt-1 w-52 overflow-hidden !p-0">
          <button role="menuitem" className={item} onClick={() => { setOpen(false); onAppearance(); }}>{t('my.title')}</button>
          <label className="block px-3 py-2 text-sm"><span className="mb-1 block text-xs text-slate-500">{t('lang.title')}</span>
            <select className="input" value={getLang()} onChange={(e) => chooseLang(e.target.value)}>
              {Object.keys(LOCALES).map((k) => <option key={k} value={k}>{LANG_NAMES[k]}</option>)}</select></label>
          {session.auth_type === 'local' && <button role="menuitem" className={item} onClick={() => { setOpen(false); onPassword(); }}>{t('app.changePassword')}</button>}
          <button role="menuitem" className={item} onClick={onLogout}>{t('app.logout')}</button>
        </div>)}
    </div>
  );
}