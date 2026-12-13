import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { t } from '../i18n/index.js';
import { PageTitle } from '../components/ui.jsx';

const time = (s) => `${Math.floor(s / 60)}m ${s % 60}s`;

export default function Monitoring() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const load = () => api('/monitor').then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="space-y-4">
      <PageTitle icon="activity" title={t('mon.title')} subtitle={t('mon.refresh')} />
      {error && <p className="rounded bg-red-50 p-3 text-red-800">{t('mon.unreachable', { error })}</p>}
      {data && !error && (<>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[[t('mon.uptime'), time(data.uptime)], [t('mon.dbPing'), `${data.dbMs} ms`], [t('mon.requests'), data.requests], [t('mon.avg'), `${data.avgMs} ms`], [t('mon.errors'), data.errors]]
            .map(([l, v]) => <div key={l} className="tile"><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{l}</div><div className="mt-1 text-2xl font-semibold">{v}</div></div>)}
        </div>
        <div className="card">
          <h2 className="mb-2 font-semibold">{t('mon.running')}</h2>
          {data.running.map((r) => (
            <div key={r.id} className="flex flex-wrap gap-3 border-b py-2 text-sm">
              <span className="font-mono">{r.tc_code}</span><span className="mr-auto">{r.description}</span>
              <span>{t('sprint.cycleHeading', { name: r.sprint, no: r.cycle_no })}</span><span>{r.executed_by}</span><span>{time(r.seconds)}</span>
            </div>))}
          {!data.running.length && <p className="text-sm text-slate-500">{t('mon.nothing')}</p>}
        </div>
      </>)}
    </div>
  );
}
