import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { api, can, download, getSession, run } from '../api.js';
import { confirmDialog, notify } from '../dialogs.js';
import { useLookups } from '../lookups.js';
import Pagination from '../components/Pagination.jsx';
import NewRunModal from '../components/NewRunModal.jsx';
import { SuiteModal } from './Suites.jsx';
import { useConfig } from '../config.jsx';
import { t, tStatus } from '../i18n/index.js';
import { Badge, BinButton, Modal, PageTitle } from '../components/ui.jsx';
import ModuleSelect from '../components/ModuleSelect.jsx';
import SideTree from '../components/SideTree.jsx';
import StepsEditor from '../components/StepsEditor.jsx';
import { PendingFiles } from '../components/Attachments.jsx';
import TestCaseForm, { emptyCase, saveCase } from '../components/TestCaseForm.jsx';
import { useStructure } from '../structure.jsx';

const ORDER = ['id', 'application', 'module', 'submodule', 'description', 'type', 'steps', 'expected', 'status', 'atta', 'updated'];
const START_HIDDEN = ['updated', 'atta'];
const KEY = 'testdeck.cols.v3';

export default function TestCases() {
  const st = useStructure();
  const { review } = useConfig();
  const { types } = useLookups();
  const [data, setData] = useState({ rows: [], total: 0 });
  const [counts, setCounts] = useState([]);
  const [pg, setPg] = useState({ page: 1, size: 25 });
  const [type, setType] = useState('');
  const [picked, setPicked] = useState(new Set());
  const [dlg, setDlg] = useState(null);
  const [sel, setSel] = useState({ kind: 'all' });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null);
  const [row, setRow] = useState(null);
  const [rowSteps, setRowSteps] = useState(false);
  const [drag, setDrag] = useState(null);
  const more = useRef(null);
  useEffect(() => { // the More pop-up closes when you click anywhere outside it, or press Esc
    const away = (e) => { if (more.current?.open && !more.current.contains(e.target)) more.current.open = false; };
    const esc = (e) => { if (e.key === 'Escape' && more.current?.open) more.current.open = false; };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, []);
  const file = useRef();
  const [cols, setCols] = useState(() => {
    try { const c = JSON.parse(localStorage.getItem(KEY)); if (c) return { order: [...c.order.filter((k) => ORDER.includes(k)), ...ORDER.filter((k) => !c.order.includes(k))], hidden: c.hidden }; } catch { /* default */ }
    return { order: ORDER, hidden: START_HIDDEN };
  });
  const saveCols = (c) => { setCols(c); try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* ignore */ } };

  // The server filters and pages (lazy loading): only the rows on screen are fetched.
  const [tick, setTick] = useState(0);
  const load = async () => setTick((n) => n + 1);
  const filter = () => new URLSearchParams(Object.entries({ search, status, type, ...(sel.kind === 'all' ? { project_id: st.projectId } : sel.kind === 'app' ? { application_id: sel.id } : sel.kind === 'mod' ? { module_id: sel.id } : {}) }).filter(([, v]) => v)).toString();
  useEffect(() => {
    const h = setTimeout(run(async () => setData(await api(`/test-cases?${filter()}&page=${pg.page}&pageSize=${pg.size}`))), 200);
    return () => clearTimeout(h);
  }, [search, status, type, sel, pg, tick, st.projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run(async () => setCounts(await api('/test-cases/counts')))(); }, [tick]);
  useEffect(() => { setPg((p) => ({ ...p, page: 1 })); }, [search, status, type, sel]);
  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const selectMatching = run(async () => { const { ids } = await api(`/test-cases/ids?${filter()}`); setPicked((s) => new Set([...s, ...ids])); });
  const COLS = {
    id: ['col.id', (c) => <span className="whitespace-nowrap font-mono text-xs font-medium text-brand-600">{c.tc_code}</span>],
    application: ['tc.application', (c) => <span className="text-slate-500">{c.application}</span>],
    module: ['tc.module', (c) => <span className="text-slate-500">{st.pathOf(c.module_id)[0] || ''}</span>],
    submodule: ['tc.submodule', (c) => st.pathOf(c.module_id).slice(1).join(' › ')],
    type: ['tc.type', (c) => <span className="text-slate-600">{c.type || ''}</span>],
    description: ['tc.description', (c) => <div className="line-clamp-3 whitespace-pre-line font-medium">{c.description}</div>],
    steps: ['col.steps', (c) => c.steps.length || ''],
    expected: ['col.expected', (c) => <div className="line-clamp-3 whitespace-pre-line">{c.expected_result}</div>],
    status: ['tc.status', (c) => <Badge value={c.status} />],
    atta: ['col.atta', (c) => c.attachment_count || ''],
    updated: ['col.updated', (c) => new Date(c.updated_at).toLocaleDateString()],
  };
  // The Sub module column only appears once a module is selected in the tree.
  const shown = cols.order.filter((k) => !cols.hidden.includes(k) && (k !== 'submodule' || sel.kind === 'mod'));
  const move = (from, to) => {
    if (!from || from === to) return;
    const o = cols.order.filter((k) => k !== from);
    o.splice(o.indexOf(to), 0, from);
    saveCols({ ...cols, order: o });
  };

  const rows = data.rows;
  const countFor = (s) => {
    if (s.kind === 'all') return counts.filter((c) => st.appsOf(st.projectId).some((a) => a.id === c.application_id)).reduce((n, c) => n + c.n, 0);
    if (s.kind === 'app') return counts.filter((c) => c.application_id === s.id).reduce((n, c) => n + c.n, 0);
    const ids = st.descendants(s.id);
    return counts.filter((c) => ids.has(c.module_id)).reduce((n, c) => n + c.n, 0);
  };
  const base = () => emptyCase({ application_id: sel.kind === 'app' ? sel.id : sel.kind === 'mod' ? st.byId[sel.id]?.application_id : null, module_id: sel.kind === 'mod' ? sel.id : null });

  const saveRow = run(async (again) => {
    if (!row.description.trim()) return notify(t('tc.descRequired'));
    if (!row.application_id) return notify(t('tc.appRequired'));
    await saveCase(row);
    setRow(again ? emptyCase({ application_id: row.application_id, module_id: row.module_id }) : null);
    await load();
  });
  const remove = run(async (c) => {
    if (!(await confirmDialog(t('tc.confirmDelete', { code: c.tc_code })))) return;
    await api(`/test-cases/${c.id}`, 'DELETE');
    await load();
  });
  const [bulkStatus, setBulkStatus] = useState('');
  const applyStatus = run(async () => {
    const r = await api('/test-cases/bulk-status', 'POST', { ids: [...picked], status: bulkStatus });
    notify(t('bulk.statusDone', { n: r.updated, status: tStatus(bulkStatus) }), 'success');
    setBulkStatus(''); await load();
  });
  const bulkDelete = run(async () => {
    if (!(await confirmDialog(t('bulk.confirm', { n: picked.size })))) return;
    const r = await api('/test-cases/bulk-delete', 'POST', { ids: [...picked] });
    setPicked(new Set());
    notify(t('bulk.done', { n: r.deleted }) + (r.skipped.length ? ' ' + t('bulk.skipped', { n: r.skipped.length }) : ''), r.skipped.length ? 'error' : 'success');
    await load();
  });
  const importFile = run(async (f) => {
    if (!f) return;
    const r = await api('/import', 'POST', f);
    notify(t('tc.imported', { n: r.created }), 'success');
    await Promise.all([load(), st.reload()]);
  });
  const nCols = shown.length + 2;
  const allHere = rows.length > 0 && rows.every((r) => picked.has(r.id));
  const openRow = (c) => setEditing({ ...c, steps: c.steps.map((s) => ({ ...s, _files: [] })), _files: [] });

  return (
    <div className="flex gap-4">
      <SideTree sel={sel} onSelect={setSel} countFor={countFor} onAddCase={(application_id, module_id) => setEditing(emptyCase({ application_id, module_id, _lock: true }))} />
      <div className="min-w-0 flex-1">
        <PageTitle title={<>{t('tc.heading')} <span className="ml-1 text-base font-normal text-slate-400">{data.total}</span></>}>
          <button className="btn" onClick={run(() => download('/export.xlsx', 'test-cases.xlsx'))}>{t('tc.export')}</button>
          <details className="relative" ref={more}>
            <summary className="btn list-none">{t('tc.more')} ▾</summary>
            <div className="card absolute right-0 z-10 mt-1 w-60 space-y-2 !p-3 shadow-lg">
              {can('tc.write') && <div className="flex flex-col gap-1">
                <button className="btn text-left" onClick={run(() => download('/export.xlsx?template=1', 'test-case-template.xlsx'))}>{t('tc.template')}</button>
                <button className="btn text-left" onClick={() => file.current.click()}>{t('tc.import')}</button>
                <button className="btn text-left" onClick={() => { setRow(base()); more.current.open = false; }}>{t('tc.addRow')}</button>
                <input ref={file} type="file" accept=".xlsx" hidden onChange={(e) => { importFile(e.target.files[0]); e.target.value = ''; }} />
              </div>}
              <div className="border-t pt-2"><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('tc.columns')}</div>
              {cols.order.map((k) => (
                <label key={k} className="flex items-center gap-2 py-0.5 text-sm">
                  <input type="checkbox" checked={!cols.hidden.includes(k)} onChange={() => saveCols({ ...cols, hidden: cols.hidden.includes(k) ? cols.hidden.filter((h) => h !== k) : [...cols.hidden, k] })} />
                  {k === 'atta' ? <span title={t('col.attaTitle')}><Icon name="paperclip" size={15} className="inline" /><span className="sr-only">{t('col.attaTitle')}</span></span> : t(COLS[k][0])}{k === 'submodule' && <span className="text-xs text-slate-400">{t('tc.subHint')}</span>}
                </label>
              ))}
              <p className="mt-1 text-xs text-slate-400">{t('tc.dragHint')}</p>
              <button className="text-xs text-brand-600" onClick={() => saveCols({ order: ORDER, hidden: START_HIDDEN })}>{t('tc.resetColumns')}</button></div>
            </div>
          </details>
          {can('tc.write') && <button className="btn-primary" onClick={() => setEditing(base())}>{t('tc.addPopup')}</button>}
        </PageTitle>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input className="input !w-56" placeholder={t('common.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input !w-36" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('tc.allStatuses')}</option>{review.map((s) => <option key={s.name} value={s.name}>{tStatus(s.name)}</option>)}
          </select>
          <select className="input !w-36" aria-label={t('tc.type')} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{t('tc.allTypes')}</option>{types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="none">{t('tc.noType')}</option></select>
          <button className="btn" disabled={!data.total} onClick={selectMatching} title={!data.total ? t('tc.none') : undefined}>{t('pick.selectAll', { n: data.total })}</button>
        </div>
        {picked.size > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-brand-600/30 bg-brand-50 px-3 py-2 text-sm">
            <span className="mr-auto font-medium">{t('pick.selected', { n: picked.size })}</span>
            {can('tc.write') && <button className="btn" onClick={() => setDlg('suite')}>{t('tc.createSuite')}</button>}
            {can('sprint.write') && <button className="btn-primary" onClick={() => setDlg('run')}>{t('tc.createRun')}</button>}
            {(can('tc.write') || can('tc.review')) && <span className="flex items-center gap-1">
              <select className="input !w-36" aria-label={t('bulk.status')} value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                <option value="">{t('bulk.status')}</option>{review.map((x) => <option key={x.name} value={x.name} disabled={x.name === 'Reviewed' && !can('tc.review')} title={x.name === 'Reviewed' && !can('tc.review') ? t('hint.needReviewer') : undefined}>{tStatus(x.name)}</option>)}</select>
              <button className="btn" disabled={!bulkStatus} title={!bulkStatus ? t('bulk.pickStatus') : undefined} onClick={applyStatus}>{t('bulk.apply')}</button></span>}
            {(getSession()?.roles || []).includes('admin') && can('tc.delete') && <button className="btn text-red-700" onClick={bulkDelete}>{t('bulk.delete', { n: picked.size })}</button>}
            <button className="btn" onClick={() => setPicked(new Set())}>{t('pick.clear')}</button>
          </div>)}

        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full min-w-[800px]">
            <thead className="border-b">
              <tr>
                <th className="th w-9"><input type="checkbox" aria-label={t('pick.page')} checked={allHere} onChange={() => setPicked((s) => { const n = new Set(s); rows.forEach((r) => (allHere ? n.delete(r.id) : n.add(r.id))); return n; })} /></th>
                {shown.map((k) => (
                  <th key={k} className="th cursor-grab select-none" draggable
                    title={k === 'atta' ? t('col.attaTitle') : t('tc.dragTitle')} onDragStart={() => setDrag(k)} onDragOver={(e) => e.preventDefault()} onDrop={() => { move(drag, k); setDrag(null); }}>{k === 'atta' ? <span title={t('col.attaTitle')}><Icon name="paperclip" size={15} className="inline" /><span className="sr-only">{t('col.attaTitle')}</span></span> : t(COLS[k][0])}</th>
                ))}
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {row && (
                <tr className="bg-brand-50"><td className="td" colSpan={nCols}>
                  <div className="flex flex-wrap items-start gap-2">
                    <textarea className="input !w-72" rows="2" aria-label={t('tc.newDescription')} placeholder={`${t('tc.description')} *`} value={row.description} onChange={(e) => setRow({ ...row, description: e.target.value })} />
                    <ModuleSelect className="!w-96" value={row} onChange={(v) => setRow({ ...row, ...v })} />
                    <select className="input !w-32" aria-label={t('tc.newStatus')} value={row.status} onChange={(e) => setRow({ ...row, status: e.target.value })}>{review.map((s) => <option key={s.name} value={s.name}>{tStatus(s.name)}</option>)}</select>
                    <button className="btn" onClick={() => setRowSteps(true)}>{t('tc.stepsAndFiles', { steps: row.steps.length, files: row._files.length })}</button>
                    <button className="btn-primary" onClick={() => saveRow(false)}>{t('common.save')}</button>
                    <button className="btn whitespace-nowrap" onClick={() => saveRow(true)}>{t('common.saveAndAdd')}</button>
                    <button className="btn" onClick={() => setRow(null)}>{t('common.cancel')}</button>
                  </div>
                </td></tr>
              )}
              {rows.map((c) => (
                <tr key={c.id} onDoubleClick={(e) => { if (!e.target.closest('button,a,input,select')) openRow(c); }} title={t('tc.dblHint')} className={`group ${c.status === 'Obsolete' ? 'text-slate-400' : ''}`}>
                  <td className="td w-9"><input type="checkbox" aria-label={c.tc_code} checked={picked.has(c.id)} onChange={() => toggle(c.id)} /></td>
                  {shown.map((k) => <td key={k} className="td">{COLS[k][1](c)}</td>)}
                  <td className="td whitespace-nowrap text-right">
                    <button className="btn !px-2.5 !py-1 text-brand-600" onClick={() => openRow(c)}>{can('tc.write') ? t('common.edit') : t('common.view')}</button>
                    {can('tc.delete') && <BinButton className="opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100" label={t('common.delete')} onClick={() => remove(c)} />}
                  </td>
                </tr>
              ))}
              {!rows.length && !row && <tr><td className="td text-slate-500" colSpan={nCols}>{t('tc.none')}</td></tr>}
            </tbody>
          </table>
          <Pagination page={pg.page} pageSize={pg.size} total={data.total} onPage={(page) => setPg({ ...pg, page })} onPageSize={(size) => setPg({ page: 1, size })} />
        </div>
      </div>

      {dlg === 'suite' && <SuiteModal initialCases={[...picked]} onClose={() => setDlg(null)} onSaved={() => { setPicked(new Set()); notify(t('suite.created'), 'success'); }} />}
      {dlg === 'run' && <NewRunModal initialCases={[...picked]} onClose={() => setDlg(null)} onCreated={() => { setDlg(null); setPicked(new Set()); location.hash = '#execution'; }} />}
      {editing && (
        <Modal title={editing.id ? t(can('tc.write') ? 'tc.edit' : 'tc.viewTitle', { code: editing.tc_code }) : t('tc.new')} onClose={() => setEditing(null)} size="max-w-5xl" tall>
          <TestCaseForm initial={editing} onSaved={load} onClose={() => setEditing(null)} />
        </Modal>
      )}
      {rowSteps && row && (
        <Modal title={t('tc.rowStepsTitle')} onClose={() => setRowSteps(false)} size="max-w-3xl">
          <StepsEditor steps={row.steps} onChange={(steps) => setRow({ ...row, steps })} />
          <div className="mt-3"><div className="mb-1 text-sm font-medium">{t('form.overallFiles')}</div>
            <PendingFiles files={row._files} onChange={(_files) => setRow({ ...row, _files })} /></div>
          <p className="mt-3 text-xs text-slate-500">{t('tc.rowStepsNote')}</p>
          <button className="btn-primary mt-2" onClick={() => setRowSteps(false)}>{t('common.done')}</button>
        </Modal>
      )}
    </div>
  );
}
