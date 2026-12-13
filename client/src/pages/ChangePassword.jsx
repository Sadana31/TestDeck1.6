import { useState } from 'react';
import { api, setSession } from '../api.js';
import AuthShell from '../components/AuthShell.jsx';
import { Notice } from '../components/ui.jsx';
import { useConfig } from '../config.jsx';
import { t } from '../i18n/index.js';

// Shown to a person who must choose a new password (first login, or after an admin reset it).
export default function ChangePassword({ session, forced, onDone, onLogout, onCancel }) {
  const { company_name } = useConfig();
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const why = f.next.length < 8 ? t('hint.pwShort') : f.next !== f.again ? t('hint.pwMatch') : f.next === f.current ? t('hint.pwSame') : undefined;
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('/change-password', 'POST', { current_password: f.current, new_password: f.next });
      const s = { ...session, must_change: false };
      setSession(s); onDone(s);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthShell company={company_name} title={t('pw.title')} subtitle={forced ? t('pw.forced', { user: session.userid }) : t('pw.subtitle')}>
      <form className="space-y-4" onSubmit={go}>
        {error && <Notice kind="error">{error}</Notice>}
        {[['current', 'pw.current', 'current-password'], ['next', 'pw.new', 'new-password'], ['again', 'pw.again', 'new-password']].map(([k, label, ac], i) => (
          <label key={k} className="block"><span className="label-text">{t(label)}</span>
            <input className="input mt-1.5 !py-2.5" type="password" required autoFocus={i === 0} autoComplete={ac} value={f[k]} onChange={set(k)} /></label>
        ))}
        <p className="hint">{t('pw.rule')}</p>
        <button className="btn-primary w-full !py-2.5" disabled={busy || !!why || !f.current} title={why || (!f.current ? t('hint.pwCurrent') : undefined)}>{t('pw.submit')}</button>
        {onCancel && <button type="button" className="w-full text-sm text-slate-500 underline" onClick={onCancel}>{t('common.cancel')}</button>}
        {onLogout && <button type="button" className="w-full text-sm text-slate-500 underline" onClick={onLogout}>{t('app.logout')}</button>}
      </form>
    </AuthShell>
  );
}
