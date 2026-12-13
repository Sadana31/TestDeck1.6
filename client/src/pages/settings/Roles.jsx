import { useEffect, useState } from 'react';
import { confirmDialog } from '../../dialogs.js';
import { api, run } from '../../api.js';
import { Field, PageTitle, Panel } from '../../components/ui.jsx';
import { useConfig } from '../../config.jsx';
import { t } from '../../i18n/index.js';

const LANDING = ['dashboard', 'test-cases', 'execution'];
const NEW = '__new__';
const BLANK = { name: '', label: '', landing_page: 'execution', perms: [] };

function PermBoxes({ perms, value, onToggle, locked }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">{perms.map((p) => (
      <label key={p.code} className="flex items-center gap-2 text-sm" title={locked ? t('hint.adminLocked') : undefined}>
        <input type="checkbox" disabled={locked} checked={locked || value.includes(p.code)} onChange={() => onToggle(p.code)} />{t(`perm.${p.code}`)}</label>))}</div>
  );
}
const flip = (list, code) => (list.includes(code) ? list.filter((x) => x !== code) : [...list, code]);
const landingSelect = (v, on) => (
  <select className="input" value={v} onChange={(e) => on(e.target.value)}>{LANDING.map((l) => <option key={l} value={l}>{t(`nav.${l}`)}</option>)}</select>
);

function RoleEditor({ role, perms, onSaved, onDeleted }) {
  const [r, setR] = useState(role);
  const locked = role.name === 'admin';
  const save = run(async () => { await api(`/admin/roles/${role.name}`, 'PUT', r); await onSaved(); });
  const remove = run(async () => { if (await confirmDialog(t('set.confirmRole', { name: role.label }))) { await api(`/admin/roles/${role.name}`, 'DELETE'); await onDeleted(); } });
  return (
    <Panel className="max-w-2xl space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('set.roleLabel')}><input className="input" value={r.label} onChange={(e) => setR({ ...r, label: e.target.value })} /></Field>
        <Field label={t('set.landing')}>{landingSelect(r.landing_page, (v) => setR({ ...r, landing_page: v }))}</Field>
      </div>
      <PermBoxes perms={perms} value={r.perms} locked={locked} onToggle={(c) => setR({ ...r, perms: flip(r.perms, c) })} />
      <div className="flex items-center gap-2">
        <button className="btn-primary" onClick={save}>{t('common.save')}</button>
        {!role.is_system && <button className="btn text-red-600" onClick={remove}>{t('common.delete')}</button>}
        {role.is_system && <span className="hint" title={t('hint.systemRole')}>{t('set.builtIn')}</span>}
      </div>
    </Panel>
  );
}

export default function Roles({ reloadConfig }) {
  useConfig();
  const [roles, setRoles] = useState([]);
  const [perms, setPerms] = useState([]);
  const [pick, setPick] = useState('admin');
  const [nr, setNr] = useState(BLANK);
  const load = run(async () => { setRoles(await api('/admin/roles')); setPerms(await api('/admin/permissions')); await reloadConfig(); });
  useEffect(() => { load(); }, []);
  const add = run(async () => { await api('/admin/roles', 'POST', nr); const name = nr.name; setNr(BLANK); await load(); setPick(name); });
  const why = !/^[A-Za-z0-9_]{1,40}$/.test(nr.name) ? t('hint.roleName') : !nr.label.trim() ? t('hint.roleLabel') : undefined;
  const role = roles.find((r) => r.name === pick);
  return (
    <>
      <PageTitle icon="key" title={t('set.section.roles')} subtitle={t('roles.sub')} />
      <Field label={t('roles.choose')} className="mb-4 max-w-sm">
        <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
          {roles.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}<option value={NEW}>{t('roles.addNew')}</option></select></Field>
      {pick === NEW ? (
        <Panel title={t('set.newRole')} className="max-w-2xl space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('set.roleKey')}><input className="input" value={nr.name} onChange={(e) => setNr({ ...nr, name: e.target.value })} /></Field>
            <Field label={t('set.roleLabel')}><input className="input" value={nr.label} onChange={(e) => setNr({ ...nr, label: e.target.value })} /></Field>
            <Field label={t('set.landing')}>{landingSelect(nr.landing_page, (v) => setNr({ ...nr, landing_page: v }))}</Field>
          </div>
          <PermBoxes perms={perms} value={nr.perms} onToggle={(c) => setNr({ ...nr, perms: flip(nr.perms, c) })} />
          <button className="btn-primary" disabled={!!why} title={why} onClick={add}>{t('set.addRole')}</button>
        </Panel>
      ) : role && <RoleEditor key={role.name + role.label} role={role} perms={perms} onSaved={load} onDeleted={async () => { setPick('admin'); await load(); }} />}
    </>
  );
}
