import { useEffect, useState } from 'react';
import { api, run } from '../../api.js';
import { confirmDialog } from '../../dialogs.js';
import { BinButton, PageTitle, Panel, Switch } from '../../components/ui.jsx';
import { t, tStatus } from '../../i18n/index.js';

function List({ kind, title }) {
  const [rows, setRows] = useState([]);
  const [name, setName] = useState('');
  const load = run(async () => setRows(await api(`/admin/lookups/${kind}`)));
  useEffect(() => { load(); }, []);
  const save = run(async (r, patch) => { await api(`/admin/lookups/${kind}/${r.id}`, 'PUT', { ...r, ...patch }); await load(); });
  const add = run(async () => { await api(`/admin/lookups/${kind}`, 'POST', { name }); setName(''); await load(); });
  const del = run(async (r) => { if (await confirmDialog(t('lk.confirm', { name: r.name }))) { await api(`/admin/lookups/${kind}/${r.id}`, 'DELETE'); await load(); } });
  return (
    <Panel title={title} className="space-y-2">
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-2">
          <input className="input" defaultValue={r.name} onBlur={(e) => e.target.value.trim() && e.target.value !== r.name && save(r, { name: e.target.value })} aria-label={r.name} />
          <Switch checked={!!r.active} onChange={(v) => save(r, { active: v })} title={t('lk.activeHint')} />
          <button className="btn text-red-600" title={t('lk.deleteHint')} onClick={() => del(r)}>×</button>
        </div>))}
      <form className="flex gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="input" placeholder={t('lk.new')} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary" disabled={!name.trim()} title={!name.trim() ? t('hint.lkName') : undefined}>{t('lk.add')}</button>
      </form>
    </Panel>
  );
}

function Statuses({ list, title, sub }) {
  const [rows, setRows] = useState([]);
  const [name, setName] = useState('');
  const load = run(async () => setRows(await api(`/admin/${list}`)));
  useEffect(() => { load(); }, []);
  const add = run(async () => { await api(`/admin/${list}`, 'POST', { name }); setName(''); await load(); });
  const del = run(async (r) => { if (await confirmDialog(t('lk.confirm', { name: r.name }))) { await api(`/admin/${list}/${encodeURIComponent(r.name)}`, 'DELETE'); await load(); } });
  return (
    <Panel title={title} subtitle={sub} className="space-y-2">
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-2 text-sm">
          <span className="h-3 w-3 rounded-full" style={{ background: r.color }} aria-hidden="true" /><span className="flex-1">{tStatus(r.name)}</span>
          {!r.fixed && <BinButton label={t('tree.delete')} onClick={() => del(r)} />}
        </div>))}
      <form className="flex gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="input" aria-label={t('st.new')} placeholder={t('st.new')} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary" disabled={!name.trim()}>{t('lk.add')}</button>
      </form>
    </Panel>
  );
}

export default function Lookups() {
  return (
    <>
      <PageTitle icon="server" title={t('set.section.lookups')} subtitle={t('lk.sub')} />
      <div className="grid gap-4 xl:grid-cols-4">
        <List kind="environments" title={t('where.environment')} /><List kind="os" title={t('where.os')} /><List kind="devices" title={t('where.device')} /><List kind="types" title={t('tc.type')} /><Statuses list="review-statuses" title={t('st.title')} sub={t('st.sub')} /><Statuses list="run-statuses" title={t('st.runTitle')} sub={t('st.runSub')} />
      </div>
    </>
  );
}
