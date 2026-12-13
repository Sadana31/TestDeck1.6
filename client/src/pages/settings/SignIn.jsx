import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Field, Notice, PageTitle, Panel, SaveBar, Switch } from '../../components/ui.jsx';
import { useConfig } from '../../config.jsx';
import { t } from '../../i18n/index.js';

export default function SignIn({ reloadConfig }) {
  const cfg = useConfig();
  const [f, setF] = useState(null);
  const [test, setTest] = useState({ user: '', pass: '', msg: '', busy: false, err: false });
  useEffect(() => { api('/admin/ldap').then((d) => setF({ ...d, ldap_bind_password: '' })); }, []);
  if (!f) return <p>{t('common.loading')}</p>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const text = (k, label, ph, hint) => <Field label={label} hint={hint}><input className="input" placeholder={ph} value={f[k]} onChange={set(k)} /></Field>;
  const runTest = async () => {
    setTest({ ...test, busy: true, msg: '' });
    try { const r = await api('/admin/ldap/test', 'POST', { ...f, test_user: test.user, test_password: test.pass }); setTest({ ...test, busy: false, msg: r.message, err: false }); }
    catch (e) { setTest({ ...test, busy: false, msg: e.message, err: true }); }
  };
  return (
    <>
      <PageTitle icon="shield" title={t('set.section.signin')} subtitle={t('ldap.sub')} />
      <div className="max-w-3xl space-y-4">
        <Notice>{t('ldap.localNote')}</Notice>
        <Panel><Switch checked={f.ldap_enabled} onChange={(v) => setF({ ...f, ldap_enabled: v })} label={t('ldap.enable')} /></Panel>
        <Panel title={t('ldap.connection')} className="space-y-3">
          {text('ldap_url', t('ldap.url'), 'ldaps://dc01.corp.local:636', t('ldap.urlHint'))}
          <Switch checked={f.ldap_tls_verify} onChange={(v) => setF({ ...f, ldap_tls_verify: v })} label={t('ldap.verify')} />
        </Panel>
        <Panel title={t('ldap.finding')} subtitle={t('ldap.findingSub')} className="space-y-3">
          {text('ldap_base_dn', t('ldap.baseDn'), 'DC=corp,DC=local')}
          <div className="grid gap-3 sm:grid-cols-2">
            {text('ldap_bind_dn', t('ldap.bindDn'), 'svc-testdeck@corp.local')}
            <Field label={t('ldap.bindPw')} hint={f.has_bind_password ? t('ldap.pwKept') : undefined}>
              <input className="input" type="password" autoComplete="new-password" placeholder={f.has_bind_password ? '••••••••' : ''} value={f.ldap_bind_password} onChange={set('ldap_bind_password')} /></Field>
          </div>
          {text('ldap_user_filter', t('ldap.filter'), '(|(sAMAccountName={user})(userPrincipalName={user}))', t('ldap.filterHint'))}
          {text('ldap_bind_template', t('ldap.template'), '{user}@corp.local', t('ldap.templateHint'))}
        </Panel>
        <Panel title={t('ldap.after')} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {text('ldap_name_attr', t('ldap.nameAttr'), 'displayName')}
            {text('ldap_mail_attr', t('ldap.mailAttr'), 'mail')}
            <Field label={t('ldap.defaultRole')} hint={t('ldap.defaultRoleHint')}>
              <select className="input" value={f.ldap_default_role} onChange={set('ldap_default_role')}>{cfg.roles.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}</select></Field>
          </div>
        </Panel>
        <SaveBar onSave={async () => { const d = await api('/admin/ldap', 'PUT', f); setF({ ...d, ldap_bind_password: '' }); await reloadConfig(); }} />
        <Panel title={t('ldap.testTitle')} subtitle={t('ldap.testSub')} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('login.userid')}><input className="input" value={test.user} onChange={(e) => setTest({ ...test, user: e.target.value })} /></Field>
            <Field label={t('login.password')}><input className="input" type="password" autoComplete="new-password" value={test.pass} onChange={(e) => setTest({ ...test, pass: e.target.value })} /></Field>
          </div>
          <button className="btn" disabled={test.busy || !f.ldap_url} title={!f.ldap_url ? t('hint.ldapUrl') : undefined} onClick={runTest}>{t('ldap.test')}</button>
          {test.msg && <Notice kind={test.err ? 'error' : 'success'}>{test.msg}</Notice>}
        </Panel>
      </div>
    </>
  );
}
