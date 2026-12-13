import { useEffect, useState } from 'react';
import { api, run } from '../../api.js';
import { PageTitle, Panel } from '../../components/ui.jsx';
import { useConfig } from '../../config.jsx';
import { t } from '../../i18n/index.js';

export default function Snapshots() {
  const cfg = useConfig();
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = run(async () => setLog(await api('/admin/snapshots')));
  useEffect(() => { load(); }, []);
  const take = run(async () => { setBusy(true); try { await api('/admin/snapshots', 'POST', {}); } finally { setBusy(false); await load(); } });
  return (
    <>
      <PageTitle icon="camera" title={t('set.section.snapshots')} subtitle={t('set.snapshotInfo', { time: cfg.snapshot_time })}>
        <button className="btn-primary" disabled={busy} title={busy ? t('hint.saving') : undefined} onClick={take}>{t('set.snapshotNow')}</button>
      </PageTitle>
      <Panel className="max-w-4xl overflow-x-auto !p-0"><table className="w-full">
        <thead className="border-b"><tr>{['set.when', 'set.file', 'set.result', 'set.by'].map((h) => <th key={h} className="th">{t(h)}</th>)}</tr></thead>
        <tbody className="divide-y">{log.map((l) => (
          <tr key={l.id}><td className="td">{new Date(l.taken_at).toLocaleString()}</td><td className="td font-mono text-xs">{l.file_name}</td>
            <td className="td" title={l.message}>{l.status === 'ok' ? t('set.ok') : t('set.failed')}</td><td className="td">{l.taken_by}</td></tr>))}
          {!log.length && <tr><td className="td text-slate-500" colSpan="4">{t('set.noSnapshots')}</td></tr>}</tbody></table></Panel>
    </>
  );
}
