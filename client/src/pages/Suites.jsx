import { useEffect, useState } from 'react';
import { api, can, run } from '../api.js';
import { confirmDialog } from '../dialogs.js';
import { t, tStatus } from '../i18n/index.js';
import { useConfig } from '../config.jsx';
import { notify } from '../dialogs.js';
import { Badge, BinButton, Field, Modal, PageTitle } from '../components/ui.jsx';
import NewRunModal from '../components/NewRunModal.jsx';
import TestCasePicker from '../components/TestCasePicker.jsx';
import { usePaged } from '../components/Pagination.jsx';

// Create or edit a suite. initialCases lets the Test Cases page start a suite from its selection.
export function SuiteModal({ suite, initialCases = [], onClose, onSaved }) {
  const [name, setName] = useState(suite?.name || '');
  const [requirement, setRequirement] = useState(suite?.requirement_id || '');
  const [description, setDescription] = useState(suite?.description || '');
  const [ids, setIds] = useState(new Set(initialCases));
  const [busy, setBusy] = useState(false);
  const { review } = useConfig();
  const [members, setMembers] = useState([]);
  const [tick, setTick] = useState(new Set());
  const [newStatus, setNewStatus] = useState('');
  const loadSuite = run(async () => { const s = await api(`/suites/${suite.id}`); setIds(new Set(s.cases.map((c) => c.id))); setMembers(s.cases); });
  useEffect(() => { if (suite?.id) loadSuite(); }, [suite?.id]);
  const applyStatus = run(async () => {
    const r = await api('/test-cases/bulk-status', 'POST', { ids: [...tick], status: newStatus });
    notify(t('bulk.statusDone', { n: r.updated, status: tStatus(newStatus) }), 'success');
    setTick(new Set()); setNewStatus(''); await loadSuite();
  });
  const why = !name.trim() ? t('hint.suiteName') : !ids.size ? t('hint.sprintPick') : undefined;
  const save = run(async () => {
    setBusy(true);
    try { await api(suite?.id ? `/suites/${suite.id}` : '/suites', suite?.id ? 'PUT' : 'POST', { name, description, requirement_id: requirement, testCaseIds: [...ids] }); await onSaved(); onClose(); } finally { setBusy(false); }
  });
  return (
    <Modal title={suite?.id ? t('suite.edit') : t('suite.new')} onClose={onClose} size="max-w-5xl">
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Field label={`${t('suite.name')} *`}><input className="input" autoFocus placeholder={t('suite.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('suite.requirementOpt')}><input className="input" maxLength={100} value={requirement} onChange={(e) => setRequirement(e.target.value)} /></Field>
        <Field label={t('suite.description')}><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </div>
      {suite?.id && members.length > 0 && (can('tc.write') || can('tc.review')) && (
        <section className="mb-4 rounded-lg border p-3">
          <h3 className="text-sm font-semibold">{t('suite.members')}</h3>
          <div className="my-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">{t('pick.selected', { n: tick.size })}</span>
            <select className="input !w-40" aria-label={t('bulk.status')} value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
              <option value="">{t('bulk.status')}</option>{review.map((x) => <option key={x.name} value={x.name} disabled={x.name === 'Reviewed' && !can('tc.review')}>{tStatus(x.name)}</option>)}</select>
            <button className="btn" disabled={!newStatus || !tick.size} title={!tick.size ? t('pick.none') : !newStatus ? t('bulk.pickStatus') : undefined} onClick={applyStatus}>{t('bulk.apply')}</button>
          </div>
          <div className="max-h-48 overflow-auto rounded border">
            <table className="w-full"><tbody className="divide-y">
              <tr><td className="td w-9"><input type="checkbox" aria-label={t('pick.page')} checked={members.every((m) => tick.has(m.id))} onChange={() => setTick(members.every((m) => tick.has(m.id)) ? new Set() : new Set(members.map((m) => m.id)))} /></td><td className="td text-xs text-slate-500" colSpan="3">{t('pick.page')}</td></tr>
              {members.map((m) => (
                <tr key={m.id}><td className="td"><input type="checkbox" aria-label={m.tc_code} checked={tick.has(m.id)} onChange={() => { const n = new Set(tick); n.has(m.id) ? n.delete(m.id) : n.add(m.id); setTick(n); }} /></td>
                  <td className="td font-mono text-xs">{m.tc_code}</td><td className="td"><div className="line-clamp-1">{m.description}</div></td><td className="td"><Badge value={m.status} /></td></tr>))}
            </tbody></table>
          </div>
        </section>)}
      <div className="mb-1 text-sm font-medium">{t('suite.pick')}</div>
      <TestCasePicker reviewedOnly selected={ids} onChange={setIds} />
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
        <table className="w-full"><thead className="border-b"><tr><th className="th">{t('suite.name')}</th><th className="th">{t('suite.requirement')}</th><th className="th">{t('suite.description')}</th><th className="th">{t('suite.cases')}</th><th className="th"></th></tr></thead>
          <tbody className="divide-y">
            {page.map((s) => (
              <tr key={s.id} className="group" onDoubleClick={() => setEdit(s)}>
                <td className="td font-medium">{s.name}</td><td className="td font-mono text-xs">{s.requirement_id}</td><td className="td text-slate-500">{s.description}</td><td className="td">{s.case_count}</td>
                <td className="td whitespace-nowrap text-right">
                  {can('sprint.write') && <button className="btn mr-2" onClick={() => setRunFor(s)}>{t('suite.createRun')}</button>}
                  <button className="btn mr-2" onClick={() => setEdit(s)}>{canWrite ? t('common.open') : t('common.view')}</button>
                  {canWrite && <BinButton className="opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100" label={t('common.delete')} onClick={() => remove(s)} />}
                </td>
              </tr>))}
            {!page.length && <tr><td className="td text-slate-500" colSpan="5">{t('suite.none')}</td></tr>}
          </tbody></table>
        {bar}
      </div>
      {edit && <SuiteModal suite={edit} onClose={() => setEdit(null)} onSaved={load} />}
      {runFor && <NewRunModal initialSuites={[runFor.id]} onClose={() => setRunFor(null)} onCreated={() => { setRunFor(null); location.hash = '#execution'; }} />}
    </>
  );
}
