import { Field, Panel } from './ui.jsx';
import { t } from '../i18n/index.js';
import { FONTS, PRESETS } from '../theme.js';

const Segmented = ({ value, options, onChange, label }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
    {options.map(([v, text]) => (
      <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
        className={`rounded-md px-3 py-1.5 text-sm transition ${value === v ? 'bg-white font-medium text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{text}</button>))}
  </div>
);

// All the colour / font / shape controls. d is the theme object, set(patch) changes it.
export default function ThemeEditor({ d, set, colorsOnly = false }) {
  const primary = d.primary || PRESETS[d.preset]?.primary;
  const btnColor = d.button_color || primary;
  return (
    <div className="space-y-4">
          <Panel title={t('cz.themes')} subtitle={t('cz.themesSub')}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Object.entries(PRESETS).map(([key, p]) => (
            <button key={key} type="button" onClick={() => set({ preset: key, primary: '', button_color: '' })} aria-pressed={d.preset === key && !d.primary}
              className={`overflow-hidden rounded-lg border text-left transition hover:shadow-md ${d.preset === key && !d.primary ? 'ring-2 ring-brand-600' : ''}`}>
              <div className="flex h-12"><span className="flex-[3]" style={{ background: p.header }} /><span className="flex-[2]" style={{ background: p.primary }} /><span className="flex-1" style={{ background: p.page }} /></div>
              <div className="px-2.5 py-1.5 text-sm font-medium">{p.label}</div>
            </button>))}
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-6">
          <Field label={t('cz.primary')} hint={t('cz.primaryHint')}>
            <span className="flex items-center gap-2">
              <input type="color" className="h-9 w-12 cursor-pointer rounded border bg-transparent p-0.5" value={primary} onChange={(e) => set({ primary: e.target.value })} />
              {d.primary && <button className="text-xs text-brand-600 underline" onClick={() => set({ primary: '' })}>{t('cz.usePreset')}</button>}
            </span></Field>
          <Field label={t('cz.header')}>
            <Segmented value={d.header} onChange={(v) => set({ header: v })} label={t('cz.header')} options={[['dark', t('cz.header.dark')], ['brand', t('cz.header.brand')], ['light', t('cz.header.light')]]} /></Field>
        </div>
      </Panel>

      <Panel title={t('cz.buttons')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('cz.buttonColor')}>
            <span className="flex items-center gap-2">
              <input type="color" className="h-9 w-12 cursor-pointer rounded border bg-transparent p-0.5" value={btnColor} onChange={(e) => set({ button_color: e.target.value })} />
              {d.button_color && <button className="text-xs text-brand-600 underline" onClick={() => set({ button_color: '' })}>{t('cz.sameAsPrimary')}</button>}
            </span></Field>
          {!colorsOnly && <Field label={t('cz.buttonStyle')}><Segmented value={d.button_style} onChange={(v) => set({ button_style: v })} label={t('cz.buttonStyle')} options={[['solid', t('cz.solid')], ['soft', t('cz.soft')]]} /></Field>}
          {!colorsOnly && <Field label={t('cz.buttonShape')}><Segmented value={d.button_shape} onChange={(v) => set({ button_shape: v })} label={t('cz.buttonShape')} options={[['match', t('cz.match')], ['pill', t('cz.pill')], ['square', t('cz.square')]]} /></Field>}
        </div>
      </Panel>

      {!colorsOnly && <Panel title={t('cz.text')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('cz.font')}>
            <select className="input" value={d.font} onChange={(e) => set({ font: e.target.value })}>
              {Object.entries(FONTS).map(([k, f]) => <option key={k} value={k} style={{ fontFamily: f.css }}>{f.label}</option>)}</select></Field>
          <Field label={t('cz.size')}>
            <Segmented value={d.size} onChange={(v) => set({ size: v })} label={t('cz.size')} options={[['14', t('cz.small')], ['15', t('cz.medium')], ['16', t('cz.standard')], ['17', t('cz.large')]]} /></Field>
          <Field label={t('cz.density')}><Segmented value={d.density} onChange={(v) => set({ density: v })} label={t('cz.density')} options={[['comfortable', t('cz.comfortable')], ['compact', t('cz.compact')]]} /></Field>
          <Field label={t('cz.corners')}><Segmented value={d.radius} onChange={(v) => set({ radius: v })} label={t('cz.corners')} options={[['sharp', t('cz.sharp')], ['soft', t('cz.softCorners')], ['round', t('cz.round')]]} /></Field>
        </div>
      </Panel>}
    </div>
  );
}
