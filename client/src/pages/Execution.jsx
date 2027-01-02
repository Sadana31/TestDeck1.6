import { useCallback, useEffect, useRef, useState } from 'react';
import { api, can, download, getSession, run } from '../api.js';
import { useConfig } from '../config.jsx';
import { confirmDialog, notify, promptDialog } from '../dialogs.js';
import { t, tStatus } from '../i18n/index.js';
import { Badge, BinButton, Modal, PageTitle } from '../components/ui.jsx';
import { Attachments } from '../components/Attachments.jsx';
import DotsMenu from '../components/DotsMenu.jsx';
import IdModal from '../components/IdModal.jsx';
import NewRunModal from '../components/NewRunModal.jsx';
import Pagination, { usePaged } from '../components/Pagination.jsx';
import WherePicker, { WhereChips } from '../components/WherePicker.jsx';

const STATUSES = ['Not Started', 'In Progress', 'Completed'];

// Expected (from the test case) on the left, actual (typed by the tester) on the right.
// Everything is saved automatically: text after a short pause, status the moment a button is pressed.
const fmtTime = (s) => (s == null ? '' : s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`);

function Execute({ result, locked, blockReason: lockReason, people, onClose, onChanged }) {
  const me = getSession();
  const [assignee, setAssignee] = useState(result.assignee || '');
  const blockReason = lockReason || (assignee && assignee !== me.userid && !can('settings') ? t('exec.notAssignee', { name: people.find((p) => p.userid === assignee)?.name || assignee }) : '');
  const mayAssign = !lockReason && (can('settings') || can('sprint.write') || !result.assignee || result.assignee === me.userid);
  const assign = run(async (e) => { const v = e.target.value; await api(`/results/${result.id}/assignee`, 'PUT', { assignee: v || null }); setAssignee(v); await onChanged(); });
  const { run: runStatuses } = useConfig();
  const showTime = can('time.view');
  const canRun = can('execute') && !blockReason;
  const noRun = canRun ? undefined : blockReason || t('hint.noExecute');
  const [times, setTimes] = useState({ started_at: result.started_at, finished_at: result.finished_at });
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!showTime) return undefined; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [showTime]);
  const [steps, setSteps] = useState([]);
  const [actual, setActual] = useState(result.actual_result);
  const [status, setStatus] = useState(result.status);
  const [where, setWhere] = useState({ environment_id: result.environment_id, os_id: result.os_id, device_id: result.device_id });
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState('');
  const [expAtt, setExpAtt] = useState([]);
  const [actAtt, setActAtt] = useState([]);
  const latest = useRef({});
  latest.current = { status, actual, steps, dirty, where };
  const chain = useRef(Promise.resolve());
  const loadExp = useCallback(run(async () => setExpAtt(await api(`/test-cases/${result.test_case_id}/attachments`))), [result.test_case_id]);
  const loadAct = useCallback(run(async () => setActAtt(await api(`/results/${result.id}/attachments`))), [result.id]);
  useEffect(() => { run(async () => setSteps(await api(`/results/${result.id}/steps`)))(); loadExp(); loadAct(); }, [result.id]);

  const persist = (nextStatus) => {
    chain.current = chain.current.then(async () => {
      const cur = latest.current, s = nextStatus ?? cur.status;
      setSaveState('saving');
      try {
        const saved = await api(`/results/${result.id}`, 'PUT', { status: s, actual_result: cur.actual, ...cur.where, steps: cur.steps.map(({ step_id, actual: a }) => ({ step_id, actual: a })) });
        if (showTime) setTimes({ started_at: saved.started_at, finished_at: saved.finished_at });
        setDirty(false); setSaveState('saved');
      } catch (e) { setSaveState('error'); notify(e.message); }
    });
    return chain.current;
  };
  useEffect(() => {
    if (!dirty || !canRun) return undefined;
    setSaveState('unsaved');
    const id = setTimeout(() => persist(), 800);
    return () => clearTimeout(id);
  }, [actual, steps, where, dirty]);

  const press = async (s) => { setStatus(s); await persist(s); await onChanged(); };
  const close = async () => { if (latest.current.dirty && canRun) await persist(); await onChanged(); onClose(); };
  const edit = (fn) => { fn(); setDirty(true); };
  const Files = ({ items }) => items.length ? (
    <div className="mt-1 flex flex-wrap gap-2">{items.map((f) => (
      <a key={f.id} href={`/api/attachments/${f.id}`} target="_blank" rel="noreferrer" className="w-28 text-xs text-brand-600">
        {f.mime_type.startsWith('image/') && <img src={`/api/attachments/${f.id}`} alt={f.file_name} className="mb-1 h-16 w-28 rounded border object-cover" />}{f.file_name}</a>))}</div>
  ) : null;

  return (
    <Modal title={t('exec.title', { code: result.tc_code })} onClose={close} size="max-w-5xl" footerClose>
      <p className="mb-3 whitespace-pre-line">{result.description} <Badge value={status} />
        {showTime && times.started_at && (
          <span className="ml-3 inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600" title={t('exec.timeHint')}>
            {t('exec.time')} {status === 'Running' || !times.finished_at
              ? fmtTime(Math.max(0, Math.round((now - new Date(times.started_at).getTime()) / 1000)))
              : fmtTime(Math.round((new Date(times.finished_at) - new Date(times.started_at)) / 1000))}
          </span>)}</p>
      <div className="mb-3 max-w-xs">
        <label className="label-text">{t('run.assignee')}</label>
        <select className="input mt-1" value={assignee} disabled={!mayAssign} title={!mayAssign ? (lockReason || t('hint.noEdit')) : undefined} onChange={assign}>
          <option value="">{t('run.unassigned')}</option>
          {assignee && !people.some((p) => p.userid === assignee) && <option value={assignee}>{assignee}</option>}
          {people.map((p) => <option key={p.userid} value={p.userid}>{p.name}{p.name !== p.userid ? ` (${p.userid})` : ''}</option>)}
        </select>
      </div>
      {blockReason && <p className="mb-3 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-600">{blockReason}</p>}
      <div className="mb-4"><WherePicker value={where} onChange={(w) => edit(() => setWhere(w))} disabled={!canRun} title={noRun} /></div>
      <div className="grid grid-cols-2 gap-3 border-b pb-1 text-xs font-semibold uppercase text-slate-500"><span>{t('exec.expected')}</span><span>{t('exec.actual')}</span></div>
      {steps.map((s) => (
        <div key={s.step_id} className="grid grid-cols-2 gap-3 border-b py-3">
          <div><div className="text-sm font-medium">{t('steps.step', { n: s.position })}</div>
            <div className="whitespace-pre-line text-sm">{s.action}</div>
            {s.expected && <div className="mt-1 whitespace-pre-line rounded bg-slate-50 p-2 text-sm">{s.expected}</div>}
            <Files items={expAtt.filter((a) => a.test_step_id === s.step_id)} /></div>
          <div>
            <textarea className="input" rows="3" placeholder={t('exec.actualPlaceholder')} disabled={!canRun} title={noRun} value={s.actual}
              onChange={(e) => edit(() => setSteps(steps.map((x) => (x.step_id === s.step_id ? { ...x, actual: e.target.value } : x))))} />
            <div className="mt-1"><Attachments owner="result-steps" id={`${result.id}:${s.step_id}`} items={actAtt.filter((a) => a.test_step_id === s.step_id)} reload={loadAct} readOnly={!canRun} /></div>
          </div>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-3 py-3">
        <div><div className="text-sm font-medium">{t('exec.overallExpected')}</div>
          <div className="whitespace-pre-line text-sm">{result.expected_result || <span className="text-slate-400">{t('common.none')}</span>}</div>
          <Files items={expAtt.filter((a) => a.test_case_id)} /></div>
        <div><textarea className="input" rows="3" placeholder={t('exec.overallPlaceholder')} disabled={!canRun} title={noRun} value={actual} onChange={(e) => edit(() => setActual(e.target.value))} />
          <div className="mt-1"><Attachments owner="results" id={result.id} items={actAtt.filter((a) => a.result_id)} reload={loadAct} readOnly={!canRun} /></div></div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        {[['Running', 'exec.start'], ['Pass', 'exec.pass'], ['Fail', 'exec.fail'], ['Blocked', 'exec.blocked'], ['Not Run', 'exec.reset']].map(([s, key]) => {
          const color = runStatuses.find((x) => x.name === s)?.color || '#6b7785';
          const on = status === s;
          return (
            <button key={s} type="button" disabled={!canRun} title={noRun} onClick={() => press(s)} aria-pressed={on}
              className="min-w-24 rounded-md border px-4 py-2 text-sm font-semibold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
              style={on ? { background: color, borderColor: color, color: '#fff' } : { background: color + '1f', borderColor: color + '66', color }}>
              {t(key)}
            </button>);
        })}
        <span className="ml-auto text-xs text-slate-500">{canRun && saveState && t(`exec.save.${saveState}`)}</span>
      </div>
    </Modal>
  );
}


// Counts and percentages for one test run. Only people with "View statistics" get this far (the server checks too).
function Stats({ sprintId }) {
  const [s, setS] = useState(null);
  const [tab, setTab] = useState('cycle');
  useEffect(() => { run(async () => setS(await api(`/sprints/${sprintId}/stats`)))(); }, [sprintId]);
  if (!s) return <p className="text-sm text-slate-500">{t('common.loading')}</p>;
  const col = (n) => s.colors[n] || '#6b7785';
  const rows = [['Pass', 'pass'], ['Fail', 'fail'], ['Blocked', 'blocked'], ['Running', 'running'], ['Not Run', 'not_run']];
  const table = (list) => (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="py-1 font-medium"> </th>{['Total', 'Pass', 'Fail', 'Blocked', 'Not Run'].map((h) => <th key={h} className="px-1 py-1 text-right font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y">{list.map((r) => <tr key={r.label ?? r.cycle_no}><td className="py-1">{r.label ?? `Cycle ${r.cycle_no}`}</td>{[r.total, r.pass, r.fail, r.blocked, r.not_run + r.running].map((v, i) => <td key={i} className="px-1 py-1 text-right tabular-nums">{v}</td>)}</tr>)}</tbody></table></div>);
  const tabs = [['cycle', t('stats.byCycle'), s.cycles], ['type', t('stats.byType'), s.byType], ['app', t('stats.byApp'), s.byApplication]];
  const Head = ({ title, sub }) => <div className="mb-2"><h3 className="text-base font-semibold">{title}</h3><p className="hint">{sub}</p></div>;
  return (
    <div className="space-y-6">
      <section>
        <Head title={t('stats.summary')} sub={t('stats.summarySub')} />
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-slate-200 sm:grid-cols-4">
          {[[`${s.totals.pass_rate}%`, t('stats.passRate')], [s.totals.total, t('stats.results')],
            ...(s.time ? [[fmtTime(s.time.average_seconds) || '0s', t('stats.avgTime')], [fmtTime(s.time.total_seconds) || '0s', t('stats.totalTime')]] : [])].map(([v, l]) => (
            <div key={l} className="bg-white p-3"><dd className="text-2xl font-semibold tabular-nums">{v}</dd><dt className="hint">{l}</dt></div>))}
        </dl>
      </section>
      <section>
        <Head title={t('stats.status')} sub={t('stats.statusSub')} />
        <div className="space-y-1.5">{rows.map(([name, k]) => (
          <div key={k} className="flex items-center gap-3 text-sm"><span className="w-20 text-slate-700">{tStatus(name)}</span>
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200"><span className="block h-full" style={{ width: `${s.totals.total ? (100 * s.totals[k]) / s.totals.total : 0}%`, background: col(name) }} /></span>
            <span className="w-10 text-right tabular-nums">{s.totals[k]}</span></div>))}</div>
      </section>
      <section>
        <Head title={t('stats.breakdown')} sub={t('stats.breakdownSub')} />
        <div role="tablist" className="mb-2 inline-flex gap-1 rounded-lg bg-slate-100 p-1">
          {tabs.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={`rounded-md px-3 py-1 text-sm ${tab === k ? 'bg-white font-medium shadow-sm' : 'text-slate-600'}`} onClick={() => setTab(k)}>{label}</button>)}
        </div>
        {table(tabs.find(([k]) => k === tab)[2])}
      </section>
    </div>
  );
}

export default function Execution() {
  const me = getSession();
  const [cycles, setCycles] = useState([]);
  const [runs, setRuns] = useState([]);
  const [cycleId, setCycleId] = useState(null);
  const [results, setResults] = useState([]);
  const [creating, setCreating] = useState(false);
  const [people, setPeople] = useState([]);
  const [active, setActive] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [bulk, setBulk] = useState('');
  const cfgRun = useConfig().run;
  const [showStats, setShowStats] = useState(false);
  const [idEdit, setIdEdit] = useState(null);
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fRun, setFRun] = useState('');

  const loadCycles = run(async () => {
    const [d, r] = await Promise.all([api('/cycles'), api('/sprints')]);
    setCycles(d); setRuns(r); setCycleId((id) => id ?? d[0]?.id ?? null);
  });
  const loadResults = run(async () => setResults(cycleId ? await api(`/cycles/${cycleId}/results`) : []));
  useEffect(() => { loadCycles(); run(async () => setPeople(await api('/assignees')))(); }, []);
  useEffect(() => { loadResults(); setPicked(new Set()); }, [cycleId]);
  const cycle = cycles.find((c) => c.id === cycleId);
  const sprint = runs.find((x) => x.id === cycle?.sprint_id);
  const runStatus = (c) => runs.find((x) => x.id === c.sprint_id)?.status;
  const visible = cycles.filter((c) => c.sprint.toLowerCase().includes(q.toLowerCase())
    && (!fStatus || c.status === fStatus) && (!fRun || runStatus(c) === fRun));
  const left = usePaged(visible, 10);
  const right = usePaged(results, 25);

  // Locked = the cycle or the whole run is completed. Otherwise only the assignee (and an admin) may change results.
  const locked = !!cycle?.locked;
  const blockReason = !cycle ? '' : cycle.run_completed_at ? t('exec.runDone') : cycle.completed_at ? t('exec.cycleDone') : '';
  const mayFinish = can('settings') || can('sprint.write') || results.some((r) => r.assignee === me.userid);

  const newCycle = run(async () => {
    const go = async (force) => {
      const r = await api(`/sprints/${cycle.sprint_id}/cycles`, 'POST', { force });
      await loadCycles(); setCycleId(r.cycle_id);
    };
    try { await go(false); } catch (e) {
      if (e.data?.code !== 'CYCLE_ACTIVE') throw e;
      if (await confirmDialog(t('sprint.cycleWarning', { message: e.message }), { danger: false, okLabel: t('sprint.newCycle') })) await go(true);
    }
  });
  const emailRun = run(async (c) => {
    const r = await api(`/cycles/${c.id}/email`, 'POST', {});
    notify(t('sprint.emailSent', { to: r.sent_to.join(', ') }), 'success');
  });
  const removeSprint = run(async () => {
    if (!(await confirmDialog(t('sprint.confirmDelete', { name: cycle.sprint })))) return;
    await api(`/sprints/${cycle.sprint_id}`, 'DELETE');
    setCycleId(null); await loadCycles();
  });
  const completeCycle = run(async () => {
    if (!(await confirmDialog(t('done.cycleConfirm', { no: cycle.cycle_no }), { danger: false, okLabel: t('done.cycle') }))) return;
    await api(`/cycles/${cycle.id}/complete`, 'POST', {}); await Promise.all([loadCycles(), loadResults()]);
  });
  const completeRun = run(async () => {
    if (!(await confirmDialog(t('done.runConfirm', { name: cycle.sprint }), { danger: false, okLabel: t('done.run') }))) return;
    await api(`/sprints/${cycle.sprint_id}/complete`, 'POST', {}); await Promise.all([loadCycles(), loadResults()]);
  });
  // Run and cycle ids can be changed (for example to match an automation tool).
  const editId = run(async (kind) => {
    const cur = kind === 'run' ? cycle.run_code : cycle.code;
    setIdEdit({ kind, cur });
  });
  const saveId = async (code) => {
    await api(idEdit.kind === 'run' ? `/sprints/${cycle.sprint_id}/code` : `/cycles/${cycle.id}/code`, 'PUT', { code });
    await loadCycles();
  };
  const hint = (why) => (why ? why : undefined);
  const cycleWhy = !mayFinish ? t('hint.noEdit') : cycle?.completed_at || cycle?.run_completed_at ? t('done.alreadyCycle') : undefined;
  const runWhy = !mayFinish ? t('hint.noEdit') : cycle?.run_completed_at ? t('done.alreadyRun') : undefined;
  const newCycleWhy = cycle?.run_completed_at ? t('done.alreadyRun') : undefined;
  const showTime = can('time.view');

  return (
    <>
      <PageTitle title={t('sprint.title')} subtitle={t('sprint.subtitle')}>
        {can('sprint.write') && <button className="btn-primary" onClick={() => setCreating(true)}>{t('sprint.new')}</button>}
      </PageTitle>
      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <aside className="space-y-2">
          <input className="input" placeholder={t('sprint.filter')} value={q} onChange={(e) => { setQ(e.target.value); }} />
          <div className="grid grid-cols-1 gap-2">
            <select className="input" aria-label={t('sprint.runStatus')} value={fRun} onChange={(e) => setFRun(e.target.value)}>
              <option value="">{t('sprint.allRunStatuses')}</option>{STATUSES.map((s) => <option key={s} value={s}>{t(`cycle.${s}`)}</option>)}</select>
            <select className="input" aria-label={t('sprint.cycleStatus')} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">{t('sprint.allCycleStatuses')}</option>{STATUSES.map((s) => <option key={s} value={s}>{t(`cycle.${s}`)}</option>)}</select>
          </div>
          {left.rows.map((c) => (
            <div key={c.id} className="relative">
              <button onClick={() => setCycleId(c.id)} className={`card block w-full text-left transition hover:border-slate-300 ${c.id === cycleId ? '!border-brand-600 ring-2 ring-brand-600/30' : ''}`}>
                <div className="pr-8 font-medium">{c.sprint}</div>
                <div className="font-mono text-[11px] text-slate-500">{c.code}</div>
                <div className="text-sm text-slate-500">{t('sprint.cycleDone', { no: c.cycle_no, done: c.total - c.not_run - c.running, total: c.total })}</div>
                <Badge value={c.status} />
              </button>
              <DotsMenu className="absolute right-2 top-2" label={t('sprint.menu')} items={[{ label: t('sprint.sendEmail'), onClick: () => emailRun(c) }]} />
            </div>
          ))}
          {!visible.length && <p className="text-sm text-slate-500">{t('sprint.none')}</p>}
          {visible.length > 10 && <div className="card !p-0">{left.bar}</div>}
        </aside>
        {cycle && (
          <section className="card min-w-0 overflow-x-auto">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-semibold">{t('sprint.cycleHeading', { name: cycle.sprint, no: cycle.cycle_no })} <Badge value={cycle.status} /></h2>
              {can('stats.view') && <button className="btn" onClick={() => setShowStats(true)}>{t('stats.button')}</button>}
              {can('stats.view') && <button className="btn" onClick={run(() => download(`/sprints/${cycle.sprint_id}/report.pdf`, `${cycle.sprint}-report.pdf`))}>{t('stats.report')}</button>}
              {can('sprint.write') && <button className="btn" disabled={!!newCycleWhy} title={hint(newCycleWhy)} onClick={newCycle}>{t('sprint.newCycle')}</button>}
              <button className="btn" disabled={!!cycleWhy} title={hint(cycleWhy)} onClick={completeCycle}>{t('done.cycle')}</button>
              <button className="btn" disabled={!!runWhy} title={hint(runWhy)} onClick={completeRun}>{t('done.run')}</button>
              {can('sprint.delete') && <BinButton label={t('sprint.delete')} onClick={removeSprint} />}
            </div>
            <p className="mb-1 flex flex-wrap items-center gap-x-4 text-sm text-slate-600">
              <span>{t('id.run')}: <b className="font-mono font-medium">{cycle.run_code}</b>{can('sprint.write') && <button className="ml-1 text-xs text-brand-600" onClick={() => editId('run')}>{t('common.edit')}</button>}</span>
              <span>{t('id.cycle')}: <b className="font-mono font-medium">{cycle.code}</b>{can('sprint.write') && <button className="ml-1 text-xs text-brand-600" onClick={() => editId('cycle')}>{t('common.edit')}</button>}</span>
            </p>
            <p className="mb-3 text-sm text-slate-500">
              {sprint?.suites ? <>{t('run.suites')}: {sprint.suites}</> : null}
              {cycle.run_completed_at ? <> · {t('exec.runDone')}</> : null}
            </p>
            {showStats && can('stats.view') && <Modal title={t('stats.title', { name: cycle.sprint })} onClose={() => setShowStats(false)} size="max-w-5xl"><Stats sprintId={cycle.sprint_id} /></Modal>}
            {can('execute') && !blockReason && (
              <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-500">{t('pick.selected', { n: picked.size })}</span>
                <select className="input !w-40" aria-label={t('bulk.resultStatus')} value={bulk} onChange={(e) => setBulk(e.target.value)}>
                  <option value="">{t('bulk.resultStatus')}</option>{cfgRun.map((x) => <option key={x.name} value={x.name}>{tStatus(x.name)}</option>)}</select>
                <button className="btn" disabled={!bulk || !picked.size} title={!picked.size ? t('pick.none') : !bulk ? t('bulk.pickStatus') : undefined} onClick={run(async () => {
                  const r = await api('/results/bulk-status', 'POST', { ids: [...picked], status: bulk });
                  notify(t('bulk.resultDone', { n: r.updated, status: tStatus(bulk) }) + (r.skipped ? ' ' + t('bulk.resultSkipped', { n: r.skipped }) : ''), r.skipped ? 'error' : 'success');
                  setPicked(new Set()); setBulk(''); await Promise.all([loadResults(), loadCycles()]);
                })}>{t('bulk.applyResult')}</button>
                {picked.size > 0 && <button className="btn" onClick={() => setPicked(new Set())}>{t('pick.clear')}</button>}
              </div>)}
            <table className="w-full">
              <thead className="border-b"><tr>{can('execute') && !blockReason && <th className="th w-9"><input type="checkbox" aria-label={t('pick.page')} checked={right.rows.length > 0 && right.rows.every((r) => picked.has(r.id))}
                onChange={() => { const n = new Set(picked); const all = right.rows.every((r) => n.has(r.id)); right.rows.forEach((r) => (all ? n.delete(r.id) : n.add(r.id))); setPicked(n); }} /></th>}{['col.id', 'tc.description', 'where.title', 'sprint.result', 'run.assignee', 'sprint.tester', ...(showTime ? ['exec.time'] : []), ''].map((h) => <th key={h} className="th">{h && t(h)}</th>)}</tr></thead>
              <tbody className="divide-y">
                {right.rows.map((r) => (
                  <tr key={r.id}>
                    {can('execute') && !blockReason && <td className="td"><input type="checkbox" aria-label={r.tc_code} checked={picked.has(r.id)} onChange={() => { const n = new Set(picked); n.has(r.id) ? n.delete(r.id) : n.add(r.id); setPicked(n); }} /></td>}
                    <td className="td whitespace-nowrap font-mono">{r.tc_code}</td>
                    <td className="td whitespace-pre-line">{r.description}</td>
                    <td className="td"><WhereChips row={r} /></td>
                    <td className="td"><Badge value={r.status} /></td>
                    <td className="td">{r.assignee_name || <span className="text-slate-400">{t('run.unassigned')}</span>}</td>
                    <td className="td">{r.executed_by}</td>
                    {showTime && <td className="td whitespace-nowrap tabular-nums">{fmtTime(r.duration_seconds)}</td>}
                    <td className="td text-right"><button className="btn" onClick={() => setActive(r)}>{can('execute') && !blockReason && !(r.assignee && r.assignee !== me.userid && !can('settings')) ? t('sprint.execute') : t('common.view')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {right.bar}
          </section>
        )}
      </div>
      {creating && <NewRunModal onClose={() => setCreating(false)} onCreated={async (r) => { setCreating(false); await loadCycles(); setCycleId(r.cycle_id); if (r.runs.length > 1) notify(t('run.created', { n: r.runs.length }), 'success'); }} />}
      {idEdit && <IdModal title={t(idEdit.kind === 'run' ? 'id.editRun' : 'id.editCycle')} value={idEdit.cur} onSave={saveId} onClose={() => setIdEdit(null)} />}
      {active && <Execute key={active.id} result={active} locked={locked} blockReason={blockReason} people={people} onClose={() => setActive(null)} onChanged={() => Promise.all([loadResults(), loadCycles()])} />}
    </>
  );
}
