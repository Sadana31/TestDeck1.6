import { t } from '../i18n/index.js';
import Icon from './Icon.jsx';
import ThemeToggle from './ThemeToggle.jsx';

// Split screen used by the login and change-password pages: brand panel on the left, form on the right.
export default function AuthShell({ company, title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col" style={{ background: 'linear-gradient(145deg, var(--login-from), var(--login-to))' }}>
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-[28rem] w-[28rem] rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute bottom-24 right-16 h-24 w-24 rounded-3xl bg-white/10 rotate-12" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25"><Icon name="logo" size={24} /></span>
          <span className="text-xl font-semibold tracking-tight">{company}</span>
        </div>
        <div className="relative my-auto max-w-md">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">{t('login.heroTitle')}</h2>
          <p className="mt-4 text-lg text-white/80">{t('login.heroText')}</p>
          <ul className="mt-8 space-y-3 text-white/90">
            {['login.point1', 'login.point2', 'login.point3'].map((k) => (
              <li key={k} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/20"><Icon name="check" size={14} /></span>{t(k)}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/60">{t('login.footer', { company })}</p>
      </aside>
      <main className="relative flex items-center justify-center px-6 py-12">
        <ThemeToggle onPage className="absolute right-5 top-5" />
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white"><Icon name="logo" size={22} /></span>
            <span className="text-lg font-semibold">{company}</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-7 mt-1.5 text-slate-500">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
