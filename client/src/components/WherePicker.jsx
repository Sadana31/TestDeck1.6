import { t } from '../i18n/index.js';
import { useLookups } from '../lookups.js';
import { Field } from './ui.jsx';

// Environment, operating system and device. All three are optional.
export default function WherePicker({ value, onChange, disabled, title }) {
  const lk = useLookups();
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value ? Number(e.target.value) : null });
  const sel = (label, key, items) => {
    // keep an old choice visible even if an admin switched it off later
    const known = items.some((i) => i.id === value[key]);
    return (
      <Field label={label}>
        <select className="input" disabled={disabled} title={title} value={value[key] ?? ''} onChange={set(key)}>
          <option value="">{t('where.none')}</option>
          {!known && value[key] && <option value={value[key]}>#{value[key]}</option>}
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </Field>
    );
  };
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {sel(t('where.environment'), 'environment_id', lk.environments)}
      {sel(t('where.os'), 'os_id', lk.os)}
      {sel(t('where.device'), 'device_id', lk.devices)}
    </div>
  );
}

// Small chips for a table row.
export const WhereChips = ({ row }) => {
  const items = [row.environment, row.os, row.device].filter(Boolean);
  return items.length
    ? <div className="flex flex-wrap gap-1">{items.map((x) => <span key={x} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{x}</span>)}</div>
    : <span className="text-slate-400">–</span>;
};
