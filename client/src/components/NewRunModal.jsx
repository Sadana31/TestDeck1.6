import { useEffect, useState } from 'react';
import { api, run } from '../api.js';
import { t } from '../i18n/index.js';
import { useLookups } from '../lookups.js';
import { Field, Modal, Notice } from './ui.jsx';
import TestCasePicker from './TestCasePicker.jsx';

const Checks = ({ items, value, onChange }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1">
    {items.map((i) => (
      <label key={i.id} className="flex items-center gap-1.5 text-sm">
        <input type="checkbox" checked={value.has(i.id)} onChange={() => { const s = new Set(value); s.has(i.id) ? s.delete(i.id) : s.add(i.id); onChange(s); }} />{i.name}
      </label>))}
    {!items.length && <span className="hint">{t('where.none')}</span>}
  </div>
);

// Create a test run from suites, from single test cases, or both. Ticking several operating systems creates one run per system.
export default function NewRunModal({ onClose, onCreated, initialCases = [], initialSuites = [] }) {
  const lk = useLookups();
  const [tab, setTab] = useState(initialSuites.length && !initialCases.length ? 'suites' : initialCases.length ? 'cases' : 'suites');
  const [suites, setSuites] = useState([]);
  const [name, setName] = useState('');
  const [people, setPeople] = useState([]);
  const [assignee, setAssignee] = useState('');
  const [open, setOpen] = useState({}); // suite id -> its test cases (shown on demand)
  const [env, setEnv] = useState('');
  const [oses, setOses] = useState(new Set());
  const [devs, setDevs] = useState(new Set());
  const [picked, setPicked] = useState(new Set(initialSuites));
  const [cases, setCases] = useState(new Set(initialCases));
  const [busy, setBusy] = useState(false);
  useEffect(() => { run(async () => { setSuites(await api('/suites')); setPeople(await api('/assignees')); })(); }, []);

  const runs = Math.max(1, oses.size) * Math.max(1, devs.size);
  const why = !name.trim() ? t('hint.sprintName') : !assignee ? t('hint.assignee') : !picked.size && !cases.size ? t('hint.sprintPick') : undefined;
  const create = run(async () => {
    setBusy(true);
    try {
      const r = await api('/sprints', 'POST', { name, assignee, testCaseIds: [...cases], suiteIds: [...picked], environment_id: env ? Number(env) : null, os_ids: [...oses], device_ids: [...devs] });
      onCreated(r);
    } finally { setBusy(false); }
  });
  const tabBtn = (k, label) => (
    <button type="button" onClick={() => setTab(k)} className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{label}</button>);

  return (
    <Modal title={t('sprint.newTitle')} onClose={onClose} size="max-w-6xl">
      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          <div className="mb-3 flex border-b">{tabBtn('suites', t('run.tabSuites', { n: picked.size }))}{tabBtn('cases', t('run.tabCases', { n: cases.size }))}</div>
          {tab === 'suites' && (
            <div className="max-h-[55vh] space-y-1 overflow-y-auto">
              {suites.map((s) => (
                <label key={s.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${picked.has(s.id) ? 'border-brand-600 bg-brand-50' : 'hover:bg-slate-50'}`}>
                  <input type="checkbox" className="mt-1" checked={picked.has(s.id)} onChange={() => { const n = new Set(picked); n.has(s.id) ? n.delete(s.id) : n.add(s.id); setPicked(n); }} />
                  <span className="min-w-0 flex-1"><span className="font-medium">{s.name}</span> <span className="text-xs text-slate-500">· {t('suite.count', { n: s.case_count })}</span>
                    {s.description && <span className="block text-sm text-slate-500">{s.description}</span>}
                    {open[s.id] && (
                      <span className="mt-2 block rounded-md border bg-white">
                        {open[s.id].map((c) => (
                          <span key={c.id} className="flex items-center gap-2 border-b px-2 py-1 text-sm last:border-0">
                            <span className="font-mono text-xs text-brand-600">{c.tc_code}</span><span className="truncate">{c.description.split('\n')[0]}</span>
                            <span className="ml-auto text-xs text-slate-400">{c.type || ''}</span></span>))}
                      </span>)}</span>
                  <button type="button" className="btn shrink-0 !py-1 text-xs" onClick={async (e) => {
                    e.preventDefault();
                    if (open[s.id]) return setOpen((o) => { const n = { ...o }; delete n[s.id]; return n; });
                    await run(async () => { const d = await api(`/suites/${s.id}`); setOpen((o) => ({ ...o, [s.id]: d.cases })); })();
                  }}>{open[s.id] ? t('suite.hideCases') : t('suite.showCases')}</button>
                </label>))}
              {!suites.length && <p className="text-sm text-slate-500">{t('suite.none')}</p>}
            </div>)}
          {tab === 'cases' && <TestCasePicker selected={cases} onChange={setCases} />}
        </div>
        <div className="space-y-3">
          <Field label={`${t('sprint.name')} *`}><input className="input" autoFocus placeholder={t('sprint.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={`${t('run.assignee')} *`} hint={t('run.assigneeHint')}>
            <select className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">{t('run.chooseAssignee')}</option>{people.map((p) => <option key={p.userid} value={p.userid}>{p.name}{p.name !== p.userid ? ` (${p.userid})` : ''}</option>)}
            </select></Field>
          <Field label={t('where.environment')}><select className="input" value={env} onChange={(e) => setEnv(e.target.value)}>
            <option value="">{t('where.none')}</option>{lk.environments.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
          <div><div className="label-text mb-1">{t('where.os')}</div><Checks items={lk.os} value={oses} onChange={setOses} /></div>
          <div><div className="label-text mb-1">{t('where.device')}</div><Checks items={lk.devices} value={devs} onChange={setDevs} /></div>
          {runs > 1 && <Notice>{t('run.multi', { n: runs })}</Notice>}
          <p className="text-sm text-slate-500">{t('run.summary', { suites: picked.size, cases: cases.size })}</p>
          <button className="btn-primary w-full" disabled={!!why || busy} title={why} onClick={create}>{runs > 1 ? t('run.createMany', { n: runs }) : t('sprint.create')}</button>
        </div>
      </div>
    </Modal>
  );
}
