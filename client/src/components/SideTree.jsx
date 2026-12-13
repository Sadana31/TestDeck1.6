import { useState } from 'react';
import { api, can, run } from '../api.js';
import { confirmDialog, promptDialog } from '../dialogs.js';
import { t } from '../i18n/index.js';
import { LEVEL_COLOR, useStructure } from '../structure.jsx';

// Permanent, collapsible tree: All > application > module > sub module (to any depth).
export default function SideTree({ sel, onSelect, countFor }) {
  const st = useStructure();
  const [closed, setClosed] = useState(new Set());
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('testdeck.tree') === 'hidden'; } catch { return false; } });
  const toggleHidden = () => { setHidden(!hidden); try { localStorage.setItem('testdeck.tree', hidden ? 'shown' : 'hidden'); } catch { /* ignore */ } };
  const flip = (k) => setClosed((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  const rename = run(async (kind, node) => {
    const name = await promptDialog(t('tree.promptRename'), { value: node.name });
    if (!name || name === node.name) return;
    await api(`/${kind === 'app' ? 'applications' : 'modules'}/${node.id}`, 'PUT', { name });
    await st.reload();
  });
  const remove = run(async (kind, node) => {
    if (!(await confirmDialog(t('tree.confirmDelete', { name: node.name })))) return;
    await api(`/${kind === 'app' ? 'applications' : 'modules'}/${node.id}`, 'DELETE');
    if (sel.kind === kind && sel.id === node.id) onSelect({ kind: 'all' });
    await st.reload();
  });
  const addApp = run(async () => {
    const name = await promptDialog(t('ms.promptApp'));
    if (name) { await api('/applications', 'POST', { name }); await st.reload(); }
  });
  const addSub = run(async (appId, parent) => {
    const name = await promptDialog(parent ? t('tree.promptSub') : t('ms.promptModule'));
    if (name) { await api('/modules', 'POST', { application_id: appId, parent_id: parent, name }); await st.reload(); }
  });

  // Three clearly different levels: application (bold, shaded band), module (medium, guide line), sub module (small, lighter).
  const LOOK = {
    app: 'bg-slate-100 py-1.5 text-sm font-bold uppercase tracking-wide text-slate-800',
    mod: 'py-1 text-sm font-semibold text-teal-700',
    sub: 'py-0.5 text-[13px] font-normal text-amber-700',
  };
  const Row = ({ kind, node, depth, children, hasKids, appId }) => {
    const key = kind + node.id;
    const on = sel.kind === kind && sel.id === node.id;
    const level = kind === 'app' ? 'app' : depth === 1 ? 'mod' : 'sub';
    return (
      <div className={level === 'app' ? 'mt-2' : ''}>
        <div className={`group flex items-center gap-1 rounded-md px-1.5 transition-colors ${LOOK[level]} ${on ? '!bg-brand-100 ring-1 ring-brand-600/40' : level === 'app' ? '' : 'hover:bg-slate-100'}`}>
          <button className="w-4 text-slate-500" aria-label={t('tree.toggle')} onClick={() => flip(key)}>{hasKids ? (closed.has(key) ? '▸' : '▾') : ''}</button>
          <button className="min-w-0 flex-1 truncate text-left" onClick={() => onSelect({ kind, id: node.id })}>{node.name}</button>
          <span className="rounded-full bg-white/70 px-1.5 text-xs font-normal text-slate-500">{countFor({ kind, id: node.id })}</span>
          <span className="hidden gap-1 text-xs font-normal group-hover:flex">
            {can('struct.write') && <button title={t('tree.addSub')} onClick={() => addSub(appId, kind === 'mod' ? node.id : null)}>＋</button>}
            {can('struct.write') && <button title={t('tree.rename')} onClick={() => rename(kind, node)}>✎</button>}
            {can('struct.delete') && <button title={t('tree.delete')} className="text-red-600" onClick={() => remove(kind, node)}>✕</button>}
          </span>
        </div>
        {!closed.has(key) && children && <div className="ml-3.5 border-l-2 border-slate-200 pl-1.5">{children}</div>}
      </div>
    );
  };
  const mods = (appId, parent, depth) => st.kids(appId, parent).map((m) => (
    <Row key={m.id} kind="mod" node={m} depth={depth} appId={appId} hasKids={st.kids(appId, m.id).length > 0}>{mods(appId, m.id, depth + 1)}</Row>
  ));

  if (hidden) return <button className="btn h-fit" title={t('tree.show')} onClick={toggleHidden}>»</button>;
  return (
    <aside className="h-fit w-60 shrink-0 border-r pr-3">
      <div className="mb-1 flex items-center justify-between px-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t('tree.title')}</span>
        <span className="flex gap-1">
          {can('struct.write') && <button className="text-xs text-brand-600" onClick={addApp}>{t('tree.addApp')}</button>}
          <button className="text-xs" title={t('tree.hide')} onClick={toggleHidden}>«</button>
        </span>
      </div>
      <button className={`mb-1 w-full rounded-lg px-2 py-1 text-left text-sm transition-colors ${sel.kind === 'all' ? 'bg-brand-100 font-semibold' : 'hover:bg-slate-100'}`} onClick={() => onSelect({ kind: 'all' })}>
        {t('tree.all')} <span className="float-right text-xs text-slate-400">{countFor({ kind: 'all' })}</span>
      </button>
      {st.applications.map((a) => (
        <Row key={a.id} kind="app" node={a} depth={0} appId={a.id} hasKids={st.kids(a.id, null).length > 0}>{mods(a.id, null, 1)}</Row>
      ))}
    </aside>
  );
}
