import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useConfig } from '../config.jsx';
import { t, tStatus } from '../i18n/index.js';
import { mix, useDark } from '../theme.js';
import Icon from './Icon.jsx';

// Cycle statuses borrow the colours of the matching result statuses.
const CYCLE = { 'Not Started': 'Not Run', 'In Progress': 'Running', Completed: 'Pass' };

export const Badge = ({ value }) => {
  const { review, run } = useConfig();
  const [dark] = useDark();
  const raw = [...review, ...run].find((s) => s.name === (CYCLE[value] || value))?.color || '#6b7785';
  const color = dark ? mix(raw, '#ffffff', 0.35) : raw; // brighter on dark backgrounds
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ backgroundColor: color + (dark ? '30' : '24'), color, }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />{tStatus(value)}
    </span>
  );
};

// Modal dialog: rendered at the end of the page (so it is never inside another form), takes the focus when it opens,
// keeps Tab inside, closes with Escape and gives the focus back afterwards.
export function Modal({ title, onClose, children, size = 'max-w-2xl', tall = false, footerClose = false }) {
  const box = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    const first = box.current?.querySelector('[autofocus],input:not([type=hidden]),textarea,select') || box.current;
    first?.focus();
    return () => { try { before?.focus?.(); } catch { /* gone */ } };
  }, []);
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab') return;
    // Every control that Tab can reach (file pickers included), visible and enabled, in page order.
    const items = [...box.current.querySelectorAll('a[href],button,input,textarea,select,[tabindex]')]
      .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.type !== 'hidden' && el.getClientRects().length > 0);
    if (!items.length) return;
    const [f, l] = [items[0], items[items.length - 1]];
    if (e.shiftKey && (document.activeElement === f || document.activeElement === box.current)) { e.preventDefault(); l.focus(); }
    else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); f.focus(); }
  };
  return createPortal(
    <div className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]" onKeyDown={key}>
      <div ref={box} tabIndex={-1} className={`card my-4 w-full ${size} !p-0 shadow-2xl outline-none`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between rounded-t-[inherit] border-b bg-slate-50 px-5 py-3.5">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="rounded-md px-2.5 py-1 text-lg leading-none text-slate-600 hover:bg-slate-200" aria-label={t('common.close')} title={t('common.close')} onClick={onClose}>✕</button>
        </div>
        <div className={`p-5 ${tall ? 'min-h-[75vh]' : ''}`}>{children}</div>
        {footerClose && <div className="flex justify-end border-t px-5 py-3"><button type="button" className="btn" onClick={onClose}>{t('common.close')}</button></div>}
      </div>
    </div>, document.body);
}

export const PageTitle = ({ title, subtitle, children }) => (
  <div className="mb-4 flex flex-wrap items-end gap-3">
    <div className="mr-auto"><h1 className="text-xl font-semibold leading-tight">{title}</h1>{subtitle && <p className="hint mt-0.5">{subtitle}</p>}</div>
    {children}
  </div>
);

export const Field = ({ label, hint, children, className = '' }) => (
  <label className={`block ${className}`}>
    <span className="label-text">{label}</span>
    <span className="mt-1 block">{children}</span>
    {hint && <span className="hint mt-1 block">{hint}</span>}
  </label>
);

export const Switch = ({ checked, onChange, label, disabled, title }) => (
  <label className={`inline-flex items-center gap-2.5 text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'}`} title={title}>
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed ${checked ? 'bg-brand-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[1.375rem]' : 'left-0.5'}`} />
    </button>{label}
  </label>
);

const NOTICE = { info: 'bg-brand-50 text-slate-700', error: 'bg-red-50 text-red-800', success: 'bg-green-50 text-green-800' };
export const Notice = ({ kind = 'info', children }) => (
  <div className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm ${NOTICE[kind]}`}>
    <Icon name={kind === 'error' ? 'alert' : kind === 'success' ? 'check' : 'shield'} size={16} className="mt-0.5" /><div className="min-w-0">{children}</div>
  </div>
);

// A card with a heading, used on every settings screen.
export const Panel = ({ title, subtitle, children, className = '' }) => (
  <section className={`card ${className}`}>
    {title && <h2 className="font-semibold">{title}</h2>}
    {subtitle && <p className="hint mb-3">{subtitle}</p>}
    {title && !subtitle && <div className="mb-3" />}
    {children}
  </section>
);

// Save button that shows "Saved" or the error right next to it (instead of pop-up boxes).
export function SaveBar({ onSave, disabled, why, label, kind = 'btn-primary' }) {
  const [st, setSt] = useState({});
  const go = async () => {
    setSt({ busy: true });
    try { await onSave(); setSt({ ok: true }); setTimeout(() => setSt({}), 2500); } catch (e) { setSt({ error: e.message }); }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className={kind} disabled={disabled || st.busy} title={st.busy ? t('hint.saving') : disabled ? why : undefined} onClick={go}>{label || t('common.save')}</button>
      {st.ok && <span className="inline-flex items-center gap-1 text-sm text-green-800"><Icon name="check" size={16} />{t('common.saved')}</span>}
      {st.error && <span className="text-sm text-red-600">{st.error}</span>}
    </div>
  );
}

// Small icon-only button (tooltip and screen-reader text come from localization).
export function IconButton({ icon, label, onClick, className = '', danger = false, disabled = false, size = 16 }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}
      className={`inline-grid h-7 w-7 place-items-center rounded-md border border-transparent transition hover:bg-slate-100 disabled:opacity-40 ${danger ? 'text-red-600 hover:border-red-200 hover:bg-red-50' : 'text-slate-600 hover:border-slate-200'} ${className}`}>
      <Icon name={icon} size={size} />
    </button>
  );
}
// The recycle bin button used for every delete.
export const BinButton = (p) => <IconButton icon="trash" danger {...p} />;
