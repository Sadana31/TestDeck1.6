import { useEffect, useState } from 'react';
import { api, run } from '../api.js';
import { t } from '../i18n/index.js';
import Icon from './Icon.jsx';
import { IconButton, Modal } from './ui.jsx';
import Pagination from './Pagination.jsx';

// Pick steps from other test cases (check box per step, one drop-down per test case) and put them in order before importing.
export default function ImportStepsModal({ currentId, onClose, onImport }) {
  const [search, setSearch] = useState('');
  const [pg, setPg] = useState({ page: 1, size: 10 });
  const [data, setData] = useState({ rows: [], total: 0 });
  const [open, setOpen] = useState({});      // test case id -> its steps
  const [chosen, setChosen] = useState([]);  // ordered: { key, action, expected, from }

  useEffect(() => {
    const h = setTimeout(run(async () => setData(await api(`/test-cases/lite?search=${encodeURIComponent(search)}&page=${pg.page}&pageSize=${pg.size}`))), 200);
    return () => clearTimeout(h);
  }, [search, pg]);

  const toggleCase = run(async (c) => {
    if (open[c.id]) return setOpen((o) => { const n = { ...o }; delete n[c.id]; return n; });
    const steps = await api(`/test-cases/${c.id}/steps`);
    setOpen((o) => ({ ...o, [c.id]: steps }));
  });
  const keyOf = (c, s) => `${c.id}:${s.id}`;
  const isOn = (c, s) => chosen.some((x) => x.key === keyOf(c, s));
  const flip = (c, s) => setChosen((l) => (isOn(c, s) ? l.filter((x) => x.key !== keyOf(c, s)) : [...l, { key: keyOf(c, s), action: s.action, expected: s.expected, from: c.tc_code }]));
  const flipAll = (c) => {
    const steps = open[c.id] || [];
    const all = steps.every((s) => isOn(c, s));
    setChosen((l) => (all ? l.filter((x) => !steps.some((s) => x.key === keyOf(c, s))) : [...l, ...steps.filter((s) => !isOn(c, s)).map((s) => ({ key: keyOf(c, s), action: s.action, expected: s.expected, from: c.tc_code }))]));
  };
  const move = (i, d) => setChosen((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });

  return (
    <Modal title={t('imp.title')} onClose={onClose} size="max-w-5xl">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <input className="input mb-2" placeholder={t('common.search')} value={search} onChange={(e) => { setSearch(e.target.value); setPg({ ...pg, page: 1 }); }} />
          <div className="max-h-[50vh] space-y-1 overflow-y-auto">
            {data.rows.filter((c) => c.id !== currentId).map((c) => (
              <div key={c.id} className="rounded-md border">
                <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-slate-50" onClick={() => toggleCase(c)} aria-expanded={!!open[c.id]}>
                  <Icon name={open[c.id] ? 'up' : 'down'} size={14} />
                  <span className="font-mono text-xs text-brand-600">{c.tc_code}</span><span className="truncate">{c.description.split('\n')[0]}</span>
                </button>
                {open[c.id] && (
                  <div className="space-y-1 border-t bg-slate-50 p-2 text-sm">
                    {!open[c.id].length && <p className="text-slate-500">{t('imp.noSteps')}</p>}
                    {open[c.id].length > 0 && <label className="flex items-center gap-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={open[c.id].every((s) => isOn(c, s))} onChange={() => flipAll(c)} />{t('imp.allSteps')}</label>}
                    {open[c.id].map((s) => (
                      <label key={s.id} className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={isOn(c, s)} onChange={() => flip(c, s)} />
                        <span><b className="font-medium">{s.position}.</b> {s.action || <i className="text-slate-400">{t('imp.empty')}</i>}{s.expected && <span className="block text-xs text-slate-500">→ {s.expected}</span>}</span></label>))}
                  </div>)}
              </div>))}
            {!data.rows.length && <p className="text-sm text-slate-500">{t('tc.none')}</p>}
          </div>
          <Pagination page={pg.page} pageSize={pg.size} total={data.total} onPage={(page) => setPg({ ...pg, page })} onPageSize={(size) => setPg({ page: 1, size })} />
        </div>
        <div className="min-w-0">
          <div className="mb-2 text-sm font-medium">{t('imp.selected', { n: chosen.length })}</div>
          <div className="max-h-[50vh] space-y-1 overflow-y-auto">
            {chosen.map((c, i) => (
              <div key={c.key} className="flex items-start gap-1 rounded-md border bg-white p-2 text-sm">
                <span className="mt-1 w-5 shrink-0 text-center text-xs text-slate-400">{i + 1}</span>
                <span className="min-w-0 flex-1"><span className="block">{c.action || <i className="text-slate-400">{t('imp.empty')}</i>}</span><span className="text-xs text-slate-400">{c.from}</span></span>
                <IconButton icon="up" label={t('imp.moveUp')} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon="down" label={t('imp.moveDown')} disabled={i === chosen.length - 1} onClick={() => move(i, 1)} />
                <IconButton icon="trash" danger label={t('common.remove')} onClick={() => setChosen((l) => l.filter((x) => x.key !== c.key))} />
              </div>))}
            {!chosen.length && <p className="text-sm text-slate-500">{t('imp.none')}</p>}
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
        <button className="btn-primary" disabled={!chosen.length} title={!chosen.length ? t('imp.none') : undefined} onClick={() => { onImport(chosen.map(({ action, expected }) => ({ action, expected, _files: [] }))); onClose(); }}>{t('imp.import', { n: chosen.length })}</button>
      </div>
    </Modal>
  );
}
