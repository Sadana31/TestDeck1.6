import { useEffect, useState } from 'react';
import { api, run } from '../api.js';
import { useConfig } from '../config.jsx';
import { t, tStatus } from '../i18n/index.js';
import { useLookups } from '../lookups.js';
import { useStructure } from '../structure.jsx';
import { Badge } from './ui.jsx';
import Pagination from './Pagination.jsx';

// Filterable, paged list of test cases with check boxes. selected is a Set of ids kept across pages and filters.
// "Select all matching" takes every id that fits the filters (not only the visible page).
export default function TestCasePicker({ selected, onChange, height = 'max-h-80', reviewedOnly = false }) {
  const st = useStructure();
  const { review } = useConfig();
  const { types } = useLookups();
  const [f, setF] = useState({ search: '', type: '', status: reviewedOnly ? 'Reviewed' : '', application_id: '', module_id: '' });
  const [pg, setPg] = useState({ page: 1, size: 10 });
  const [data, setData] = useState({ rows: [], total: 0 });
  const qs = (extra = {}) => new URLSearchParams(Object.entries({ ...f, ...extra }).filter(([, v]) => v !== '' && v != null)).toString();

  useEffect(() => {
    const h = setTimeout(run(async () => setData(await api(`/test-cases/lite?${qs({ page: pg.page, pageSize: pg.size })}`))), 200);
    return () => clearTimeout(h);
  }, [f, pg]); // eslint-disable-line react-hooks/exhaustive-deps
  const setFilter = (k, v) => { setF((o) => ({ ...o, [k]: v, ...(k === 'application_id' ? { module_id: '' } : {}) })); setPg((p) => ({ ...p, page: 1 })); };
  const toggle = (id) => { const s = new Set(selected); s.has(id) ? s.delete(id) : s.add(id); onChange(s); };
  const selectAll = run(async () => { const { ids } = await api(`/test-cases/ids?${qs()}`); onChange(new Set([...selected, ...ids])); });
  const modules = f.application_id ? st.modules.filter((m) => m.application_id === Number(f.application_id)) : [];
  const allHere = data.rows.length > 0 && data.rows.every((r) => selected.has(r.id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <input className="input !w-48" placeholder={t('common.search')} value={f.search} onChange={(e) => setFilter('search', e.target.value)} />
        <select className="input !w-36" aria-label={t('tc.type')} value={f.type} onChange={(e) => setFilter('type', e.target.value)}>
          <option value="">{t('tc.allTypes')}</option>{types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        {!reviewedOnly && <select className="input !w-36" aria-label={t('tc.status')} value={f.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">{t('tc.allStatuses')}</option>{review.map((s) => <option key={s.name} value={s.name}>{tStatus(s.name)}</option>)}</select>}
        <select className="input !w-40" aria-label={t('tc.application')} value={f.application_id} onChange={(e) => setFilter('application_id', e.target.value)}>
          <option value="">{t('ms.application')}</option>{st.applications.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <select className="input !w-48" aria-label={t('tc.module')} value={f.module_id} disabled={!f.application_id} title={!f.application_id ? t('hint.pickApp') : undefined} onChange={(e) => setFilter('module_id', e.target.value)}>
          <option value="">{t('ms.noModule')}</option>{modules.map((m) => <option key={m.id} value={m.id}>{st.pathOf(m.id).join(' › ')}</option>)}</select>
      </div>
      {reviewedOnly && <p className="hint">{t('suite.reviewedOnly')}</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button className="btn" type="button" disabled={!data.total} onClick={selectAll}>{t('pick.selectAll', { n: data.total })}</button>
        <button className="btn" type="button" disabled={!selected.size} onClick={() => onChange(new Set())}>{t('pick.clear')}</button>
        <span className="text-slate-500">{t('pick.selected', { n: selected.size })}</span>
      </div>
      <div className={`overflow-auto rounded-lg border ${height}`}>
        <table className="w-full">
          <thead className="sticky top-0 border-b"><tr>
            <th className="th w-9"><input type="checkbox" aria-label={t('pick.page')} checked={allHere} onChange={() => { const s = new Set(selected); data.rows.forEach((r) => (allHere ? s.delete(r.id) : s.add(r.id))); onChange(s); }} /></th>
            <th className="th">{t('col.id')}</th><th className="th">{t('tc.description')}</th><th className="th">{t('tc.type')}</th><th className="th">{t('tc.status')}</th></tr></thead>
          <tbody className="divide-y">
            {data.rows.map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => toggle(r.id)}>
                <td className="td"><input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} onClick={(e) => e.stopPropagation()} aria-label={r.tc_code} /></td>
                <td className="td whitespace-nowrap font-mono text-xs text-brand-600">{r.tc_code}</td>
                <td className="td"><div className="line-clamp-2">{r.description}</div><div className="text-xs text-slate-400">{r.application}</div></td>
                <td className="td text-slate-500">{r.type || ''}</td>
                <td className="td"><Badge value={r.status} /></td>
              </tr>))}
            {!data.rows.length && <tr><td className="td text-slate-500" colSpan="5">{t('tc.none')}</td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination page={pg.page} pageSize={pg.size} total={data.total} onPage={(page) => setPg({ ...pg, page })} onPageSize={(size) => setPg({ page: 1, size })} />
    </div>
  );
}
