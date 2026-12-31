import { useState } from 'react';
import { api, setSession } from '../api.js';
import AuthShell from '../components/AuthShell.jsx';
import Icon from '../components/Icon.jsx';
import { Field, Modal, Notice } from '../components/ui.jsx';
import { useConfig } from '../config.jsx';
import { t, getLang, LOCALES, LANG_NAMES } from '../i18n/index.js';
import { chooseLang } from '../langPref.js';

function Forgot({ onClose }) {
  const [who, setWho] = useState('');
  const [state, setState] = useState('');
  const [error, setError] = useState('');
  const send = async (e) => {
    e.preventDefault(); setError(''); setState('busy');
    try { await api('/forgot-password', 'POST', { userid: who.trim() }); setState('done'); } catch (err) { setError(err.message); setState(''); }
  };
  return (
    <Modal title={t('forgot.title')} onClose={onClose} size="max-w-md">
      {state === 'done' ? <div className="space-y-3"><Notice>{t('forgot.done')}</Notice><button className="btn-primary" onClick={onClose}>{t('common.close')}</button></div> : (
        <form className="space-y-3" onSubmit={send}>
          <p className="text-sm text-slate-600">{t('forgot.text')}</p>
          {error && <Notice kind="error">{error}</Notice>}
          <Field label={t('forgot.field')}><input className="input" autoFocus required value={who} onChange={(e) => setWho(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button>
            <button className="btn-primary" disabled={!who.trim() || state === 'busy'} title={!who.trim() ? t('hint.forgot') : undefined}>{t('forgot.send')}</button></div>
        </form>)}
    </Modal>
  );
}

export default function Login({ onLogin }) {
  const [forgot, setForgot] = useState(false);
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
        <p className="text-center"><button type="button" className="text-sm text-brand-600 hover:underline" onClick={() => setForgot(true)}>{t('forgot.link')}</button></p>
        <p className="text-center"><select aria-label={t('lang.title')} className="input !w-auto text-sm" value={getLang()} onChange={(e) => chooseLang(e.target.value)}>
          {Object.keys(LOCALES).map((k) => <option key={k} value={k}>{LANG_NAMES[k]}</option>)}</select></p>
        <p className="hint text-center">{ldap_enabled ? t('login.noteLdap') : t('login.note')}</p>
      </form>
      {forgot && <Forgot onClose={() => setForgot(false)} />}
    </AuthShell>
  );
}
