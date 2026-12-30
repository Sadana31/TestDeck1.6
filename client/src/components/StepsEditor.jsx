import { useState } from 'react';
import { t } from '../i18n/index.js';
import { BinButton, IconButton } from './ui.jsx';
import ImportStepsModal from './ImportStepsModal.jsx';
import { Attachments, PendingFiles } from './Attachments.jsx';

// Steps: { id?, action, expected, _files }. Everything is optional.
export default function StepsEditor({ steps, onChange, attachments = [], reloadAttachments, readOnly, testCaseId }) {
  const [importing, setImporting] = useState(false);
  const move = (i, d) => { const n = [...steps]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const set = (i, patch) => onChange(steps.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const why = readOnly ? t('hint.noEdit') : undefined;
  return (
    <div className="space-y-3">
      {steps.map((s, i) => (
        <div key={s.id || `n${i}`} className="rounded-md border p-3">
          <div className="mb-2 flex items-center justify-between text-sm font-medium">
            <span>{t('steps.step', { n: i + 1 })}</span>
            {!readOnly && (
              <span className="flex items-center gap-0.5">
                <IconButton icon="up" label={t('imp.moveUp')} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon="down" label={t('imp.moveDown')} disabled={i === steps.length - 1} onClick={() => move(i, 1)} />
                <BinButton label={t('steps.remove')} onClick={() => onChange(steps.filter((_, n) => n !== i))} />
              </span>)}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <textarea className="input" rows="2" placeholder={t('steps.action')} value={s.action} disabled={readOnly} title={why} onChange={(e) => set(i, { action: e.target.value })} />
            <textarea className="input" rows="2" placeholder={t('steps.expected')} value={s.expected} disabled={readOnly} title={why} onChange={(e) => set(i, { expected: e.target.value })} />
          </div>
          <div className="mt-2">
            <div className="mb-1 text-xs text-slate-500">{t('steps.expectedFiles')}</div>
            {s.id
              ? <Attachments owner="test-steps" id={s.id} items={attachments.filter((a) => a.test_step_id === s.id)} reload={reloadAttachments} readOnly={readOnly} />
              : <PendingFiles files={s._files || []} onChange={(f) => set(i, { _files: f })} />}
          </div>
        </div>
      ))}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => onChange([...steps, { action: '', expected: '', _files: [] }])}>{t('steps.add')}</button>
          <button type="button" className="btn" onClick={() => setImporting(true)}>{t('imp.button')}</button>
        </div>)}
      {importing && <ImportStepsModal currentId={testCaseId} onClose={() => setImporting(false)} onImport={(list) => onChange([...steps, ...list])} />}
    </div>
  );
}
