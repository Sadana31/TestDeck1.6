// Settings screens added in v1.4 (theme, sign-in, e-mail, environments/devices, users) and the user's own password change.
import { clearAuthCache, clearUserFailures, endAllSessions, getRole, need, tokenOf, validUser } from './auth.js';
import { query, tx } from './db.js';
import { fail, wrap } from './middleware.js';
import { M } from './messages.js';
import { hashPassword, passwordProblem, verifyPassword } from './passwords.js';
import { allSettings, saveSettings } from './settings.js';
import { ldapTest } from './ldap.js';
import { sendTest, splitAddresses, validAddress } from './mailer.js';

const HEX = /^#[0-9a-fA-F]{6}$/;
const THEME_RULES = {
  preset: ['ocean', 'forest', 'sunset', 'plum', 'graphite', 'midnight'], header: ['dark', 'brand', 'light'],
  font: ['system', 'humanist', 'classic', 'compact'], size: ['14', '15', '16', '17'], density: ['comfortable', 'compact'],
  radius: ['sharp', 'soft', 'round'], button_shape: ['match', 'pill', 'square'], button_style: ['solid', 'soft'],
};
const LOOKUPS = { environments: 'environments', os: 'operatingSystems', devices: 'devices', types: 'testTypes' };
const insertId = async (c, text, params) => (await c.query(`${text}; SELECT CAST(SCOPE_IDENTITY() AS int) AS id;`, params)).rows[0].id;
const flag = (v) => (v ? '1' : '0');
const text = (v, max) => String(v ?? '').trim().slice(0, max);

export function adminRoutes(router) {
  const q = (req, sql, params) => query(sql, params, req.user);
  const admin = need('settings');

  // ---- the user's own password
  router.post('/change-password', wrap(async (req, res) => {
    const { current_password, new_password } = req.body || {};
    const u = (await q(req, 'SELECT password_hash, auth_type FROM users WHERE userid=@p1', [req.user])).rows[0];
    if (u.auth_type !== 'local') throw fail(400, M.directoryUser);
    if (!(await verifyPassword(String(current_password || ''), u.password_hash))) throw fail(400, M.passwordWrong);
    const bad = passwordProblem(new_password);
    if (bad) throw fail(400, bad);
    if (new_password === current_password) throw fail(400, M.passwordSame);
    await q(req, 'UPDATE users SET password_hash=@p2, must_change=0 WHERE userid=@p1', [req.user, await hashPassword(new_password)]);
    await endAllSessions(req.user, tokenOf(req)); // other browsers must sign in again
    res.json({ ok: true });
  }));

  // ---- environments, operating systems, devices: the drop-down values
  router.get('/lookups', wrap(async (req, res) => {
    const out = {};
    for (const [kind, table] of Object.entries(LOOKUPS)) out[kind] = (await q(req, `SELECT id, name FROM ${table} WHERE active=1 ORDER BY sort, name`)).rows;
    res.json(out);
  }));
  const table = (req) => { const t = LOOKUPS[req.params.kind]; if (!t) throw fail(404, M.notFound); return t; };
  const lookupBody = (b) => {
    const name = text(b.name, 80);
    if (!name) throw fail(400, M.lookupInvalid);
    return [name, b.active === false ? 0 : 1, Number.isInteger(b.sort) ? b.sort : 0];
  };
  router.get('/admin/lookups/:kind', admin, wrap(async (req, res) =>
    res.json((await q(req, `SELECT id, name, active, sort FROM ${table(req)} ORDER BY sort, name`)).rows)));
  router.post('/admin/lookups/:kind', admin, wrap(async (req, res) => {
    const t = table(req), [name, active] = lookupBody(req.body);
    const id = await tx(req.user, (c) => insertId(c, `INSERT INTO ${t} (name, active, sort) SELECT @p1, @p2, ISNULL(MAX(sort),0)+1 FROM ${t}`, [name, active]));
    res.status(201).json({ id });
  }));
  router.put('/admin/lookups/:kind/:id', admin, wrap(async (req, res) => {
    const t = table(req), [name, active, sort] = lookupBody(req.body);
    if (!(await q(req, `UPDATE ${t} SET name=@p1, active=@p2, sort=@p3 WHERE id=@p4`, [name, active, sort, req.params.id])).rowCount) throw fail(404, M.notFound);
    res.json({ ok: true });
  }));
  router.delete('/admin/lookups/:kind/:id', admin, wrap(async (req, res) => {
    await q(req, `DELETE FROM ${table(req)} WHERE id=@p1`, [req.params.id]); // 547 when in use -> "still in use"; switch it off instead
    res.json({ ok: true });
  }));

  // ---- status lists: test case statuses (reviewStatuses) and test run result statuses (runStatuses)
  // The statuses TestDeck itself relies on cannot be removed.
  const STATUS_LISTS = { 'review-statuses': ['reviewStatuses', ['Draft', 'Reviewed', 'Obsolete']], 'run-statuses': ['runStatuses', ['Not Run', 'Running', 'Pass', 'Fail', 'Blocked']] };
  router.get('/admin/:list(review-statuses|run-statuses)', admin, wrap(async (req, res) => {
    const [table, fixed] = STATUS_LISTS[req.params.list];
    res.json((await q(req, `SELECT name, color, sort FROM ${table} ORDER BY sort`)).rows.map((r) => ({ ...r, fixed: fixed.includes(r.name) })));
  }));
  router.post('/admin/:list(review-statuses|run-statuses)', admin, wrap(async (req, res) => {
    const [table] = STATUS_LISTS[req.params.list];
    const name = text(req.body?.name, 40);
    if (!name) throw fail(400, M.lookupInvalid);
    await tx(req.user, (c) => c.query(`INSERT INTO ${table} (name, sort, color) SELECT @p1, ISNULL(MAX(sort),0)+1, '#6b7785' FROM ${table} WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE name=@p1)`, [name]));
    res.status(201).json({ ok: true });
  }));
  router.delete('/admin/:list(review-statuses|run-statuses)/:name', admin, wrap(async (req, res) => {
    const [table, fixed] = STATUS_LISTS[req.params.list];
    if (fixed.includes(req.params.name)) throw fail(409, M.statusKeep);
    await q(req, `DELETE FROM ${table} WHERE name=@p1`, [req.params.name]); // 547 (in use) becomes a friendly message
    res.json({ ok: true });
  }));

  // ---- theme (the same for everybody; each person can still choose dark mode)
  const cleanTheme = (b) => {
    const theme = {};
    for (const [k, allowed] of Object.entries(THEME_RULES)) {
      if (b[k] === undefined || b[k] === '') continue;
      if (!allowed.includes(String(b[k]))) throw fail(400, M.themeInvalid);
      theme[k] = String(b[k]);
    }
    for (const k of ['primary', 'button_color']) {
      if (!b[k]) continue;
      if (!HEX.test(b[k])) throw fail(400, M.colorInvalid);
      theme[k] = b[k].toLowerCase();
    }
    return theme;
  };
  router.put('/admin/theme', admin, wrap(async (req, res) => {
    const theme = cleanTheme(req.body || {});
    await tx(req.user, (c) => saveSettings(c, { theme: JSON.stringify(theme) }));
    res.json({ theme });
  }));
  // Every role may choose its own colours; they sit on top of the company theme for that person only.
  router.put('/me/lang', wrap(async (req, res) => {
    const lang = String(req.body?.lang || '');
    if (!/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(lang)) throw fail(400, M.langInvalid);
    await q(req, 'UPDATE users SET lang=@p2 WHERE userid=@p1', [req.user, lang]);
    res.json({ lang });
  }));
  router.put('/me/theme', wrap(async (req, res) => {
    const theme = req.body?.reset ? null : JSON.stringify(cleanTheme(req.body || {}));
    await q(req, 'UPDATE users SET theme=@p2 WHERE userid=@p1', [req.user, theme]);
    res.json({ theme: theme ? JSON.parse(theme) : {} });
  }));

  // ---- sign-in with LDAP / Active Directory
  const LDAP_KEYS = ['ldap_url', 'ldap_base_dn', 'ldap_bind_dn', 'ldap_user_filter', 'ldap_bind_template', 'ldap_name_attr', 'ldap_mail_attr', 'ldap_default_role'];
  const ldapView = (s) => ({ ldap_enabled: s.ldap_enabled === '1', ldap_tls_verify: s.ldap_tls_verify !== '0',
    ...Object.fromEntries(LDAP_KEYS.map((k) => [k, s[k] ?? ''])), has_bind_password: !!s.ldap_bind_password });
  router.get('/admin/ldap', admin, wrap(async (req, res) => res.json(ldapView(await allSettings()))));
  const ldapMerge = async (b) => {
    const s = await allSettings(), v = {};
    for (const k of LDAP_KEYS) v[k] = text(b[k], 500);
    v.ldap_enabled = flag(b.ldap_enabled); v.ldap_tls_verify = flag(b.ldap_tls_verify !== false);
    v.ldap_bind_password = b.clear_password ? '' : b.ldap_bind_password ? String(b.ldap_bind_password) : s.ldap_bind_password;
    return v;
  };
  router.put('/admin/ldap', admin, wrap(async (req, res) => {
    const v = await ldapMerge(req.body || {});
    if (v.ldap_url && !/^ldaps?:\/\/\S+$/i.test(v.ldap_url)) throw fail(400, 'Server address must start with ldap:// or ldaps://');
    if (v.ldap_user_filter && !v.ldap_user_filter.includes('{user}')) throw fail(400, 'The search filter must contain {user}');
    if (v.ldap_bind_template && !v.ldap_bind_template.includes('{user}')) throw fail(400, 'The user name pattern must contain {user}');
    if (!(await getRole(v.ldap_default_role))) throw fail(400, M.roleInvalid);
    if (v.ldap_enabled === '1' && (!v.ldap_url || !(v.ldap_bind_template || (v.ldap_bind_dn && v.ldap_base_dn))))
      throw fail(400, 'To switch LDAP on, enter the server address and either a service account with a search base, or a user name pattern');
    await tx(req.user, (c) => saveSettings(c, v));
    res.json(ldapView(await allSettings()));
  }));
  router.post('/admin/ldap/test', admin, wrap(async (req, res) => {
    const v = await ldapMerge(req.body || {});
    res.json({ message: await ldapTest(v, text(req.body.test_user, 80), String(req.body.test_password || '')) });
  }));

  // ---- e-mail
  const MAIL_KEYS = ['mail_to', 'mail_from', 'smtp_host', 'smtp_user'];
  const mailView = (s) => ({ mail_enabled: s.mail_enabled === '1', smtp_secure: s.smtp_secure === '1', smtp_tls_verify: s.smtp_tls_verify !== '0',
    mail_statuses: s.mail_statuses.split(',').filter(Boolean), smtp_port: s.smtp_port, ...Object.fromEntries(MAIL_KEYS.map((k) => [k, s[k] ?? ''])),
    has_smtp_password: !!s.smtp_password });
  router.get('/admin/mail', admin, wrap(async (req, res) => res.json(mailView(await allSettings()))));
  router.put('/admin/mail', admin, wrap(async (req, res) => {
    const b = req.body || {}, s = await allSettings(), v = {};
    for (const k of MAIL_KEYS) v[k] = text(b[k], 500);
    const to = splitAddresses(v.mail_to);
    if (!to.every(validAddress) || (v.mail_from && !validAddress(v.mail_from.replace(/^.*<(.+)>$/, '$1')))) throw fail(400, 'One of the e-mail addresses is not valid');
    v.mail_to = to.join(', ');
    const statuses = (Array.isArray(b.mail_statuses) ? b.mail_statuses : []).filter((x) => ['Pass', 'Fail', 'Blocked'].includes(x));
    v.mail_statuses = statuses.join(',');
    const port = Number(b.smtp_port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw fail(400, 'Port must be a number from 1 to 65535');
    v.smtp_port = String(port);
    v.mail_enabled = flag(b.mail_enabled); v.smtp_secure = flag(b.smtp_secure); v.smtp_tls_verify = flag(b.smtp_tls_verify !== false);
    v.smtp_password = b.clear_password ? '' : b.smtp_password ? String(b.smtp_password) : s.smtp_password;
    if (v.mail_enabled === '1' && (!v.smtp_host || !to.length || !statuses.length)) throw fail(400, 'To switch e-mail on, enter the SMTP server, at least one address and at least one result type');
    await tx(req.user, (c) => saveSettings(c, v));
    res.json(mailView(await allSettings()));
  }));
  router.post('/admin/mail/test', admin, wrap(async (req, res) => { await sendTest(req.body?.to); res.json({ ok: true }); }));
  router.get('/admin/mail/log', admin, wrap(async (req, res) =>
    res.json((await q(req, 'SELECT TOP 30 id, sent_at, to_addr, subject, status, message FROM mailLog ORDER BY id DESC')).rows)));

  // ---- users (local password or company directory)
  router.get('/admin/users', admin, wrap(async (req, res) => {
    const users = (await q(req, `SELECT userid, role_name, active, auth_type, display_name, email, must_change, created_at, last_login, access_mode FROM users ORDER BY userid`)).rows;
    const roles = (await q(req, 'SELECT userid, role_name FROM userRoles')).rows;
    const projects = (await q(req, 'SELECT userid, project_id FROM userProjects')).rows;
    const apps = (await q(req, 'SELECT userid, application_id FROM userApps')).rows;
    res.json(users.map((u) => ({ ...u,
      role_names: [u.role_name, ...roles.filter((x) => x.userid === u.userid && x.role_name !== u.role_name).map((x) => x.role_name)],
      project_ids: projects.filter((x) => x.userid === u.userid).map((x) => x.project_id),
      app_ids: apps.filter((x) => x.userid === u.userid).map((x) => x.application_id) })));
  }));
  const userFields = (b) => {
    const email = text(b.email, 200);
    if (email && !validAddress(email)) throw fail(400, 'That e-mail address is not valid');
    return [text(b.display_name, 100) || null, email || null];
  };
  // Roles (first one = main role) and project / application access of a user.
  const roleList = async (b) => {
    const names = [...new Set((Array.isArray(b.role_names) && b.role_names.length ? b.role_names : [b.role_name]).map(String))];
    for (const n of names) if (!(await getRole(n))) throw fail(400, M.roleInvalid);
    return names;
  };
  const saveLinks = async (c, id, names, b) => {
    const mode = ['all', 'projects', 'apps'].includes(b.access_mode) ? b.access_mode : 'all';
    const ids = (v) => [...new Set((Array.isArray(v) ? v : []).map(Number))].filter(Boolean);
    await c.query('DELETE FROM userRoles WHERE userid=@p1', [id]);
    for (const n of names) await c.query('INSERT INTO userRoles (userid, role_name) VALUES (@p1,@p2)', [id, n]);
    await c.query('DELETE FROM userProjects WHERE userid=@p1', [id]);
    await c.query('DELETE FROM userApps WHERE userid=@p1', [id]);
    if (mode === 'projects') for (const p of ids(b.project_ids)) await c.query('INSERT INTO userProjects (userid, project_id) SELECT @p1, id FROM projects WHERE id=@p2', [id, p]);
    if (mode === 'apps') for (const a of ids(b.app_ids)) await c.query('INSERT INTO userApps (userid, application_id) SELECT @p1, id FROM applications WHERE id=@p2', [id, a]);
    await c.query('UPDATE users SET access_mode=@p2 WHERE userid=@p1', [id, mode]);
  };
  router.post('/admin/users', admin, wrap(async (req, res) => {
    const b = req.body || {};
    if (!validUser(b.userid)) throw fail(400, M.userInvalid);
    const names = await roleList(b);
    const type = b.auth_type === 'ldap' ? 'ldap' : 'local';
    let hash = null;
    if (type === 'local') {
      const bad = passwordProblem(b.password);
      if (bad) throw fail(400, bad);
      hash = await hashPassword(b.password);
    }
    const [name, email] = userFields(b);
    try {
      await tx(req.user, async (c) => {
        await c.query('INSERT INTO users (userid, role_name, auth_type, password_hash, must_change, display_name, email) VALUES (@p1,@p2,@p3,@p4,@p5,@p6,@p7)',
          [b.userid, names[0], type, hash, type === 'local' ? 1 : 0, name, email]);
        await saveLinks(c, b.userid, names, b);
      });
    } catch (e) { throw e.number === 2627 || e.number === 2601 ? fail(409, M.userExists) : e; }
    res.status(201).json({ ok: true });
  }));
  router.put('/admin/users/:userid', admin, wrap(async (req, res) => {
    const b = req.body || {}, id = req.params.userid;
    const cur = (await q(req, 'SELECT role_name, auth_type FROM users WHERE userid=@p1', [id])).rows[0];
    if (!cur) throw fail(404, M.notFound);
    const names = await roleList(b);
    if (id === req.user && (!b.active || !names.includes('admin'))) throw fail(409, M.selfLock);
    const [name, email] = userFields(b);
    let hash = null;
    if (b.password) {
      if (cur.auth_type !== 'local') throw fail(400, M.directoryUser);
      const bad = passwordProblem(b.password);
      if (bad) throw fail(400, bad);
      hash = await hashPassword(b.password);
    }
    await tx(req.user, async (c) => {
      await c.query(`UPDATE users SET role_name=@p2, active=@p3, display_name=@p4, email=@p5,
        password_hash = ISNULL(@p6, password_hash), must_change = CASE WHEN @p6 IS NULL THEN must_change ELSE 1 END WHERE userid=@p1`,
      [id, names[0], b.active ? 1 : 0, name, email, hash]);
      await saveLinks(c, id, names, b);
    });
    clearAuthCache();
    if (!b.active || hash) { await endAllSessions(id); clearUserFailures(id); }
    res.json({ ok: true });
  }));
}
