import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Field, Notice, PageTitle, Panel, SaveBar, Switch } from '../../components/ui.jsx';
import { t, tStatus } from '../../i18n/index.js';

export default function Email() {
  const [f, setF] = useState(null);
  const [log, setLog] = useState([]);
  const [test, setTest] = useState({ to: '', msg: '', err: false, busy: false });
  const loadLog = () => api('/admin/mail/log').then(setLog).catch(() => {});
  useEffect(() => { api('/admin/mail').then((d) => setF({ ...d, smtp_password: '' })); loadLog(); }, []);
  if (!f) return <p>{t('common.loading')}</p>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const flip = (s) => setF({ ...f, mail_statuses: f.mail_statuses.includes(s) ? f.mail_statuses.filter((x) => x !== s) : [...f.mail_statuses, s] });
  const send = async () => {
    setTest({ ...test, busy: true, msg: '' });
    try { await api('/admin/mail/test', 'POST', { to: test.to }); setTest({ ...test, busy: false, msg: t('mail.testSent'), err: false }); }
    catch (e) { setTest({ ...test, busy: false, msg: e.message, err: true }); }
    loadLog();
  };
  return (
    <>
      <PageTitle icon="mail" title={t('set.section.email')} subtitle={t('mail.sub')} />
      <div className="max-w-3xl space-y-4">
        <Panel><Switch checked={f.mail_enabled} onChange={(v) => setF({ ...f, mail_enabled: v })} label={t('mail.enable')} /></Panel>
        <Panel title={t('mail.who')} className="space-y-3">
          <Field label={t('mail.to')} hint={t('mail.toHint')}><textarea className="input" rows="2" value={f.mail_to} onChange={set('mail_to')} /></Field>
          <Field label={t('mail.from')} hint={t('mail.fromHint')}><input className="input" value={f.mail_from} onChange={set('mail_from')} placeholder="testdeck@yourcompany.com" /></Field>
          <div><div className="label-text mb-1">{t('mail.when')}</div>
            <div className="flex flex-wrap gap-4">{['Pass', 'Fail', 'Blocked'].map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.mail_statuses.includes(s)} onChange={() => flip(s)} />{tStatus(s)}</label>))}</div></div>
        </Panel>
        <Panel title={t('mail.smtp')} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <Field label={t('mail.host')}><input className="input" value={f.smtp_host} onChange={set('smtp_host')} placeholder="smtp.yourcompany.com" /></Field>
            <Field label={t('mail.port')}><input className="input" type="number" value={f.smtp_port} onChange={set('smtp_port')} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('mail.user')}><input className="input" autoComplete="off" value={f.smtp_user} onChange={set('smtp_user')} /></Field>
            <Field label={t('mail.password')} hint={f.has_smtp_password ? t('ldap.pwKept') : undefined}>
              <input className="input" type="password" autoComplete="new-password" placeholder={f.has_smtp_password ? '••••••••' : ''} value={f.smtp_password} onChange={set('smtp_password')} /></Field>
          </div>
          <Switch checked={f.smtp_secure} onChange={(v) => setF({ ...f, smtp_secure: v })} label={t('mail.secure')} />
          <Switch checked={f.smtp_tls_verify} onChange={(v) => setF({ ...f, smtp_tls_verify: v })} label={t('ldap.verify')} />
        </Panel>
        <SaveBar onSave={async () => { const d = await api('/admin/mail', 'PUT', f); setF({ ...d, smtp_password: '' }); }} />
        <Panel title={t('mail.testTitle')} subtitle={t('mail.testSub')} className="space-y-3">
          <Field label={t('mail.testTo')}><input className="input" value={test.to} onChange={(e) => setTest({ ...test, to: e.target.value })} placeholder={f.mail_to} /></Field>
          <button className="btn" disabled={test.busy || !f.smtp_host} title={!f.smtp_host ? t('hint.smtpHost') : undefined} onClick={send}>{t('mail.sendTest')}</button>
          {test.msg && <Notice kind={test.err ? 'error' : 'success'}>{test.msg}</Notice>}
        </Panel>
        <Panel title={t('mail.log')} className="!p-0 overflow-x-auto">
          <table className="w-full"><thead className="border-b"><tr>{['set.when', 'mail.logTo', 'mail.logSubject', 'set.result'].map((h) => <th key={h} className="th">{t(h)}</th>)}</tr></thead>
            <tbody className="divide-y">{log.map((l) => (
              <tr key={l.id}><td className="td whitespace-nowrap">{new Date(l.sent_at).toLocaleString()}</td><td className="td">{l.to_addr}</td><td className="td">{l.subject}</td>
                <td className="td" title={l.message}>{l.status === 'ok' ? t('set.ok') : t('set.failed')}</td></tr>))}
              {!log.length && <tr><td className="td text-slate-500" colSpan="4">{t('mail.noLog')}</td></tr>}</tbody></table>
        </Panel>
      </div>
    </>
  );
}
