import { useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n/index.js';
import { BinButton, IconButton } from './ui.jsx';
import ImportStepsModal from './ImportStepsModal.jsx';
import { Attachments, PendingFiles } from './Attachments.jsx';

// A text box that grows with its text, so the whole step is always visible.
function AutoArea(props) {
  const ref = useRef(null);
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; } }, [props.value]);
  return <textarea ref={ref} rows="1" className="input block resize-none !overflow-hidden !py-1" {...props} />;
}

// Steps: { id?, action, expected, _files }. Everything is optional.
export default function StepsEditor({ steps, onChange, attachments = [], reloadAttachments, readOnly, testCaseId }) {
  const [importing, setImporting] = useState(false);
  const move = (i, d) => { const n = [...steps]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const set = (i, patch) => onChange(steps.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const why = readOnly ? t('hint.noEdit') : undefined;
  return (
    <div className="space-y-2">
      {steps.length > 0 && <div className="divide-y divide-slate-200 rounded-md border border-slate-300">
        {steps.map((s, i) => (
          <div key={s.id || `n${i}`} className="grid grid-cols-[1.75rem_1fr_1fr_auto] items-start gap-x-2 gap-y-1.5 px-2 py-2">
            <span className="pt-1.5 text-sm font-semibold tabular-nums text-slate-500" aria-label={t('steps.step', { n: i + 1 })}>{i + 1}</span>
            <AutoArea aria-label={t('steps.action')} placeholder={t('steps.action')} value={s.action} disabled={readOnly} title={why} onChange={(e) => set(i, { action: e.target.value })} />
            <AutoArea aria-label={t('steps.expected')} placeholder={t('steps.expected')} value={s.expected} disabled={readOnly} title={why} onChange={(e) => set(i, { expected: e.target.value })} />
            <div className="flex items-center gap-0.5 pt-0.5">
              {!readOnly && (<>
                <IconButton icon="up" label={t('imp.moveUp')} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon="down" label={t('imp.moveDown')} disabled={i === steps.length - 1} onClick={() => move(i, 1)} />
                <BinButton label={t('steps.remove')} onClick={() => onChange(steps.filter((_, n) => n !== i))} />
              </>)}
            </div>
            <div className="col-span-3 col-start-2 min-w-0">
              {s.id
                ? <Attachments compact owner="test-steps" id={s.id} items={attachments.filter((a) => a.test_step_id === s.id)} reload={reloadAttachments} readOnly={readOnly} />
                : <PendingFiles compact files={s._files || []} onChange={(f) => set(i, { _files: f })} />}
            </div>
          </div>
        ))}
      </div>}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => onChange([...steps, { action: '', expected: '', _files: [] }])}>{t('steps.add')}</button>
          <button type="button" className="btn" onClick={() => setImporting(true)}>{t('imp.button')}</button>
        </div>)}
      {importing && <ImportStepsModal currentId={testCaseId} onClose={() => setImporting(false)} onImport={(list) => onChange([...steps, ...list])} />}
    </div>
  );
}
