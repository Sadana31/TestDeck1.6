import { useState } from 'react';
import Icon from './Icon.jsx';

// Reusable side menu. Two looks:
//   variant="app"   the dark main menu with the hamburger button inside it. It shrinks to a thin rail when collapsed.
//   variant="panel" a light panel with collapsible groups (used by Settings).
// sections: [{ title?: string, items: [{ id, label, href }] }]   current: id of the active item
export default function Sidebar({ variant = 'app', brand, sections, current, collapsed = false, onToggle, onNavigate, label, toggleLabel }) {
  return variant === 'panel'
    ? <PanelMenu sections={sections} current={current} label={label} />
    : <AppMenu brand={brand} sections={sections} current={current} collapsed={collapsed} onToggle={onToggle} onNavigate={onNavigate} label={label} toggleLabel={toggleLabel} />;
}

const Hamburger = ({ onClick, label, expanded }) => (
  <button type="button" onClick={onClick} aria-label={label} title={label} aria-expanded={expanded}
    className="grid h-9 w-9 shrink-0 place-items-center rounded-md transition-colors hover:bg-[var(--header-hover)]">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
  </button>
);

function AppMenu({ brand, sections, current, collapsed, onToggle, onNavigate, label, toggleLabel }) {
  return (
    <>
      {/* on phones the open menu floats over the page, so keep the space of the thin rail */}
      {!collapsed && <div className="w-14 shrink-0 md:hidden" />}
      <aside className={`flex shrink-0 flex-col transition-[width] duration-150 ${collapsed ? 'w-14' : 'fixed inset-y-0 left-0 z-30 w-56 shadow-xl md:sticky md:top-0 md:z-auto md:h-screen md:shadow-none'} ${collapsed ? 'sticky top-0 h-screen' : ''}`}
        style={{ background: 'var(--header-bg)', color: 'var(--header-fg)' }}>
        <div className={`flex items-center gap-2 py-3 ${collapsed ? 'justify-center px-0' : 'px-3'}`}>
          <Hamburger onClick={onToggle} label={toggleLabel} expanded={!collapsed} />
          {!collapsed && <span className="truncate text-lg font-bold tracking-tight">{brand}</span>}
        </div>
        <nav className={`flex flex-col gap-0.5 pt-2 ${collapsed ? 'items-center px-2' : 'px-3'}`} aria-label={label}>
          {sections.flatMap((s) => s.items).map((it) => (
            <a key={it.id} href={it.href} aria-current={current === it.id ? 'page' : undefined} onClick={onNavigate} title={collapsed ? it.label : undefined} aria-label={it.label}
              className={`flex items-center gap-3 rounded-md py-2 text-sm font-medium transition-colors hover:bg-[var(--header-hover)] ${collapsed ? 'justify-center px-2' : 'px-3'}`}
              style={current === it.id ? { background: 'var(--header-active)' } : undefined}>
              {it.icon && <Icon name={it.icon} size={17} />}{!collapsed && it.label}</a>
          ))}
        </nav>
      </aside>
    </>
  );
}

// Light panel with collapsible groups. Looks different from the main menu on purpose.
function PanelMenu({ sections, current, label }) {
  const [closed, setClosed] = useState(() => new Set());
  const flip = (k) => setClosed((c) => { const n = new Set(c); n.has(k) ? n.delete(k) : n.add(k); return n; });
  return (
    <nav aria-label={label} className="overflow-hidden rounded-xl border border-brand-200 bg-brand-50">
      {sections.map((s, i) => (
        <div key={s.title || i} className={i ? 'border-t border-brand-200' : ''}>
          {s.title && (
            <button type="button" onClick={() => flip(s.title)} aria-expanded={!closed.has(s.title)}
              className="flex w-full items-center justify-between bg-brand-100 px-4 py-2 text-left text-xs font-bold uppercase tracking-wider text-brand-700">
              {s.title}<span aria-hidden="true">{closed.has(s.title) ? '+' : '−'}</span>
            </button>
          )}
          {!closed.has(s.title) && (
            <div className="space-y-0.5 p-2">
              {s.items.map((it) => (
                <a key={it.id} href={it.href} aria-current={current === it.id ? 'page' : undefined}
                  className={`flex items-center gap-2.5 rounded-md border-l-[3px] px-3 py-1.5 text-sm transition-colors ${current === it.id ? 'border-brand-600 bg-white font-semibold text-brand-700 shadow-sm' : 'border-transparent text-slate-600 hover:bg-white/70'}`}>{it.icon && <Icon name={it.icon} size={16} />}{it.label}</a>
              ))}
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}
