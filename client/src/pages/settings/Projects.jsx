import { useState } from 'react';
import { api, run } from '../../api.js';
import { confirmDialog } from '../../dialogs.js';
import EntityModal from '../../components/EntityModal.jsx';
import { BinButton, IconButton, PageTitle, Panel } from '../../components/ui.jsx';
import { t } from '../../i18n/index.js';
import { useStructure } from '../../structure.jsx';

// Add, rename and remove projects (applications are added inside a project in the test case tree).
export default function Projects() {
  const st = useStructure();
  const [modal, setModal] = useState(null);
  const del = run(async (p) => {
    if (!(await confirmDialog(t('tree.confirmDelete', { name: p.name })))) return;
    await api(`/projects/${p.id}`, 'DELETE'); await st.reload();
  });
  return (
    <>
      <PageTitle title={t('proj.title')} subtitle={t('proj.sub')}>
        <button className="btn-primary" onClick={() => setModal({ kind: 'project' })}>{t('proj.add')}</button>
      </PageTitle>
      <Panel>
        <ul className="divide-y">
          {st.projects.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2">
              <span className="font-medium">{p.name}</span><span className="font-mono text-xs text-slate-500">{p.code}</span>
              <span className="mr-auto text-sm text-slate-500">{t('proj.apps', { n: st.appsOf(p.id).length })}</span>
              <IconButton icon="edit" label={t('tree.edit')} onClick={() => setModal({ kind: 'project', item: p })} />
              <BinButton label={t('tree.delete')} onClick={() => del(p)} />
            </li>))}
        </ul>
      </Panel>
      {modal && <EntityModal {...modal} projects={st.projects} onClose={() => setModal(null)} onSaved={() => st.reload()} />}
    </>
  );
}
