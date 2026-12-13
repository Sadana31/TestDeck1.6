import { useEffect, useRef, useState } from 'react';
import { api } from '../../api.js';
import { Badge, PageTitle, Panel, SaveBar } from '../../components/ui.jsx';
import { useConfig } from '../../config.jsx';
import { t } from '../../i18n/index.js';
import ThemeEditor from '../../components/ThemeEditor.jsx';
import { DEFAULTS, applyTheme, themeVars, useDark } from '../../theme.js';

// The whole app changes while you choose (live preview). Nothing is kept until you press Save.
export default function Customize({ reloadConfig }) {
  const cfg = useConfig();
  const [dark] = useDark();
  const [d, setD] = useState({ ...DEFAULTS, ...cfg.theme });
  const saved = useRef(cfg.theme); saved.current = cfg.theme;
  const darkRef = useRef(dark); darkRef.current = dark;
  useEffect(() => { applyTheme(d, dark); }, [d, dark]);
  useEffect(() => () => applyTheme(saved.current, darkRef.current), []); // leaving the page without saving undoes the preview
  const set = (patch) => setD({ ...d, ...patch });
  const save = async () => {
    const body = Object.fromEntries(Object.entries(d).filter(([, v]) => v));
    await api('/admin/theme', 'PUT', body); await reloadConfig();
  };
  return (
    <>
      <PageTitle icon="palette" title={t('set.section.customize')} subtitle={t('cz.sub')} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <ThemeEditor d={d} set={set} />
          <div className="flex flex-wrap items-center gap-4">
            <SaveBar label={t('cz.save')} onSave={save} />
            <button className="btn" onClick={() => setD({ ...DEFAULTS })}>{t('cz.reset')}</button>
          </div>
        </div>

        <aside className="xl:sticky xl:top-20 xl:self-start">
          <Panel title={t('cz.preview')} subtitle={t('cz.previewSub')} className="space-y-3">
            <div className="overflow-hidden rounded-lg border">
              <div className="flex items-center gap-2 px-3 py-2 text-sm font-medium" style={{ background: themeVars(d, dark).vars['--header-bg'], color: themeVars(d, dark).vars['--header-fg'] }}>{cfg.company_name}</div>
              <div className="space-y-3 bg-slate-50 p-3">
                <div className="flex flex-wrap gap-2"><button className="btn-primary">{t('cz.sampleButton')}</button><button className="btn">{t('common.cancel')}</button><button className="btn-primary" disabled>{t('cz.disabled')}</button></div>
                <input className="input" placeholder={t('cz.sampleInput')} readOnly />
                <div className="flex flex-wrap gap-2"><Badge value="Pass" /><Badge value="Fail" /><Badge value="Running" /></div>
                <div className="card !p-0 text-sm"><div className="th">{t('tc.description')}</div><div className="td">{t('cz.sampleRow')}</div><div className="td border-t">{t('cz.sampleRow2')}</div></div>
                <a className="text-sm text-brand-600 underline" href="#settings/customize">{t('cz.sampleLink')}</a>
              </div>
            </div>
          </Panel>
        </aside>
      </div>
    </>
  );
}
