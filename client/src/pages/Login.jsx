import { useState } from 'react';
import { api, setSession } from '../api.js';
import AuthShell from '../components/AuthShell.jsx';
import Icon from '../components/Icon.jsx';
import { Notice } from '../components/ui.jsx';
import { useConfig } from '../config.jsx';
import { t } from '../i18n/index.js';

export default function Login({ onLogin }) {
  const { company_name, ldap_enabled } = useConfig();
  const [userid, setUserid] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const s = await api('/login', 'POST', { userid: userid.trim(), password });
      setSession(s);
      if (!s.must_change) location.hash = '#' + s.landing;
      onLogin(s);
    } catch (err) { setError(err.message); setPassword(''); } finally { setBusy(false); }
  };
  return (
    <AuthShell company={company_name} title={t('login.title')} subtitle={ldap_enabled ? t('login.subtitleLdap') : t('login.subtitle')}>
      <form className="space-y-4" onSubmit={go}>
        {error && <Notice kind="error">{error}</Notice>}
        <label className="block">
          <span className="label-text">{t('login.userid')}</span>
          <span className="relative mt-1.5 block">
            <Icon name="user" size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input !py-2.5 !pl-10" required autoFocus autoComplete="username" value={userid} onChange={(e) => setUserid(e.target.value)} />
          </span>
        </label>
        <label className="block">
          <span className="label-text">{t('login.password')}</span>
          <span className="relative mt-1.5 block">
            <Icon name="lock" size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input !py-2.5 !pl-10 !pr-11" required type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(!show)} title={show ? t('login.hide') : t('login.show')} aria-label={show ? t('login.hide') : t('login.show')}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-500 hover:bg-slate-100"><Icon name={show ? 'eyeOff' : 'eye'} size={17} /></button>
          </span>
        </label>
        <button className="btn-primary w-full !py-2.5 text-[15px]" disabled={busy || !userid.trim() || !password} title={!userid.trim() || !password ? t('hint.loginFields') : undefined}>
          {busy ? t('login.signingIn') : t('login.submit')}
        </button>
        <p className="hint text-center">{ldap_enabled ? t('login.noteLdap') : t('login.note')}</p>
      </form>
    </AuthShell>
  );
}
