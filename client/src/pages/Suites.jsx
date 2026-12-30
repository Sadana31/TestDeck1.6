import { useEffect, useState } from 'react';
import { api, can, run } from '../api.js';
import { confirmDialog } from '../dialogs.js';
import { t } from '../i18n/index.js';
import { BinButton, Field, Modal, PageTitle } from '../components/ui.jsx';
import NewRunModal from '../components/NewRunModal.jsx';
import TestCasePicker from '../components/TestCasePicker.jsx';
import { usePaged } from '../components/Pagination.jsx';

// Create or edit a suite. initialCases lets the Test Cases page start a suite from its selection.
export function SuiteModal({ suite, initialCases = [], onClose, onSaved }) {
  const [name, setName] = useState(suite?.name || '');
  const [description, setDescription] = useState(suite?.description || '');
  const [ids, setIds] = useState(new Set(initialCases));
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (suite?.id) run(async () => setIds(new Set((await api(`/suites/${suite.id}`)).cases.map((c) => c.id))))(); }, [suite?.id]);
  const why = !name.trim() ? t('hint.suiteName') : !ids.size ? t('hint.sprintPick') : undefined;
  const save = run(async () => {
    setBusy(true);
    try { await api(suite?.id ? `/suites/${suite.id}` : '/suites', suite?.id ? 'PUT' : 'POST', { name, description, testCaseIds: [...ids] }); await onSaved(); onClose(); } finally { setBusy(false); }
  });
  return (
    <Modal title={suite?.id ? t('suite.edit') : t('suite.new')} onClose={onClose} size="max-w-5xl">
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <Field label={`${t('suite.name')} *`}><input className="input" autoFocus placeholder={t('suite.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('suite.description')}><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </div>
      <div className="mb-1 text-sm font-medium">{t('suite.pick')}</div>
      <TestCasePicker selected={ids} onChange={setIds} />
      <div className="mt-4 flex justify-end"><button className="btn-primary" disabled={!!why || busy} title={why} onClick={save}>{t('common.save')}</button></div>
    </Modal>
  );
}

export default function Suites() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [runFor, setRunFor] = useState(null);
  const load = run(async () => setList(await api('/suites')));
  useEffect(() => { load(); }, []);
  const rows = list.filter((s) => (s.name + s.description).toLowerCase().includes(q.toLowerCase()));
  const { rows: page, bar } = usePaged(rows);
  const remove = run(async (s) => { if (await confirmDialog(t('suite.confirmDelete', { name: s.name }))) { await api(`/suites/${s.id}`, 'DELETE'); await load(); } });
  const canWrite = can('tc.write');
  return (
    <>
      <PageTitle title={t('suite.title')} subtitle={t('suite.subtitle')}>
        {canWrite && <button className="btn-primary" onClick={() => setEdit({})}>{t('suite.add')}</button>}
      </PageTitle>
      <input className="input mb-3 !w-64" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full"><thead className="border-b"><tr><th className="th">{t('suite.name')}</th><th className="th">{t('suite.description')}</th><th className="th">{t('suite.cases')}</th><th className="th"></th></tr></thead>
          <tbody className="divide-y">
            {page.map((s) => (
              <tr key={s.id} className="group" onDoubleClick={() => setEdit(s)}>
                <td className="td font-medium">{s.name}</td><td className="td text-slate-500">{s.description}</td><td className="td">{s.case_count}</td>
                <td className="td whitespace-nowrap text-right">
                  {can('sprint.write') && <button className="btn mr-2" onClick={() => setRunFor(s)}>{t('suite.createRun')}</button>}
                  <button className="btn mr-2" onClick={() => setEdit(s)}>{canWrite ? t('common.open') : t('common.view')}</button>
                  {canWrite && <BinButton className="opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100" label={t('common.delete')} onClick={() => remove(s)} />}
                </td>
              </tr>))}
            {!page.length && <tr><td className="td text-slate-500" colSpan="4">{t('suite.none')}</td></tr>}
          </tbody></table>
        {bar}
      </div>
      {edit && <SuiteModal suite={edit} onClose={() => setEdit(null)} onSaved={load} />}
      {runFor && <NewRunModal initialSuites={[runFor.id]} onClose={() => setRunFor(null)} onCreated={() => { setRunFor(null); location.hash = '#execution'; }} />}
    </>
  );
}
