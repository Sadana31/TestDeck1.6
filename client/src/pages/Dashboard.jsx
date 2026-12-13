import { useEffect, useState } from 'react';
import { api, run } from '../api.js';
import { useConfig } from '../config.jsx';
import { t, tStatus } from '../i18n/index.js';
import { Badge, PageTitle } from '../components/ui.jsx';

// key in the cycle data -> result status name (the colour comes from Settings)
const SERIES = [['pass', 'Pass'], ['fail', 'Fail'], ['blocked', 'Blocked'], ['running', 'Running'], ['not_run', 'Not Run']];

const Bars = ({ title, data, color }) => {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="card">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {data.map((d) => (
        <div key={d.label} className="mb-2 flex items-center gap-2 text-sm">
          <span className="w-32 truncate">{tStatus(d.label)}</span>
          <div className="flex-1 rounded-full bg-slate-100"><div className="h-3 rounded-full" style={{ width: `${(d.value / max) * 100}%`, backgroundColor: color(d.label) }} /></div>
          <span className="w-8 text-right">{d.value}</span>
        </div>
      ))}
      {!data.length && <p className="text-sm text-slate-500">{t('dash.noData')}</p>}
    </div>
  );
};

export default function Dashboard() {
  const { review, run: runStatuses } = useConfig();
  const [data, setData] = useState(null);
  const [sprint, setSprint] = useState('');
  const [cycleStatus, setCycleStatus] = useState('');
  const [on, setOn] = useState(SERIES.map(([k]) => k)); // result statuses shown
  useEffect(() => { run(async () => setData(await api('/dashboard')))(); }, []);
  if (!data) return <p>{t('common.loading')}</p>;

  const colorOf = (name) => [...review, ...runStatuses].find((s) => s.name === name)?.color || '#6b7785';
  const cycles = data.cycles.filter((c) => (!sprint || c.sprint === sprint) && (!cycleStatus || c.status === cycleStatus));
  const sum = (k) => cycles.reduce((n, c) => n + c[k], 0);
  const rate = sum('pass') + sum('fail') ? `${Math.round((sum('pass') / (sum('pass') + sum('fail'))) * 100)}%` : '–';
  const tiles = [[t('dash.cycles'), cycles.length, 'var(--color-slate-400)'], ...SERIES.filter(([k]) => on.includes(k)).map(([k, n]) => [tStatus(n), sum(k), colorOf(n)]), [t('dash.passRate'), rate, 'var(--color-brand-600)']];
  const flip = (k) => setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on, k]);

  return (
    <div className="space-y-4">
      <PageTitle icon="dashboard" title={t('dash.title')} subtitle={t('dash.subtitle')} />
      <details className="card text-sm" open>
        <summary className="cursor-pointer list-none font-medium">{t('dash.filters')} <span className="text-xs text-slate-400">▾</span></summary>
        <div className="mt-3 grid gap-4 md:grid-cols-[auto_1fr]">
          <div className="flex flex-wrap gap-2">
            <select className="input !w-48" aria-label={t('dash.sprint')} value={sprint} onChange={(e) => setSprint(e.target.value)}>
              <option value="">{t('dash.allSprints')}</option>{[...new Set(data.cycles.map((c) => c.sprint))].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select className="input !w-44" aria-label={t('dash.cycleStatus')} value={cycleStatus} onChange={(e) => setCycleStatus(e.target.value)}>
              <option value="">{t('sprint.allCycleStatuses')}</option>{['Not Started', 'In Progress', 'Completed'].map((s) => <option key={s} value={s}>{t(`cycle.${s}`)}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('dash.showResults')}</span>
            {SERIES.map(([k, n]) => {
              const isOn = on.includes(k), color = colorOf(n);
              return (
                <button key={k} type="button" role="switch" aria-checked={isOn} onClick={() => flip(k)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition"
                  style={isOn ? { background: color + '24', borderColor: color + '88', color } : { borderColor: 'var(--color-slate-300)', color: 'var(--color-slate-500)' }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: isOn ? color : 'var(--color-slate-300)' }} />{tStatus(n)}
                </button>);
            })}
          </div>
        </div>
      </details>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {tiles.map(([label, value, color]) => <div key={label} className="tile" style={{ '--tile': color }}><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 text-2xl font-semibold">{value}</div></div>)}
      </div>
      <p className="text-xs text-slate-500">{t('dash.rateNote')}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title={t('dash.byReview')} data={data.byReview} color={colorOf} />
        <Bars title={t('dash.byApp')} data={data.byApplication} color={() => 'var(--color-brand-600)'} />
      </div>
      <div className="card">
        <h2 className="mb-2 font-semibold">{t('dash.byCycle')}</h2>
        {cycles.map((c) => {
          const parts = SERIES.filter(([k]) => on.includes(k) && c[k]);
          return (
            <div key={c.id} className="mb-3 text-sm">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <strong>{t('sprint.cycleHeading', { name: c.sprint, no: c.cycle_no })}</strong><Badge value={c.status} />
                <span className="text-slate-500">{parts.map(([k, n]) => `${tStatus(n)} ${c[k]}`).join(' · ')}</span>
              </div>
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100">
                {parts.map(([k, n]) => <div key={k} title={`${tStatus(n)}: ${c[k]}`} style={{ flex: c[k], backgroundColor: colorOf(n) }} />)}
              </div>
            </div>
          );
        })}
        {!cycles.length && <p className="text-sm text-slate-500">{t('dash.noCycles')}</p>}
      </div>
    </div>
  );
}
