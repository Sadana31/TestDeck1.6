import { useState } from 'react';
import { api } from '../../api.js';
import { PageTitle, Panel, SaveBar } from '../../components/ui.jsx';
import { useConfig } from '../../config.jsx';
import { t, tStatus } from '../../i18n/index.js';

export default function Colors({ reloadConfig }) {
  const cfg = useConfig();
  const [review, setReview] = useState(Object.fromEntries(cfg.review.map((s) => [s.name, s.color])));
  const [runC, setRunC] = useState(Object.fromEntries(cfg.run.map((s) => [s.name, s.color])));
  const group = (title, map, setMap) => (
    <Panel title={title}>
      {Object.entries(map).map(([name, color]) => (
        <label key={name} className="mb-2.5 flex items-center gap-3 text-sm">
          <input type="color" className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5" value={color} onChange={(e) => setMap({ ...map, [name]: e.target.value })} />
          <span className="w-28">{tStatus(name)}</span>
          <span className="rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ backgroundColor: color + '24', color }}>{tStatus(name)}</span>
        </label>))}
    </Panel>
  );
  return (
    <>
      <PageTitle icon="tag" title={t('set.section.colors')} subtitle={t('set.colorsSub')} />
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">{group(t('set.reviewStatuses'), review, setReview)}{group(t('set.runStatuses'), runC, setRunC)}</div>
      <div className="mt-4"><SaveBar onSave={async () => { await api('/admin/colors', 'PUT', { review, run: runC }); await reloadConfig(); }} /></div>
    </>
  );
}
