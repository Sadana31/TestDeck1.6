import { useMemo, useState } from 'react';
import { t } from '../i18n/index.js';
import { LEVEL_COLOR, useStructure } from '../structure.jsx';

// Checkbox tree: application > module > sub module > test case. A parent selects everything below it.
// Obsolete test cases are shown but cannot be selected.
export default function CheckTree({ cases, selected, onChange }) {
  const st = useStructure();
  const [closed, setClosed] = useState(new Set());
  const [q, setQ] = useState('');

  const tree = useMemo(() => {
    const leaf = (c) => ({ key: 't' + c.id, label: `${c.tc_code} ${c.description.split('\n')[0]}`, ids: c.status === 'Obsolete' ? [] : [c.id], obsolete: c.status === 'Obsolete' });
    const node = (key, label, level, kids) => ({ key, label, level, children: kids, ids: kids.flatMap((k) => k.ids) });
    const mod = (appId, m, level) => node('m' + m.id, m.name, level, [
      ...st.kids(appId, m.id).map((s) => mod(appId, s, 'sub')),
      ...cases.filter((c) => c.module_id === m.id).map(leaf)]);
    return st.applications.map((a) => node('a' + a.id, a.name, 'app', [
      ...st.kids(a.id, null).map((m) => mod(a.id, m, 'mod')),
      ...cases.filter((c) => c.application_id === a.id && !c.module_id).map(leaf)]));
  }, [st.applications, st.modules, cases]);

  const match = (n) => !q || n.label.toLowerCase().includes(q.toLowerCase()) || (n.children || []).some(match);
  const toggle = (n, on) => { const s = new Set(selected); n.ids.forEach((id) => (on ? s.add(id) : s.delete(id))); onChange(s); };
  const flip = (k) => setClosed((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  const render = (n, depth) => {
    if (!match(n)) return null;
    const count = n.ids.filter((id) => selected.has(id)).length;
    const all = n.ids.length > 0 && count === n.ids.length;
    const why = n.obsolete ? t('hint.obsolete') : !n.ids.length ? t('hint.nothingToPick') : undefined;
    return (
      <div key={n.key}>
        <label className={`flex items-center gap-1 rounded px-1 py-0.5 text-sm hover:bg-slate-100 ${n.obsolete ? 'opacity-50' : ''}`} style={{ paddingLeft: depth * 16 + 4 }} title={why}>
          <span className="w-4 text-slate-500" onClick={(e) => { if (n.children) { e.preventDefault(); flip(n.key); } }}>{n.children ? (closed.has(n.key) ? '▸' : '▾') : ''}</span>
          <input type="checkbox" checked={all} disabled={!n.ids.length} title={why} ref={(el) => el && (el.indeterminate = count > 0 && !all)} onChange={(e) => toggle(n, e.target.checked)} />
          <span className={`truncate ${n.level ? LEVEL_COLOR[n.level] : ''} ${n.obsolete ? 'line-through' : ''}`}>{n.label}</span>
          {n.children && <span className="ml-auto text-xs text-slate-400">{count}/{n.ids.length}</span>}
        </label>
        {n.children && !closed.has(n.key) && n.children.map((c) => render(c, depth + 1))}
      </div>
    );
  };
  return (
    <div>
      <input className="input mb-2" placeholder={t('ct.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-[60vh] overflow-y-auto rounded border p-1">{tree.map((n) => render(n, 0))}
        {!tree.length && <p className="p-2 text-sm text-slate-500">{t('ct.noApps')}</p>}</div>
    </div>
  );
}
