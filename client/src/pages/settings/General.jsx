import { useState } from 'react';
import { api } from '../../api.js';
import { Field, PageTitle, Panel, SaveBar } from '../../components/ui.jsx';
import { useConfig } from '../../config.jsx';
import { LOCALES, getLang, setLang, t } from '../../i18n/index.js';

export default function General({ reloadConfig }) {
  const cfg = useConfig();
  const [f, setF] = useState({ company_name: cfg.company_name, tc_prefix: cfg.tc_prefix, tc_digits: cfg.tc_digits, snapshot_time: cfg.snapshot_time, log_keep: cfg.log_keep || 10, log_max_mb: cfg.log_max_mb || 5 });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const preview = `${f.tc_prefix}${String(1).padStart(Number(f.tc_digits) || 1, '0')}`;
  const why = !f.company_name.trim() ? t('hint.companyName') : undefined;
  return (
    <>
      <PageTitle icon="sliders" title={t('set.section.general')} subtitle={t('set.generalSub')} />
      <Panel className="max-w-xl space-y-4">
        <Field label={t('set.company')}><input className="input" value={f.company_name} onChange={set('company_name')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('set.prefix')}><input className="input" maxLength={20} value={f.tc_prefix} onChange={set('tc_prefix')} /></Field>
          <Field label={t('set.digits')}><input className="input" type="number" min="1" max="8" value={f.tc_digits} onChange={set('tc_digits')} /></Field>
        </div>
        <p className="hint">{t('set.prefixNote', { example: preview })}</p>
        <Field label={t('set.snapshotTime')}><input className="input !w-32" value={f.snapshot_time} placeholder="23:55" onChange={set('snapshot_time')} /></Field>
        <fieldset className="space-y-2 rounded-md border p-3"><legend className="px-1 text-sm font-medium">{t('set.logs')}</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('set.logMax')}><input className="input" type="number" min="1" max="500" value={f.log_max_mb} onChange={set('log_max_mb')} /></Field>
            <Field label={t('set.logKeep')}><input className="input" type="number" min="1" max="100" value={f.log_keep} onChange={set('log_keep')} /></Field>
          </div>
          <p className="hint">{t('set.logNote')}</p>
        </fieldset>
        {Object.keys(LOCALES).length > 1 && (
          <Field label={t('set.language')}>
            <select className="input !w-40" value={getLang()} onChange={(e) => setLang(e.target.value)}>{Object.keys(LOCALES).map((l) => <option key={l}>{l}</option>)}</select></Field>
        )}
        <SaveBar disabled={!!why} why={why} onSave={async () => { await api('/admin/general', 'PUT', f); await reloadConfig(); }} />
      </Panel>
    </>
  );
}
