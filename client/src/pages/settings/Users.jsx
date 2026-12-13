import { useEffect, useState } from 'react';
import { api, getSession, run } from '../../api.js';
import { Field, Modal, Notice, PageTitle, Panel, Switch } from '../../components/ui.jsx';
import { useConfig } from '../../config.jsx';
import { t } from '../../i18n/index.js';
import { usePaged } from '../../components/Pagination.jsx';

const BLANK = { userid: '', display_name: '', email: '', role_name: '', auth_type: 'local', password: '' };

export default function Users() {
  const cfg = useConfig();
  const me = getSession()?.userid;
  const [users, setUsers] = useState([]);
  const [nu, setNu] = useState(BLANK);
  const [reset, setReset] = useState(null);
  const [pw, setPw] = useState('');
  const paged = usePaged(users);
  const load = run(async () => setUsers(await api('/admin/users')));
  useEffect(() => { load(); }, []);
  const update = run(async (u, patch) => { await api(`/admin/users/${u.userid}`, 'PUT', { role_name: u.role_name, active: !!u.active, display_name: u.display_name, email: u.email, ...patch }); await load(); });
  const add = run(async () => { await api('/admin/users', 'POST', nu); setNu(BLANK); await load(); });
  const doReset = run(async () => { await update(reset, { password: pw }); setReset(null); setPw(''); });
  const set = (k) => (e) => setNu({ ...nu, [k]: e.target.value });
  const why = !nu.userid.trim() ? t('hint.userid') : !nu.role_name ? t('hint.userRole') : nu.auth_type === 'local' && nu.password.length < 8 ? t('hint.pwShort') : undefined;
  return (
    <>
      <PageTitle icon="users" title={t('set.section.users')} subtitle={t('users.sub')} />
      <Panel title={t('set.addUser')} className="mb-4 max-w-4xl">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('login.userid')}><input className="input" value={nu.userid} onChange={set('userid')} /></Field>
          <Field label={t('users.name')}><input className="input" value={nu.display_name} onChange={set('display_name')} /></Field>
          <Field label={t('users.email')}><input className="input" value={nu.email} onChange={set('email')} /></Field>
          <Field label={t('login.role')}><select className="input" value={nu.role_name} onChange={set('role_name')}>
            <option value="">{t('login.choose')}</option>{cfg.roles.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}</select></Field>
          <Field label={t('users.type')}><select className="input" value={nu.auth_type} onChange={set('auth_type')}>
            <option value="local">{t('users.local')}</option>{cfg.ldap_enabled && <option value="ldap">{t('users.ldap')}</option>}</select></Field>
          {nu.auth_type === 'local' && <Field label={t('users.tempPw')} hint={t('users.tempPwHint')}><input className="input" type="password" autoComplete="new-password" value={nu.password} onChange={set('password')} /></Field>}
        </div>
        <button className="btn-primary mt-3" disabled={!!why} title={why} onClick={add}>{t('set.addUser')}</button>
      </Panel>
      <Panel className="max-w-5xl overflow-x-auto !p-0"><table className="w-full">
        <thead className="border-b"><tr>{['login.userid', 'users.name', 'users.type', 'login.role', 'set.active', 'set.lastLogin', ''].map((h) => <th key={h} className="th">{h && t(h)}</th>)}</tr></thead>
        <tbody className="divide-y">{paged.rows.map((u) => {
          const self = u.userid === me;
          return (
            <tr key={u.userid}>
              <td className="td font-mono">{u.userid}</td>
              <td className="td">{u.display_name}<div className="hint">{u.email}</div></td>
              <td className="td">{u.auth_type === 'ldap' ? t('users.ldapShort') : t('users.localShort')}{!!u.must_change && <div className="hint">{t('users.mustChange')}</div>}</td>
              <td className="td"><select className="input !w-40" disabled={self} title={self ? t('hint.selfLock') : undefined} value={u.role_name} onChange={(e) => update(u, { role_name: e.target.value })}>{cfg.roles.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}</select></td>
              <td className="td"><Switch checked={!!u.active} disabled={self} title={self ? t('hint.selfLock') : t('set.activeHint')} onChange={(v) => update(u, { active: v })} /></td>
              <td className="td">{u.last_login ? new Date(u.last_login).toLocaleString() : ''}</td>
              <td className="td text-right">{u.auth_type === 'local' ? <button className="btn" onClick={() => setReset(u)}>{t('users.reset')}</button> : <span className="hint" title={t('hint.ldapPw')}>{t('users.ldapShort')}</span>}</td>
            </tr>);
        })}</tbody></table>{paged.bar}</Panel>
      {reset && (
        <Modal title={t('users.resetTitle', { user: reset.userid })} onClose={() => { setReset(null); setPw(''); }} size="max-w-md">
          <div className="space-y-3"><Notice>{t('users.resetNote')}</Notice>
            <Field label={t('users.tempPw')}><input className="input" type="password" autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <button className="btn-primary" disabled={pw.length < 8} title={pw.length < 8 ? t('hint.pwShort') : undefined} onClick={doReset}>{t('users.reset')}</button></div>
        </Modal>)}
    </>
  );
}
