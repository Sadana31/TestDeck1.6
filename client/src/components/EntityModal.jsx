import { useState } from 'react';
import { api, run } from '../api.js';
import { t } from '../i18n/index.js';
import { Field, Modal } from './ui.jsx';

const auto = (name) => name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase();

// Add or edit a project / application: a name and a short form (default: first three characters, editable).
export default function EntityModal({ kind, item, projectId, projects = [], onClose, onSaved }) {
  const isApp = kind === 'app';
  const [name, setName] = useState(item?.name || '');
  const [code, setCode] = useState(item ? (item.short_code || item.code || '') : '');
  const [touched, setTouched] = useState(!!item);
  const [project, setProject] = useState(projectId || '');
  const url = isApp ? '/applications' : '/projects';
  const save = run(async () => {
    const body = { name: name.trim(), short_code: code.trim(), ...(isApp && !item ? { project_id: Number(project) } : {}) };
    const r = await api(item ? `${url}/${item.id}` : url, item ? 'PUT' : 'POST', body);
    await onSaved(r); onClose();
  });
  const why = !name.trim() ? t('hint.nameFirst') : isApp && !item && !project ? t('hint.pickProject') : !/^[A-Za-z0-9]{1,10}$/.test(code) ? t('hint.shortForm') : undefined;
  const title = item ? t(isApp ? 'tree.editApp' : 'tree.editProject') : t(isApp ? 'tree.newApp' : 'tree.newProject');
  return (
    <Modal title={title} onClose={onClose} size="max-w-md">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!why) save(); }}>
        {isApp && !item && (
          <Field label={`${t('tree.project')} *`}><select className="input" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">{t('tree.chooseProject')}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>)}
        <Field label={`${t(isApp ? 'tree.appName' : 'tree.projectName')} *`}>
          <input className="input" autoFocus value={name} onChange={(e) => { setName(e.target.value); if (!touched) setCode(auto(e.target.value)); }} /></Field>
        <Field label={`${t('tree.shortForm')} *`} hint={t(isApp ? 'tree.shortHintApp' : 'tree.shortHintProject')}>
          <input className="input !w-32 font-mono uppercase" maxLength={10} value={code} onChange={(e) => { setTouched(true); setCode(e.target.value.toUpperCase()); }} /></Field>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn-primary" disabled={!!why} title={why}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  );
}
