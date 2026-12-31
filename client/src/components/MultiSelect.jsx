import { useRef, useState } from 'react';
import { t } from '../i18n/index.js';

// Type to filter (auto suggestion), pick from the list; picked items show as chips with an x. options: [{ value, label }]
export default function MultiSelect({ options, value, onChange, placeholder, disabled = false, ariaLabel }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const label = (v) => options.find((o) => o.value === v)?.label ?? v;
  const left = options.filter((o) => !value.includes(o.value) && o.label.toLowerCase().includes(text.trim().toLowerCase()));
  const add = (v) => { onChange([...value, v]); setText(''); box.current?.focus(); };
  return (
    <div className="relative">
      <div onClick={() => box.current?.focus()} className={`flex flex-wrap items-center gap-1.5 rounded-lg border bg-white p-1.5 ${disabled ? 'opacity-60' : ''}`}>
        {value.map((v, i) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-brand-100 px-2 py-0.5 text-sm text-slate-800">
            {label(v)}{i === 0 && value.length > 1 && <span className="text-[10px] uppercase text-slate-500">{t('ms.main')}</span>}
            {!disabled && <button type="button" className="text-slate-500 hover:text-red-600" aria-label={`${t('common.remove')} ${label(v)}`} onClick={() => onChange(value.filter((x) => x !== v))}>✕</button>}
          </span>))}
        <input ref={box} role="combobox" aria-expanded={open} aria-autocomplete="list" className="min-w-28 flex-1 bg-transparent px-1 py-0.5 text-sm outline-none" disabled={disabled} aria-label={ariaLabel} placeholder={value.length ? '' : placeholder}
          value={text} onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (left[0]) add(left[0].value); } if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1)); }} />
      </div>
      {open && !disabled && (
        <ul className="absolute z-30 mt-1 max-h-48 w-full overflow-auto rounded-lg border bg-white py-1 text-sm shadow-lg" role="listbox">
          {left.map((o) => <li key={o.value}><button type="button" className="block w-full px-3 py-1.5 text-left hover:bg-slate-100" onMouseDown={(e) => e.preventDefault()} onClick={() => add(o.value)}>{o.label}</button></li>)}
          {!left.length && <li className="px-3 py-1.5 text-slate-500">{t('ms.noMatch')}</li>}
        </ul>)}
    </div>
  );
}
