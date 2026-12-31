import { useEffect, useRef, useState } from 'react';
import { api, setSession } from '../api.js';
import { useConfig } from '../config.jsx';
import { t } from '../i18n/index.js';
import { DEFAULTS, applyTheme, useDark } from '../theme.js';
import { Modal, SaveBar } from './ui.jsx';
import ThemeEditor from './ThemeEditor.jsx';

// Every role can pick its own colours. They sit on top of the company theme and only affect this person.
export default function MyAppearance({ session, onClose, onSaved }) {
  const cfg = useConfig();
  const [dark] = useDark();
  const [d, setD] = useState({ ...DEFAULTS, ...cfg.theme, ...(session.theme || {}) });
  const keep = useRef({ cfg, session, dark }); keep.current = { cfg, session, dark };
  useEffect(() => { applyTheme(d, dark); }, [d, dark]);
  useEffect(() => () => applyTheme({ ...keep.current.cfg.theme, ...(keep.current.session.theme || {}) }, keep.current.dark), []);
  const done = async (theme) => { const s = { ...session, theme }; setSession(s); onSaved(s); };
  const save = async () => { const body = Object.fromEntries(Object.entries(d).filter(([k, v]) => v && ['preset', 'primary', 'header', 'button_color'].includes(k))); const r = await api('/me/theme', 'PUT', body); await done(r.theme); };
  const reset = async () => { await api('/me/theme', 'PUT', { reset: true }); await done({}); onClose(); };
  return (
    <Modal title={t('my.title')} onClose={onClose} size="max-w-4xl">
      <p className="hint mb-3">{t('my.colorsOnly')}</p>
      <ThemeEditor colorsOnly d={d} set={(patch) => setD({ ...d, ...patch })} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <SaveBar label={t('cz.save')} onSave={save} />
        <button className="btn" onClick={reset}>{t('my.reset')}</button>
      </div>
    </Modal>
  );
}
