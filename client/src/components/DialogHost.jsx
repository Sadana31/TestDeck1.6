import { useEffect, useRef, useState } from 'react';
import { registerHost } from '../dialogs.js';
import { t } from '../i18n/index.js';

function Box({ d, done }) {
  const [text, setText] = useState(d.value || '');
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select?.(); }, []);
  const ok = () => done(d.kind === 'prompt' ? (text.trim() ? text.trim() : null) : true);
  const cancel = () => done(d.kind === 'prompt' ? null : false);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onKeyDown={(e) => e.key === 'Escape' && cancel()}>
      <form className="card w-full max-w-md !p-0 shadow-2xl" role="dialog" aria-modal="true" onSubmit={(e) => { e.preventDefault(); ok(); }}>
        <div className="border-b px-5 py-3"><h2 className="font-semibold">{d.title || (d.kind === 'prompt' ? t('dialog.input') : t('dialog.confirm'))}</h2></div>
        <div className="space-y-3 p-5 text-sm">
          {d.message && <p>{d.message}</p>}
          {d.kind === 'prompt' && <label className="block">{d.label && <span className="label-text">{d.label}</span>}
            <input ref={ref} className="input mt-1" value={text} onChange={(e) => setText(e.target.value)} /></label>}
        </div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button type="button" className="btn" onClick={cancel}>{t('common.cancel')}</button>
          <button type="submit" ref={d.kind === 'confirm' ? ref : undefined} className={d.danger ? 'btn-danger' : 'btn-primary'} disabled={d.kind === 'prompt' && !text.trim()}>
            {d.okLabel || (d.kind === 'prompt' ? t('common.save') : t('dialog.ok'))}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function DialogHost() {
  const [dialogs, setDialogs] = useState([]);
  const [toasts, setToasts] = useState([]);
  useEffect(() => registerHost((d) => {
    if (d.kind !== 'toast') return setDialogs((l) => [...l, d]);
    const id = Math.random();
    setToasts((l) => [...l, { ...d, id }]);
    setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), d.type === 'error' ? 7000 : 3500);
  }), []);
  const top = dialogs[0];
  return (
    <>
      {top && <Box key={dialogs.length + String(top.title)} d={top} done={(v) => { top.resolve(v); setDialogs((l) => l.slice(1)); }} />}
      <div className="fixed bottom-4 right-4 z-50 flex w-80 max-w-[90vw] flex-col gap-2" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} role="status" className={`card flex items-start gap-2 !p-3 text-sm shadow-lg ${x.type === 'error' ? 'border-red-300 !bg-red-50 text-red-800' : x.type === 'success' ? 'border-green-300 !bg-green-50 text-green-800' : ''}`}>
            <span className="min-w-0 flex-1">{x.message}</span>
            <button className="text-slate-500" aria-label={t('common.close')} onClick={() => setToasts((l) => l.filter((y) => y.id !== x.id))}>✕</button>
          </div>
        ))}
      </div>
    </>
  );
}
