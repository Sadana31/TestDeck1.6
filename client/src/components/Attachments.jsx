import { useEffect, useMemo } from 'react';
import { api, run, upload } from '../api.js';
import { confirmDialog } from '../dialogs.js';
import { t } from '../i18n/index.js';
import { BinButton } from './ui.jsx';

const Zone = ({ onFiles, disabled, children, compact }) => compact ? (
  // Compact: one "Attach file" button with the files beside it. Pasting a screenshot works while this area has the focus.
  <div className="flex flex-wrap items-center gap-1" tabIndex={0} title={disabled ? t('hint.noEdit') : t('att.pasteHint')}
    onPaste={(e) => !disabled && e.clipboardData.files.length && onFiles([...e.clipboardData.files])}>
    {!disabled && <label className="btn cursor-pointer !px-2 !py-0.5 text-xs focus-within:ring-2 focus-within:ring-brand-600">{t('steps.attach')}
      <input type="file" multiple className="sr-only" onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} /></label>}
    {children}
  </div>
) : (
  <div className="rounded-md border border-dashed border-slate-300 p-2" tabIndex={0} title={disabled ? t('hint.noEdit') : undefined}
    onPaste={(e) => !disabled && e.clipboardData.files.length && onFiles([...e.clipboardData.files])}>
    {!disabled && <input type="file" multiple className="text-xs" onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />}
    {!disabled && <span className="ml-2 text-xs text-slate-400">{t('att.pasteHint')}</span>}
    <div className="mt-2 flex flex-wrap gap-2">{children}</div>
  </div>
);
const Thumb = ({ src, name, onRemove, href, compact }) => compact ? (
  <span className="inline-flex max-w-56 items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs">
    <a href={href || src} target="_blank" rel="noreferrer" className="truncate text-brand-600">{name}</a>
    {onRemove && <BinButton label={t('common.remove')} onClick={onRemove} />}
  </span>
) : (
  <div className="w-28 text-xs">
    <a href={href || src} target="_blank" rel="noreferrer" className="block break-all text-brand-600">
      {src && <img src={src} alt="" className="mb-1 h-16 w-28 rounded border object-cover" />}{name}
    </a>
    {onRemove && <BinButton label={t('common.remove')} onClick={onRemove} />}
  </div>
);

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