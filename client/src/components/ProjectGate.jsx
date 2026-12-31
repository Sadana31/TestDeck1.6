import { t } from '../i18n/index.js';
import { useStructure } from '../structure.jsx';

// Several projects: a person picks one before working (and can change it at the top of the page).
export function ProjectSwitch() {
  const st = useStructure();
  if (st.projects.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-sm"><span className="text-slate-500">{t('proj.current')}</span>
      <select className="input !w-auto" value={st.projectId || ''} onChange={(e) => st.setProjectId(Number(e.target.value))}>
        {!st.projectId && <option value="">{t('proj.choose')}</option>}
        {st.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
  );
}

export function ProjectGate({ children, onSettings }) {
  const st = useStructure();
  if (!st.loaded) return <p className="text-slate-500">{t('common.loading')}</p>;
  if (st.projectId || onSettings) return children;
  return (
    <div className="mx-auto mt-10 max-w-md rounded-lg border bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold">{t('proj.choose')}</h1>
      <p className="hint mb-4 mt-1">{t('proj.chooseSub')}</p>
      <ul className="space-y-2">{st.projects.map((p) => (
        <li key={p.id}><button className="btn w-full justify-between text-left" onClick={() => st.setProjectId(p.id)}><span>{p.name}</span><span className="font-mono text-xs text-slate-500">{p.code}</span></button></li>))}</ul>
    </div>
  );
}
