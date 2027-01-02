import { useCallback, useEffect, useState } from 'react';
import { api, can, run, upload } from '../api.js';
import { useConfig } from '../config.jsx';
import { t, tStatus } from '../i18n/index.js';
import { Attachments, PendingFiles } from './Attachments.jsx';
import { useLookups } from '../lookups.js';
import { useStructure } from '../structure.jsx';
import ModuleSelect from './ModuleSelect.jsx';
import StepsEditor from './StepsEditor.jsx';

export const emptyCase = (over = {}) => ({ description: '', application_id: null, module_id: null, expected_result: '', status: 'Draft', type_id: null, steps: [], _files: [], ...over });

// Sends a test case (new or existing) and uploads the files chosen before saving.
export async function saveCase(tc) {
  const keep = tc.steps.filter((s) => s.id || s.action.trim() || s.expected.trim() || s._files?.length);
  const saved = await api(tc.id ? `/test-cases/${tc.id}` : '/test-cases', tc.id ? 'PUT' : 'POST',
    { ...tc, _lock: undefined, steps: keep.map(({ id, action, expected }) => ({ id, action, expected })) });
  for (const f of tc._files || []) await upload('test-cases', saved.id, f);
  for (const [i, s] of keep.entries()) for (const f of s._files || []) await upload('test-steps', saved.steps[i].id, f);
  return saved;
}

export default function TestCaseForm({ initial, onSaved, onClose }) {
  const { review } = useConfig();
  const { types } = useLookups();
  const st = useStructure();
  const readOnly = !can('tc.write');
  const [tc, setTc] = useState(initial);
  const [att, setAtt] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setTc({ ...tc, [key]: e.target.value });

  const loadAtt = useCallback(run(async () => initial.id && setAtt(await api(`/test-cases/${initial.id}/attachments`))), [initial.id]);
  useEffect(() => { loadAtt(); }, [loadAtt]);

  const save = run(async (again) => {
    setBusy(true);
    try {
      const saved = await saveCase(tc);
      await onSaved();
      if (again) { setTc(emptyCase({ application_id: tc.application_id, module_id: tc.module_id, _lock: tc._lock })); setMessage(t('form.savedNext', { code: saved.tc_code })); }
      else onClose();
    } finally { setBusy(false); }
  });

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(false); }}>
      {message && <p role="status" className="rounded bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>}
      <fieldset disabled={readOnly} className="space-y-3" title={readOnly ? t('hint.noEdit') : undefined}>
        <label className="block text-sm font-medium">{t('tc.description')} *
          <textarea className="input mt-1 font-normal" rows="4" required autoFocus value={tc.description} onChange={set('description')} placeholder={t('form.descPlaceholder')} />
        </label>
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem_9rem]">
          {tc._lock
            ? <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="font-medium">{t('ms.appLabel')}</dt><dd className="mt-1 rounded-md border bg-slate-50 px-2.5 py-1.5">{st.byId[tc.application_id]?.name || st.applications.find((a) => a.id === tc.application_id)?.name}</dd></div>
                <div><dt className="font-medium">{t('ms.moduleLabel')}</dt><dd className="mt-1 rounded-md border bg-slate-50 px-2.5 py-1.5">{tc.module_id ? st.pathOf(tc.module_id).join(' › ') : t('ms.noModule')}</dd></div>
              </dl>
            : <ModuleSelect value={tc} onChange={(v) => setTc({ ...tc, ...v })} readOnly={readOnly} />}
          <label className="block text-sm font-medium">{t('tc.type')}
            <select className="input mt-1 font-normal" value={tc.type_id || ''} onChange={(e) => setTc({ ...tc, type_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t('tc.noType')}</option>{types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </label>
          <label className="block text-sm font-medium">{t('tc.status')}
            <select className="input mt-1 font-normal" value={tc.status} onChange={set('status')}>{review.map((s) => <option key={s.name} value={s.name} disabled={s.name === 'Reviewed' && tc.status !== 'Reviewed' && !can('tc.review')}>{tStatus(s.name)}{s.name === 'Reviewed' && tc.status !== 'Reviewed' && !can('tc.review') ? ' ✕' : ''}</option>)}</select>
          </label>
        </div>
        <input type="text" required className="sr-only" tabIndex={-1} aria-hidden value={tc.application_id || ''} onChange={() => {}} />
        <label className="block text-sm font-medium">{t('form.story')}
          <span className="flex items-center gap-2">
            <input type="url" className="input mt-1 font-normal" placeholder="https://your-company.atlassian.net/browse/ABC-123" maxLength={500} value={tc.story_url || ''} onChange={set('story_url')} />
            {tc.story_url && /^https?:\/\//i.test(tc.story_url) && <a className="btn mt-1 whitespace-nowrap" href={tc.story_url} target="_blank" rel="noreferrer">{t('form.openStory')}</a>}
          </span>
        </label>
        <div>
          <div className="mb-1 text-sm font-medium">{t('form.steps')}</div>
          <StepsEditor testCaseId={tc.id} steps={tc.steps} onChange={(steps) => setTc({ ...tc, steps })} attachments={att} reloadAttachments={loadAtt} readOnly={readOnly} />
        </div>
        <label className="block text-sm font-medium">{t('form.overallExpected')}
          <textarea className="input mt-1 font-normal" rows="3" value={tc.expected_result} onChange={set('expected_result')} />
        </label>
        <div>
          <div className="mb-1 text-sm font-medium">{t('form.overallFiles')}</div>
          {tc.id ? <Attachments owner="test-cases" id={tc.id} items={att.filter((a) => a.test_case_id)} reload={loadAtt} readOnly={readOnly} />
            : <PendingFiles files={tc._files} onChange={(_files) => setTc({ ...tc, _files })} />}
        </div>
      </fieldset>
      {!readOnly && (
        <div className="flex justify-end gap-2">
          <button className="btn-primary" disabled={busy} title={busy ? t('hint.saving') : undefined}>{t('common.save')}</button>
          {!tc.id && <button type="button" className="btn" disabled={busy} title={busy ? t('hint.saving') : undefined}
            onClick={(e) => e.target.form.reportValidity() && save(true)}>{t('common.saveAndAdd')}</button>}
        </div>
      )}
    </form>
  );
}
