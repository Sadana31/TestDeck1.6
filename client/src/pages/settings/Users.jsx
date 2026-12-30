import { useEffect, useState } from 'react';
import { api, getSession, run } from '../../api.js';
import { Field, Modal, Notice, PageTitle, Panel, Switch } from '../../components/ui.jsx';
import MultiSelect from '../../components/MultiSelect.jsx';
import { useStructure } from '../../structure.jsx';
import { useConfig } from '../../config.jsx';
import { t } from '../../i18n/index.js';
import { usePaged } from '../../components/Pagination.jsx';

const BLANK = { userid: '', display_name: '', email: '', role_names: [], auth_type: 'local', password: '', active: true, access_mode: 'all', project_ids: [], app_ids: [] };

// Add or edit one user: several roles, and which projects / applications they can see.
function UserModal({ user, onClose, onSaved }) {
  const cfg = useConfig();
  const st = useStructure();
  const editing = !!user;
  const [u, setU] = useState(user ? { ...BLANK, ...user, password: '' } : BLANK);
  const set = (k) => (e) => setU({ ...u, [k]: e.target.value });
  const self = user && user.userid === getSession()?.userid;
  const why = !u.userid.trim() ? t('hint.userid') : !u.role_names.length ? t('hint.userRole') : !editing && u.auth_type === 'local' && u.password.length < 8 ? t('hint.pwShort')
    : u.access_mode === 'projects' && !u.project_ids.length ? t('hint.pickProjects') : u.access_mode === 'apps' && !u.app_ids.length ? t('hint.pickApps') : undefined;
  const save = run(async () => {
    await api(editing ? `/admin/users/${user.userid}` : '/admin/users', editing ? 'PUT' : 'POST', u);
    await onSaved(); onClose();
  });
  const MODES = [['all', 'users.accessAll'], ['projects', 'users.accessProjects'], ['apps', 'users.accessApps']];
  return (
    <Modal title={editing ? t('users.editTitle', { user: user.userid }) : t('set.addUser')} onClose={onClose} size="max-w-3xl">
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('login.userid')}><input className="input" disabled={editing} value={u.userid} onChange={set('userid')} /></Field>
          <Field label={t('users.name')}><input className="input" value={u.display_name || ''} onChange={set('display_name')} /></Field>
          <Field label={t('users.email')}><input className="input" value={u.email || ''} onChange={set('email')} /></Field>
          {!editing && <Field label={t('users.type')}><select className="input" value={u.auth_type} onChange={set('auth_type')}>
            <option value="local">{t('users.local')}</option>{cfg.ldap_enabled && <option value="ldap">{t('users.ldap')}</option>}</select></Field>}
          {!editing && u.auth_type === 'local' && <Field label={t('users.tempPw')} hint={t('users.tempPwHint')}><input className="input" type="password" autoComplete="new-password" value={u.password} onChange={set('password')} /></Field>}
          {editing && <Field label={t('set.active')}><Switch checked={!!u.active} disabled={self} title={self ? t('hint.selfLock') : t('set.activeHint')} onChange={(v) => setU({ ...u, active: v })} /></Field>}
        </div>
        <Field label={t('login.role')} hint={t('users.rolesHint')}>
          <MultiSelect ariaLabel={t('login.role')} placeholder={t('users.rolesPlaceholder')} disabled={false} options={cfg.roles.map((r) => ({ value: r.name, label: r.label }))}
            value={u.role_names} onChange={(role_names) => setU({ ...u, role_names })} /></Field>
        <fieldset className="rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">{t('users.access')}</legend>
          <div className="mb-2 flex flex-wrap gap-4 text-sm">
            {MODES.map(([m, key]) => <label key={m} className="flex items-center gap-1.5"><input type="radio" name="access" checked={u.access_mode === m} onChange={() => setU({ ...u, access_mode: m })} />{t(key)}</label>)}
          </div>
          {u.access_mode === 'projects' && <MultiSelect ariaLabel={t('users.accessProjects')} placeholder={t('users.projectsPlaceholder')} options={st.projects.map((p) => ({ value: p.id, label: p.name }))} value={u.project_ids} onChange={(project_ids) => setU({ ...u, project_ids })} />}
          {u.access_mode === 'apps' && <MultiSelect ariaLabel={t('users.accessApps')} placeholder={t('users.appsPlaceholder')} options={st.applications.map((a) => ({ value: a.id, label: `${st.projects.find((p) => p.id === a.project_id)?.name || ''} / ${a.name}` }))} value={u.app_ids} onChange={(app_ids) => setU({ ...u, app_ids })} />}
          {u.access_mode === 'all' && <p className="hint">{t('users.accessAllNote')}</p>}
        </fieldset>
        <div className="flex justify-end gap-2 pt-1">
          <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn-primary" disabled={!!why} title={why} onClick={save}>{t('common.save')}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function Users() {
  const cfg = useConfig();
  const [users, setUsers] = useState([]);
  const [edit, setEdit] = useState(null); // {} = new user, or a user
  const [reset, setReset] = useState(null);
  const [pw, setPw] = useState('');
  const paged = usePaged(users);
  const load = run(async () => setUsers(await api('/admin/users')));
  useEffect(() => { load(); }, []);
  const doReset = run(async () => {
    await api(`/admin/users/${reset.userid}`, 'PUT', { ...reset, active: !!reset.active, password: pw });
    setReset(null); setPw(''); await load();
  });
  const roleName = (n) => cfg.roles.find((r) => r.name === n)?.label || n;
  const accessText = (u) => (u.access_mode === 'projects' ? t('users.nProjects', { n: u.project_ids.length }) : u.access_mode === 'apps' ? t('users.nApps', { n: u.app_ids.length }) : t('users.accessAll'));
  return (
    <>
      <PageTitle icon="users" title={t('set.section.users')} subtitle={t('users.sub')}>
        <button className="btn-primary" onClick={() => setEdit({})}>{t('set.addUser')}</button>
      </PageTitle>
      <Panel className="max-w-6xl overflow-x-auto !p-0"><table className="w-full">
        <thead className="border-b"><tr>{['login.userid', 'users.name', 'users.type', 'login.role', 'users.access', 'set.active', 'set.lastLogin', ''].map((h) => <th key={h} className="th">{h && t(h)}</th>)}</tr></thead>
        <tbody className="divide-y">{paged.rows.map((u) => (
          <tr key={u.userid} onDoubleClick={() => setEdit(u)}>
            <td className="td font-mono">{u.userid}</td>
            <td className="td">{u.display_name}<div className="hint">{u.email}</div></td>
            <td className="td">{u.auth_type === 'ldap' ? t('users.ldapShort') : t('users.localShort')}{!!u.must_change && <div className="hint">{t('users.mustChange')}</div>}</td>
            <td className="td"><div className="flex flex-wrap gap-1">{u.role_names.map((n) => <span key={n} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{roleName(n)}</span>)}</div></td>
            <td className="td text-sm text-slate-600">{accessText(u)}</td>
            <td className="td">{u.active ? t('common.yes') : t('common.no')}</td>
            <td className="td">{u.last_login ? new Date(u.last_login).toLocaleString() : ''}</td>
            <td className="td whitespace-nowrap text-right">
              <button className="btn mr-2" onClick={() => setEdit(u)}>{t('common.edit')}</button>
              {u.auth_type === 'local' ? <button className="btn" onClick={() => setReset(u)}>{t('users.reset')}</button> : <span className="hint" title={t('hint.ldapPw')}>{t('users.ldapShort')}</span>}
            </td>
          </tr>))}</tbody></table>{paged.bar}</Panel>
      {edit && <UserModal user={edit.userid ? edit : null} onClose={() => setEdit(null)} onSaved={load} />}
      {reset && (
        <Modal title={t('users.resetTitle', { user: reset.userid })} onClose={() => { setReset(null); setPw(''); }} size="max-w-md">
          <div className="space-y-3"><Notice>{t('users.resetNote')}</Notice>
            <Field label={t('users.tempPw')}><input className="input" type="password" autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <button className="btn-primary" disabled={pw.length < 8} title={pw.length < 8 ? t('hint.pwShort') : undefined} onClick={doReset}>{t('users.reset')}</button></div>
        </Modal>)}
    </>
  );
}
