import React, { useEffect, useMemo, useState } from 'react';
import { api, run, upload } from '../api.js';
import { confirmDialog } from '../dialogs.js';
import { t } from '../i18n/index.js';
import { BinButton } from './ui.jsx';

// Three ways to add a file: select it, drag and drop it here, or paste it (click the box, then Ctrl+V).
const Zone = ({ onFiles, disabled, children, compact }) => {
  const [over, setOver] = useState(false);
  const take = (list) => list.length && onFiles([...list]);
  return (
    <div tabIndex={disabled ? -1 : 0} title={disabled ? t('hint.noEdit') : undefined} className={`rounded-md border border-dashed p-1.5 outline-none focus:ring-2 focus:ring-brand-600/40 ${over ? 'border-brand-600 bg-brand-50' : 'border-slate-300'}`}
      onPaste={(e) => !disabled && take(e.clipboardData.files)}
      onDragOver={(e) => { if (!disabled) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) take(e.dataTransfer.files); }}>
      {!disabled && (
        <div className="flex flex-wrap items-center gap-2">
          <label className={`btn cursor-pointer text-xs focus-within:ring-2 focus-within:ring-brand-600 ${compact ? '!px-2 !py-0.5' : ''}`}>{t('att.select')}
            <input type="file" multiple className="sr-only" onChange={(e) => { take(e.target.files); e.target.value = ''; }} /></label>
          <span className="text-xs text-slate-500">{t('att.dragPaste')}</span>
        </div>)}
      {React.Children.count(children) > 0 && <div className={`flex flex-wrap gap-1.5 ${disabled ? '' : 'mt-1.5'}`}>{children}</div>}
    </div>
  );
};
// Names are shown as the first 5 characters and an ellipsis; the full name is in the tooltip.
const short = (n) => (n.length > 5 ? `${n.slice(0, 5)}…` : n);
const Thumb = ({ src, name, onRemove, href, compact }) => {
  const image = !!src;
  const link = <a href={href || src} {...(image ? { target: '_blank', rel: 'noreferrer' } : { download: name })} title={name} aria-label={name} className="text-brand-600 hover:underline">{short(name)}</a>;
  return compact ? (
    <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-xs">{link}{onRemove && <BinButton label={t('common.remove')} onClick={onRemove} />}</span>
  ) : (
    <div className="w-20 text-xs">
      {image && <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={name} className="mb-1 h-14 w-20 rounded border object-cover" /></a>}
      <div className="flex items-center gap-1">{link}{onRemove && <BinButton label={t('common.remove')} onClick={onRemove} />}</div>
    </div>
  );
};

// Saved files. items come from the parent so one request serves a whole form.
export function Attachments({ owner, id, items, reload, readOnly, compact }) {
  const add = run(async (list) => { for (const f of list) await upload(owner, id, f); await reload(); });
  return (
    <Zone onFiles={add} disabled={readOnly} compact={compact}>
      {items.map((f) => (
        <Thumb compact={compact} key={f.id} name={f.file_name} href={`/api/attachments/${f.id}`} src={f.mime_type.startsWith('image/') ? `/api/attachments/${f.id}` : null}
          onRemove={!readOnly && run(async () => { if (await confirmDialog(t('att.confirmRemove', { name: f.file_name }))) { await api(`/attachments/${f.id}`, 'DELETE'); await reload(); } })} />
      ))}
    </Zone>
  );
}

// Files chosen before the item is saved. They upload right after Save.
export function PendingFiles({ files, onChange, compact }) {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach(URL.revokeObjectURL), [urls]);
  return (
    <Zone compact={compact} onFiles={(l) => onChange([...files, ...l])}>
      {files.map((f, i) => <Thumb compact={compact} key={i} name={f.name || 'screenshot.png'} src={f.type.startsWith('image/') ? urls[i] : null} href={urls[i]}
        onRemove={() => onChange(files.filter((_, n) => n !== i))} />)}
    </Zone>
  );
}
