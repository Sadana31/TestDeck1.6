// Sends the "test case completed" e-mail (package "nodemailer"). All values come from Settings > Email.
import nodemailer from 'nodemailer';
import { query } from './db.js';
import { allSettings } from './settings.js';
import { fail } from './middleware.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const splitAddresses = (s) => String(s || '').split(/[;,\s]+/).map((x) => x.trim()).filter(Boolean);
export const validAddress = (a) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(a);

function transport(s) {
  if (!s.smtp_host) throw fail(400, 'Enter the SMTP server first');
  return nodemailer.createTransport({
    host: s.smtp_host, port: Number(s.smtp_port) || 587, secure: s.smtp_secure === '1',
    auth: s.smtp_user ? { user: s.smtp_user, pass: s.smtp_password } : undefined,
    tls: { rejectUnauthorized: s.smtp_tls_verify !== '0' },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  });
}
async function log(to, subject, status, message, resultId) {
  await query('INSERT INTO mailLog (to_addr, subject, status, message, result_id) VALUES (@p1,@p2,@p3,@p4,@p5)',
    [to.slice(0, 500), subject.slice(0, 300), status, String(message).slice(0, 500), resultId || null], 'system').catch(() => {});
}
// Sends one message and records the outcome in mailLog. Throws on failure.
export async function sendMail(s, { to, subject, text, html }, resultId) {
  const list = to.join(', ');
  try {
    await transport(s).sendMail({ from: s.mail_from || s.smtp_user, to: list, subject, text, html });
    await log(list, subject, 'ok', 'Sent', resultId);
  } catch (e) {
    await log(list, subject, 'failed', e.message, resultId);
    throw e;
  }
}
export async function sendTest(to) {
  const s = await allSettings();
  const list = splitAddresses(to || s.mail_to);
  if (!list.length || !list.every(validAddress)) throw fail(400, 'Enter at least one valid e-mail address');
  await sendMail(s, { to: list, subject: '[TestDeck] Test e-mail', text: 'This is a test e-mail from TestDeck. E-mail sending works.' });
}

async function sendForResult(resultId) {
  const s = await allSettings();
  if (s.mail_enabled !== '1') return;
  const to = splitAddresses(s.mail_to).filter(validAddress);
  const r = (await query(`SELECT r.id, r.status, r.actual_result, r.executed_by, r.finished_at, dbo.fnTcCode(t.id) AS tc_code,
      t.description, t.expected_result, sp.name AS run, c.cycle_no, e.name AS env, o.name AS os, d.name AS device
    FROM results r JOIN testCases t ON t.id=r.test_case_id JOIN cycles c ON c.id=r.cycle_id JOIN sprints sp ON sp.id=c.sprint_id
    LEFT JOIN environments e ON e.id=r.environment_id LEFT JOIN operatingSystems o ON o.id=r.os_id LEFT JOIN devices d ON d.id=r.device_id
    WHERE r.id=@p1`, [resultId])).rows[0];
  if (!r || !to.length || !s.mail_statuses.split(',').includes(r.status)) return; // status changed again meanwhile
  const rows = [['Test case', `${r.tc_code}`], ['Result', r.status], ['Test run', `${r.run} (cycle ${r.cycle_no})`], ['Tested by', r.executed_by],
    ['Environment', r.env || '-'], ['Operating system', r.os || '-'], ['Device', r.device || '-'],
    ['Description', r.description], ['Expected result', r.expected_result || '-'], ['Actual result', r.actual_result || '-']];
  const subject = `[TestDeck] ${r.tc_code} ${r.status} - ${r.run} (cycle ${r.cycle_no})`.replace(/[\r\n]+/g, ' ');
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1f2933"><h3 style="margin:0 0 10px">A test case was completed: ${esc(r.status)}</h3>
    <table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#6b7785;vertical-align:top">${esc(k)}</td><td style="white-space:pre-wrap">${esc(v)}</td></tr>`).join('')}</table></div>`;
  await sendMail(s, { to, subject, text: rows.map(([k, v]) => `${k}: ${v}`).join('\n'), html }, r.id).catch((e) => console.error('E-mail failed:', e.message));
}

// The e-mail goes out a little after the status changes, so the tester can still finish typing the actual result.
const timers = new Map();
export function notifyResult(resultId) {
  clearTimeout(timers.get(resultId));
  const wait = Number(process.env.MAIL_DELAY_SECONDS ?? 30) * 1000;
  timers.set(resultId, setTimeout(() => { timers.delete(resultId); sendForResult(resultId).catch((e) => console.error('E-mail failed:', e.message)); }, wait));
}

// "Send email" from the test run menu: a summary of one cycle goes to the addresses saved in Settings > Email alerts.
export async function sendRunSummary(cycleId) {
  const s = await allSettings();
  const to = splitAddresses(s.mail_to).filter(validAddress);
  if (!s.smtp_host || !to.length) throw fail(400, 'Set the SMTP server and at least one address in Settings > Email alerts first');
  const rows = (await query(`SELECT sp.name AS run, c.cycle_no, dbo.fnTcCode(t.id) AS tc_code, t.description, r.status, r.executed_by,
      e.name AS env, o.name AS os, d.name AS device
    FROM results r JOIN testCases t ON t.id=r.test_case_id JOIN cycles c ON c.id=r.cycle_id JOIN sprints sp ON sp.id=c.sprint_id
    LEFT JOIN environments e ON e.id=r.environment_id LEFT JOIN operatingSystems o ON o.id=r.os_id LEFT JOIN devices d ON d.id=r.device_id
    WHERE c.id=@p1 ORDER BY t.id`, [cycleId])).rows;
  if (!rows.length) throw fail(404, 'Not found');
  const count = (st) => rows.filter((r) => r.status === st).length;
  const head = `${rows[0].run} (cycle ${rows[0].cycle_no})`;
  const summary = ['Pass', 'Fail', 'Blocked', 'Running', 'Not Run'].map((st) => `${st}: ${count(st)}`).join('   ');
  const where = (r) => [r.env, r.os, r.device].filter(Boolean).join(' / ') || '-';
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1f2933"><h3 style="margin:0 0 6px">${esc(head)}</h3><p style="margin:0 0 12px">${esc(summary)}</p>
    <table cellpadding="6" style="border-collapse:collapse;border:1px solid #d5dbe1"><tr style="background:#f1f4f7;text-align:left"><th>Test case</th><th>Description</th><th>Result</th><th>Tester</th><th>Where</th></tr>
    ${rows.map((r) => `<tr><td>${esc(r.tc_code)}</td><td>${esc(r.description)}</td><td>${esc(r.status)}</td><td>${esc(r.executed_by)}</td><td>${esc(where(r))}</td></tr>`).join('')}</table></div>`;
  const text = `${head}\n${summary}\n\n` + rows.map((r) => `${r.tc_code}  ${r.status}  ${r.description.split('\n')[0]}  (${r.executed_by || '-'}; ${where(r)})`).join('\n');
  await sendMail(s, { to, subject: `[TestDeck] ${head}: ${summary.replace(/\s{2,}/g, ', ')}`.replace(/[\r\n]+/g, ' '), text, html });
  return to;
}

// "Forgot password": the new password goes only to the address stored for that user.
export async function sendNewPassword(to, name, password) {
  const s = await allSettings();
  await sendMail(s, { to: [to], subject: '[TestDeck] Your new password',
    text: `Hello ${name},\n\nYour TestDeck password was reset. Your new password is:\n\n${password}\n\nYou must choose a new password when you sign in. If you did not ask for this, tell your administrator.` });
}
