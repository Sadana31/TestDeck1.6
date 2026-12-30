import { api, can, run } from '../api.js';
import { promptDialog } from '../dialogs.js';
import { useState } from 'react';
import EntityModal from './EntityModal.jsx';
import { t } from '../i18n/index.js';
import { useStructure } from '../structure.jsx';

// Application + module/sub module pickers. Sub modules show their full path: Module › Sub module.
export default function ModuleSelect({ value, onChange, className = '', readOnly = false }) {
  const st = useStructure();
  const canAdd = can('struct.write') && !readOnly;
  const [addApp, setAddApp] = useState(false);
  const [project, setProject] = useState(st.projectOf(value.application_id)?.id || '');
  const apps = project ? st.appsOf(Number(project)) : st.applications;
  const flat = [];
  const walk = (parent) => st.kids(value.application_id, parent).forEach((m) => { flat.push(m); walk(m.id); });
  if (value.application_id) walk(null);

  const pickApp = run(async (e) => {
    const v = e.target.value;
    if (v !== '__add') return onChange({ application_id: v ? +v : null, module_id: null });
    setAddApp(true);
  });
  const pickModule = run(async (e) => {
    const v = e.target.value;
    if (v !== '__add' && v !== '__sub') return onChange({ ...value, module_id: v ? +v : null });
    const parent = v === '__sub' ? value.module_id : null;
    const name = await promptDialog(parent ? t('ms.promptSub', { parent: st.pathOf(parent).join(' › ') }) : t('ms.promptModule'));
    if (!name) return;
    const m = await api('/modules', 'POST', { application_id: value.application_id, parent_id: parent, name });
    await st.reload();
    onChange({ ...value, module_id: m.id });
  });

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <select className="input !w-auto min-w-36 flex-1" aria-label={t('tree.project')} value={project} disabled={readOnly} onChange={(e) => { setProject(e.target.value); onChange({ application_id: null, module_id: null }); }}>
        <option value="">{t('ms.project')}</option>{st.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <select className="input !w-auto min-w-36 flex-1" aria-label={t('tc.application')} value={value.application_id || ''} onChange={pickApp} disabled={readOnly} title={readOnly ? t('hint.noEdit') : undefined}>
        <option value="">{t('ms.application')}</option>
        {apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        {canAdd && project && <option value="__add">{t('ms.addApp')}</option>}
      </select>
      <select className="input !w-auto min-w-36 flex-1" aria-label={t('tc.module')} value={value.module_id || ''} onChange={pickModule} disabled={readOnly || !value.application_id}
        title={readOnly ? t('hint.noEdit') : !value.application_id ? t('hint.pickApp') : undefined}>
        <option value="">{t('ms.noModule')}</option>
        {flat.map((m) => <option key={m.id} value={m.id}>{st.pathOf(m.id).join(' › ')}</option>)}
        {canAdd && <option value="__add">{t('ms.addModule')}</option>}
        {canAdd && <option value="__sub" disabled={!value.module_id} title={!value.module_id ? t('hint.pickModuleFirst') : undefined}>{t('ms.addSub')}</option>}
      </select>
      {addApp && <EntityModal kind="app" projectId={Number(project)} projects={st.projects} onClose={() => setAddApp(false)} onSaved={async (a) => { await st.reload(); onChange({ application_id: a.id, module_id: null }); }} />}
    </div>
  );
}
