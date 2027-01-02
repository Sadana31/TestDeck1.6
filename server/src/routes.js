import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { auth, clearAuthCache, clearFailures, endAllSessions, endSession, getRole, getUserRole, lockedFor, need, scopeSql, seesAllResults, recordFailure, startSession, throttleKey, validUser } from './auth.js';
import { adminRoutes } from './admin.js';
import { ldapAuthenticate } from './ldap.js';
import { notifyResult, sendRunSummary } from './mailer.js';
import { verifyPassword } from './passwords.js';
import { allSettings, readConfig, saveSettings } from './settings.js';
import { query, tx } from './db.js';
import { UPLOAD_DIR } from './files.js';
import { fail, stats, wrap } from './middleware.js';
import { M } from './messages.js';
import { buildWorkbook, casesToRows, exportHeaders, HEADERS, readRows, rowsToCases } from './excel.js';
import { log, setLogLimits } from './logger.js';
import { takeSnapshot } from './snapshots.js';
import { runRoutes } from './runs.js';
import { generatePassword, hashPassword } from './passwords.js';
import { sendNewPassword } from './mailer.js';

const COLOR = /^#[0-9a-fA-F]{6}$/;
const LANDING = ['dashboard', 'test-cases', 'execution'];
const sum = (cond) => `SUM(CASE WHEN ${cond} THEN 1 ELSE 0 END)`;

// Cycle status is derived from its results, so it can never drift out of sync.
const CYCLES = `
  SELECT c.id, c.code, s.code AS run_code, c.sprint_id, c.cycle_no, c.created_at, s.name AS sprint, s.assignee, c.completed_at, s.completed_at AS run_completed_at,
    CASE WHEN c.completed_at IS NOT NULL OR s.completed_at IS NOT NULL THEN 1 ELSE 0 END AS locked,
    COUNT(r.id) AS total,
    ${sum("r.status='Pass'")} AS pass, ${sum("r.status='Fail'")} AS fail, ${sum("r.status='Blocked'")} AS blocked,
    ${sum("r.status='Running'")} AS running, ${sum("r.status='Not Run'")} AS not_run,
    CASE WHEN c.completed_at IS NOT NULL OR s.completed_at IS NOT NULL THEN 'Completed'
         WHEN ${sum("r.status <> 'Not Run'")} = 0 THEN 'Not Started'
         ELSE 'In Progress' END AS status
  FROM cycles c JOIN sprints s ON s.id=c.sprint_id LEFT JOIN results r ON r.cycle_id=c.id`;
const GROUP = ' GROUP BY c.id, c.code, s.code, c.sprint_id, c.cycle_no, c.created_at, s.name, s.assignee, c.completed_at, s.completed_at ORDER BY c.id DESC';

const TEST_CASES = `
  SELECT t.id, dbo.fnTcCode(t.id) AS tc_code, t.application_id, t.module_id, t.description, t.expected_result, t.status, t.story_url,
    t.created_by, t.updated_at, a.name AS application, t.type_id, ty.name AS type,
    (SELECT s.id, s.action, s.expected FROM testSteps s WHERE s.test_case_id=t.id ORDER BY s.position FOR JSON PATH) AS steps,
    (SELECT COUNT(*) FROM attachments x WHERE x.test_case_id=t.id
       OR x.test_step_id IN (SELECT id FROM testSteps WHERE test_case_id=t.id)) AS attachment_count
  FROM testCases t JOIN applications a ON a.id=t.application_id LEFT JOIN testTypes ty ON ty.id=t.type_id`;
const withSteps = (rows) => rows.map((r) => ({ ...r, steps: JSON.parse(r.steps || '[]') }));

const MODULE_PATHS = `;WITH p AS (
    SELECT id, CAST(name AS nvarchar(max)) AS path FROM modules WHERE parent_id IS NULL
    UNION ALL SELECT m.id, CAST(p.path + N' > ' + m.name AS nvarchar(max)) FROM modules m JOIN p ON m.parent_id=p.id)`;

const insertId = async (c, text, params) => (await c.query(`${text}; SELECT CAST(SCOPE_IDENTITY() AS int) AS id;`, params)).rows[0].id;

// File rows go first, then the owner; the file names come back so the files can be removed after commit.
async function purgeAttachments(c, cond, params) {
  const names = (await c.query(`SELECT stored_name FROM attachments WHERE ${cond}`, params)).rows.map((r) => r.stored_name);
  if (names.length) await c.query(`DELETE FROM attachments WHERE ${cond}`, params);
  return names;
}
const removeFiles = (names) => Promise.all(names.map((n) => unlink(path.join(UPLOAD_DIR, n)).catch(() => {})));
const STEPS_OF_TC = 'SELECT id FROM testSteps WHERE test_case_id=@p1';
const attachmentsOfSteps = (ids) => `test_step_id IN (${ids}) OR result_step_id IN (SELECT id FROM resultSteps WHERE test_step_id IN (${ids}))`;

async function saveTestCase(c, id, b, req) {
  const description = String(b.description || '').trim();
  if (!description) throw fail(400, M.descRequired);
  if (!b.application_id) throw fail(400, M.appRequired);
  if (req?.appIds && !req.appIds.includes(Number(b.application_id))) throw fail(403, M.noAppAccess);
  const story = String(b.story_url || '').trim();
  if (story && !/^https?:\/\/\S+$/i.test(story)) throw fail(400, M.storyInvalid);
  const vals = [b.application_id, b.module_id || null, description, b.expected_result || '', b.status || 'Draft', b.type_id || null, story.slice(0, 500) || null];
  // Only a reviewer (tc.review) can move a test case to Reviewed.
  if (req?.role && vals[4] === 'Reviewed' && !req.role.perms.includes('tc.review')) {
    const was = id ? (await c.query('SELECT status FROM testCases WHERE id=@p1', [id])).rows[0]?.status : null;
    if (was !== 'Reviewed') throw fail(403, M.reviewNeeded);
  }
  let tcId = id;
  if (id) {
    const u = await c.query(`UPDATE testCases SET application_id=@p1, module_id=@p2, description=@p3, expected_result=@p4,
      status=@p5, type_id=@p6, story_url=@p7, updated_at=SYSUTCDATETIME() WHERE id=@p8`, [...vals, id]);
    if (!u.rowCount) throw fail(404, M.notFound);
  } else {
    // The prefix (default: the application's short form) only matters now, while the test case is added. The number counts up per prefix.
    const app = (await c.query('SELECT short_code FROM applications WHERE id=@p1', [b.application_id])).rows[0];
    if (!app) throw fail(400, M.appRequired);
    const prefix = String(b.prefix || '').trim().toUpperCase() || app.short_code;
    if (!/^[A-Z0-9]{1,10}$/.test(prefix)) throw fail(400, M.shortInvalid);
    const digits = Number((await c.query(`SELECT setting_value FROM settings WHERE setting_key='tc_digits'`)).rows[0]?.setting_value) || 4;
    const top = (await c.query(`SELECT ISNULL(MAX(TRY_CAST(SUBSTRING(tc_code, LEN(@p1) + 2, 20) AS int)), 0) AS n FROM testCases WITH (UPDLOCK, HOLDLOCK)
      WHERE tc_code LIKE @p1 + N'-%'`, [prefix])).rows[0].n;
    const code = `${prefix}-${String(top + 1).padStart(digits, '0')}`;
    tcId = await insertId(c, 'INSERT INTO testCases (application_id,module_id,description,expected_result,status,type_id,story_url,tc_code) VALUES (@p1,@p2,@p3,@p4,@p5,@p6,@p7,@p8)', [...vals, code]);
  }
  // Existing steps are updated in place so their attachments survive.
  const steps = [];
  for (const [i, s] of (Array.isArray(b.steps) ? b.steps : []).entries()) {
    const args = [i + 1, String(s.action || ''), String(s.expected || '')];
    let stepId = null;
    if (s.id) {
      const u = await c.query('UPDATE testSteps SET position=@p1, action=@p2, expected=@p3 WHERE id=@p4 AND test_case_id=@p5', [...args, s.id, tcId]);
      if (u.rowCount) stepId = s.id;
    }
    stepId ||= await insertId(c, 'INSERT INTO testSteps (position,action,expected,test_case_id) VALUES (@p1,@p2,@p3,@p4)', [...args, tcId]);
    steps.push({ id: stepId, position: i + 1, action: args[1], expected: args[2] });
  }
  const keep = JSON.stringify(steps.map((s) => s.id));
  const gone = `SELECT id FROM testSteps WHERE test_case_id=@p1 AND id NOT IN (SELECT CAST(value AS int) FROM OPENJSON(@p2))`;
  const files = await purgeAttachments(c, attachmentsOfSteps(gone), [tcId, keep]);
  await c.query('DELETE FROM testSteps WHERE test_case_id=@p1 AND id NOT IN (SELECT CAST(value AS int) FROM OPENJSON(@p2))', [tcId, keep]);
  const tc = (await c.query('SELECT id, dbo.fnTcCode(id) AS tc_code, application_id, module_id, description, expected_result, status, type_id, story_url FROM testCases WHERE id=@p1', [tcId])).rows[0];
  return { ...tc, steps, _files: files };
}

// First three characters of the name; if another application of the project already has them, a number is added (ABC2, ABC3 ...).
async function freeShort(c, projectId, name) {
  const base = (name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || 'APP').toUpperCase();
  for (let n = 1; n < 100; n++) {
    const code = n === 1 ? base : `${base}${n}`;
    if (!(await c.query('SELECT 1 AS x FROM applications WHERE project_id=@p1 AND short_code=@p2', [projectId, code])).rows.length) return code;
  }
  return base;
}

async function ensureStructure(c, appName, pathText) {
  let app = (await c.query('SELECT id FROM applications WHERE name=@p1', [appName])).rows[0];
  if (!app) {
    const project = (await c.query('SELECT TOP 1 id FROM projects ORDER BY id')).rows[0];
    app = { id: await insertId(c, 'INSERT INTO applications (name, project_id, short_code) VALUES (@p1,@p2,@p3)', [appName, project.id, await freeShort(c, project.id, appName)]) };
  }
  let parent = null;
  for (const name of pathText.split('>').map((s) => s.trim()).filter(Boolean)) {
    const m = (await c.query('SELECT id FROM modules WHERE application_id=@p1 AND ISNULL(parent_id,0)=ISNULL(@p2,0) AND name=@p3', [app.id, parent, name])).rows[0];
    parent = m ? m.id : await insertId(c, 'INSERT INTO modules (application_id,parent_id,name) VALUES (@p1,@p2,@p3)', [app.id, parent, name]);
  }
  return { application_id: app.id, module_id: parent };
}

// Obsolete test cases are never added to a cycle.
async function newCycle(c, sprintId, user) {
  const id = await insertId(c, `INSERT INTO cycles (sprint_id, cycle_no, created_by, code)
    SELECT @p1, x.n, @p2, (SELECT code FROM sprints WHERE id=@p1) + N'-C' + CAST(x.n AS nvarchar(10))
    FROM (SELECT ISNULL(MAX(cycle_no),0)+1 AS n FROM cycles WHERE sprint_id=@p1) x`, [sprintId, user]);
  const added = await c.query(`INSERT INTO results (cycle_id, test_case_id, environment_id, os_id, device_id, assignee)
    SELECT @p1, l.test_case_id, sp.environment_id, sp.os_id, sp.device_id, sp.assignee FROM sprintTestCases l JOIN testCases t ON t.id=l.test_case_id
    JOIN sprints sp ON sp.id=l.sprint_id
    WHERE l.sprint_id=@p2 AND t.status <> N'Obsolete'`, [id, sprintId]);
  if (!added.rowCount) throw fail(400, M.noActiveCases);
  return id;
}

const userTheme = async (userid) => {
  try { return JSON.parse((await query('SELECT theme FROM users WHERE userid=@p1', [userid])).rows[0]?.theme || '{}'); } catch { return {}; }
};
const profile = (a, role) => ({ userid: a.userid, display_name: a.display_name || '', email: a.email || '', auth_type: a.auth_type, must_change: !!a.must_change,
  lang: a.lang || null, role: role.name, roles: role.names || [role.name], role_label: role.label, perms: role.perms, landing: role.landing });

// No login needed: configuration for the login screen, and login itself.
export function publicRoutes(router) {
  router.get('/settings', wrap(async (req, res) => res.json(await readConfig())));
  router.post('/login', wrap(async (req, res) => {
    const userid = String(req.body?.userid || '').trim(), password = String(req.body?.password || '');
    const key = throttleKey(req, userid);
    const wait = lockedFor(key);
    if (wait) { log.warn(`Login blocked (too many attempts) for '${userid}' from ${req.ip}`); throw fail(429, M.locked(wait)); }
    const bad = () => { recordFailure(key); log.warn(`Login failed for '${userid}' from ${req.ip}`); return fail(401, M.badLogin); };
    if (!validUser(userid) || !password) throw bad();
    let u = (await query('SELECT userid, role_name, active, auth_type, password_hash, must_change, display_name, email, lang FROM users WHERE userid=@p1', [userid])).rows[0];
    let info = null;
    if (u?.auth_type === 'local') {
      if (!(await verifyPassword(password, u.password_hash))) throw bad();
    } else {
      const cfg = await allSettings();
      if (cfg.ldap_enabled !== '1') throw bad();
      info = await ldapAuthenticate(cfg, userid, password); // the directory decides; unknown users are created on first sign-in
      if (!info) throw bad();
      if (!u) {
        if (!(await getRole(cfg.ldap_default_role))) throw fail(403, M.noAccess);
        await query("INSERT INTO users (userid, role_name, auth_type, display_name, email) VALUES (@p1,@p2,'ldap',@p3,@p4)",
          [userid, cfg.ldap_default_role, info.name || null, info.email || null], userid);
        u = (await query('SELECT userid, role_name, active, auth_type, must_change, display_name, email, lang FROM users WHERE userid=@p1', [userid])).rows[0];
      }
    }
    if (!u.active) throw fail(403, M.userInactive);
    const role = await getUserRole(u.userid, u.role_name);
    if (!role) throw fail(403, M.noAccess);
    clearFailures(key);
    await query(`UPDATE users SET last_login=SYSUTCDATETIME(), display_name=ISNULL(NULLIF(@p2,N''), display_name), email=ISNULL(NULLIF(@p3,N''), email) WHERE userid=@p1`,
      [u.userid, info?.name || '', info?.email || ''], u.userid);
    await startSession(res, u.userid);
    res.json({ ...profile({ ...u, display_name: info?.name || u.display_name, email: info?.email || u.email }, role), theme: await userTheme(u.userid) });
  }));
  // Forgot password: a new random password is e-mailed to the address saved for that local user. The answer is always the same,
  // so nobody can use this to find out which user names exist.
  const forgot = new Map();
  router.post('/forgot-password', wrap(async (req, res) => {
    const who = String(req.body?.userid || '').trim();
    const key = req.ip; const now = Date.now();
    const hits = (forgot.get(key) || []).filter((t) => now - t < 3600e3);
    if (hits.length >= 5) throw fail(429, M.forgotLimit);
    forgot.set(key, [...hits, now]);
    if (validUser(who) || /^[^\s@]+@[^\s@]+$/.test(who)) {
      const u = (await query('SELECT userid, display_name, email, active FROM users WHERE auth_type=\'local\' AND active=1 AND email IS NOT NULL AND (userid=@p1 OR email=@p1)', [who])).rows;
      if (u.length === 1) {
        const pw = generatePassword();
        try {
          await sendNewPassword(u[0].email, u[0].display_name || u[0].userid, pw); // only change the password when the mail was sent
          await query('UPDATE users SET password_hash=@p2, must_change=1 WHERE userid=@p1', [u[0].userid, await hashPassword(pw)], 'system');
          await endAllSessions(u[0].userid);
        } catch (e) { console.error('Forgot password: could not send the e-mail:', e.message); }
      }
    }
    res.json({ ok: true });
  }));
  router.post('/logout', wrap(async (req, res) => { await endSession(req, res); res.json({ ok: true }); }));
}

export function privateRoutes(router) {
  const q = (req, sql, params) => query(sql, params, req.user);
  router.use(auth);

  router.get('/me', wrap(async (req, res) => res.json({ ...profile(req.account, req.role), theme: await userTheme(req.user) })));
  adminRoutes(router);

  // ---- Settings screens (admin)
  const admin = need('settings');
  router.put('/admin/general', admin, wrap(async (req, res) => {
    const { company_name, tc_prefix, tc_digits, snapshot_time, log_keep, log_max_mb } = req.body;
    const name = String(company_name || '').trim();
    if (!name) throw fail(400, M.companyRequired);
    if (!/^\S{0,20}$/.test(tc_prefix ?? '')) throw fail(400, M.prefixInvalid);
    if (!/^[1-8]$/.test(String(tc_digits))) throw fail(400, M.digitsInvalid);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(snapshot_time || '')) throw fail(400, M.timeInvalid);
    const keep = Number(log_keep), mb = Number(log_max_mb);
    if (!(Number.isInteger(keep) && keep >= 1 && keep <= 100 && mb >= 1 && mb <= 500)) throw fail(400, M.logInvalid);
    await tx(req.user, (c) => saveSettings(c, { company_name: name, tc_prefix, tc_digits: String(tc_digits), snapshot_time, log_keep: String(keep), log_max_mb: String(mb) }));
    setLogLimits({ maxMb: mb, keep });
    log.info(`Settings changed by ${req.user}: log files kept=${keep}, max size=${mb} MB`);
    res.json(await readConfig());
  }));
  router.put('/admin/colors', admin, wrap(async (req, res) => {
    const list = [['reviewStatuses', req.body.review || {}], ['runStatuses', req.body.run || {}]];
    if (list.some(([, m]) => Object.values(m).some((v) => !COLOR.test(v)))) throw fail(400, M.colorInvalid);
    await tx(req.user, async (c) => {
      for (const [table, colors] of list) for (const [name, color] of Object.entries(colors)) await c.query(`UPDATE ${table} SET color=@p2 WHERE name=@p1`, [name, color]);
    });
    res.json(await readConfig());
  }));

  router.get('/admin/permissions', admin, wrap(async (req, res) => res.json((await q(req, 'SELECT code, label FROM permissions ORDER BY label')).rows)));
  router.get('/admin/roles', admin, wrap(async (req, res) => {
    const roles = (await q(req, 'SELECT name, label, landing_page, is_system FROM roles ORDER BY label')).rows;
    const perms = (await q(req, 'SELECT role_name, permission_code FROM rolePermissions')).rows;
    res.json(roles.map((r) => ({ ...r, perms: perms.filter((p) => p.role_name === r.name).map((p) => p.permission_code) })));
  }));
  const roleBody = (b) => {
    const label = String(b.label || '').trim();
    if (!label) throw fail(400, M.nameRequired);
    if (!LANDING.includes(b.landing_page)) throw fail(400, M.landingInvalid);
    return { label, landing: b.landing_page, perms: [...new Set(b.perms || [])] };
  };
  const setPerms = async (c, name, perms) => {
    await c.query('DELETE FROM rolePermissions WHERE role_name=@p1', [name]);
    await c.query('INSERT INTO rolePermissions (role_name, permission_code) SELECT @p1, code FROM permissions WHERE code IN (SELECT value FROM OPENJSON(@p2))', [name, JSON.stringify(perms)]);
  };
  router.post('/admin/roles', admin, wrap(async (req, res) => {
    const name = String(req.body.name || '').trim();
    if (!/^[A-Za-z0-9_]{1,40}$/.test(name)) throw fail(400, M.roleNameInvalid);
    const b = roleBody(req.body);
    await tx(req.user, async (c) => {
      await c.query('INSERT INTO roles (name, label, landing_page) VALUES (@p1,@p2,@p3)', [name, b.label, b.landing]);
      await setPerms(c, name, b.perms);
    });
    clearAuthCache();
    res.status(201).json({ ok: true });
  }));
  router.put('/admin/roles/:name', admin, wrap(async (req, res) => {
    const b = roleBody(req.body);
    const perms = req.params.name === 'admin' ? (await q(req, 'SELECT code FROM permissions')).rows.map((r) => r.code) : b.perms;
    await tx(req.user, async (c) => {
      const u = await c.query('UPDATE roles SET label=@p2, landing_page=@p3 WHERE name=@p1', [req.params.name, b.label, b.landing]);
      if (!u.rowCount) throw fail(404, M.notFound);
      await setPerms(c, req.params.name, perms);
    });
    clearAuthCache();
    res.json({ ok: true });
  }));
  router.delete('/admin/roles/:name', admin, wrap(async (req, res) => {
    const r = (await q(req, 'SELECT is_system FROM roles WHERE name=@p1', [req.params.name])).rows[0];
    if (!r) throw fail(404, M.notFound);
    if (r.is_system) throw fail(409, M.roleSystem);
    if ((await q(req, 'SELECT 1 AS x FROM users WHERE role_name=@p1', [req.params.name])).rows.length) throw fail(409, M.roleHasUsers);
    await q(req, 'DELETE FROM roles WHERE name=@p1', [req.params.name]);
    clearAuthCache();
    res.json({ ok: true });
  }));

  router.get('/admin/snapshots', admin, wrap(async (req, res) =>
    res.json((await q(req, 'SELECT TOP 30 id, taken_at, file_name, status, message, taken_by FROM snapshotLog ORDER BY id DESC')).rows)));
  router.post('/admin/snapshots', admin, wrap(async (req, res) => res.status(201).json({ file: await takeSnapshot(req.user) })));

  // ---- applications, modules and sub modules
  router.get('/tree', wrap(async (req, res) => {
    const apps = (await q(req, `SELECT id, project_id, name, short_code FROM applications WHERE 1=1${scopeSql(req, 'id')} ORDER BY name`)).rows;
    const projects = (await q(req, 'SELECT id, name, code FROM projects ORDER BY name')).rows
      .filter((p) => !req.appIds || apps.some((a) => a.project_id === p.id));
    res.json({
      projects, applications: apps,
      modules: (await q(req, `SELECT id, application_id, parent_id, name FROM modules WHERE 1=1${scopeSql(req, 'application_id')} ORDER BY name`)).rows,
    });
  }));
  const nameOf = (req) => { const n = String(req.body.name || '').trim(); if (!n) throw fail(400, M.nameRequired); return n; };
  // Short form: 1-10 letters or digits, upper case. Default = first three characters of the name.
  const shortOf = (req, name) => {
    const raw = String(req.body.short_code ?? '').trim() || name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3);
    if (!/^[A-Za-z0-9]{1,10}$/.test(raw)) throw fail(400, M.shortInvalid);
    return raw.toUpperCase();
  };
  // Friendly duplicate messages (the database also enforces these rules).
  const unique = async (req, sql, params, message) => { if ((await q(req, sql, params)).rows.length) throw fail(409, message); };
  router.post('/projects', need('struct.write'), wrap(async (req, res) => {
    const name = nameOf(req), code = shortOf(req, name);
    await unique(req, 'SELECT 1 AS x FROM projects WHERE name=@p1', [name], M.projectExists);
    res.status(201).json({ id: await tx(req.user, (c) => insertId(c, 'INSERT INTO projects (name, code) VALUES (@p1,@p2)', [name, code])), name, code });
  }));
  router.put('/projects/:id', need('struct.write'), wrap(async (req, res) => {
    const name = nameOf(req), code = shortOf(req, name);
    await unique(req, 'SELECT 1 AS x FROM projects WHERE name=@p1 AND id<>@p2', [name, req.params.id], M.projectExists);
    if (!(await q(req, 'UPDATE projects SET name=@p1, code=@p2 WHERE id=@p3', [name, code, req.params.id])).rowCount) throw fail(404, M.notFound);
    res.json({ id: Number(req.params.id), name, code });
  }));
  router.delete('/projects/:id', need('struct.delete'), wrap(async (req, res) => {
    try {
      await tx(req.user, async (c) => {
        await c.query('DELETE FROM userProjects WHERE project_id=@p1', [req.params.id]);
        await c.query('DELETE FROM projects WHERE id=@p1', [req.params.id]);
      });
    } catch (e) { throw e.number === 547 ? fail(409, M.projectNotEmpty) : e; }
    res.json({ ok: true });
  }));
  router.post('/applications', need('struct.write'), wrap(async (req, res) => {
    const name = nameOf(req), code = shortOf(req, name);
    if (!req.body.project_id) throw fail(400, M.projectRequired);
    await unique(req, 'SELECT 1 AS x FROM applications WHERE project_id=@p1 AND name=@p2', [req.body.project_id, name], M.appExists);
    await unique(req, 'SELECT 1 AS x FROM applications WHERE project_id=@p1 AND short_code=@p2', [req.body.project_id, code], M.shortTaken);
    res.status(201).json({ id: await tx(req.user, (c) => insertId(c, 'INSERT INTO applications (name, project_id, short_code) VALUES (@p1,@p2,@p3)', [name, req.body.project_id, code])), name, short_code: code, project_id: req.body.project_id });
  }));
  router.put('/applications/:id', need('struct.write'), wrap(async (req, res) => {
    const name = nameOf(req), code = shortOf(req, name);
    await unique(req, 'SELECT 1 AS x FROM applications WHERE name=@p1 AND id<>@p2 AND project_id=(SELECT project_id FROM applications WHERE id=@p2)', [name, req.params.id], M.appExists);
    await unique(req, 'SELECT 1 AS x FROM applications WHERE short_code=@p1 AND id<>@p2 AND project_id=(SELECT project_id FROM applications WHERE id=@p2)', [code, req.params.id], M.shortTaken);
    if (!(await q(req, 'UPDATE applications SET name=@p1, short_code=@p2 WHERE id=@p3', [name, code, req.params.id])).rowCount) throw fail(404, M.notFound);
    res.json({ id: Number(req.params.id), name, short_code: code });
  }));
  router.delete('/applications/:id', need('struct.delete'), wrap(async (req, res) => {
    await tx(req.user, async (c) => {
      await c.query('DELETE FROM userApps WHERE application_id=@p1', [req.params.id]);
      await c.query('DELETE FROM applications WHERE id=@p1', [req.params.id]);
    });
    res.json({ ok: true });
  }));
  router.post('/modules', need('struct.write'), wrap(async (req, res) => {
    const { application_id, parent_id } = req.body;
    if (!application_id) throw fail(400, M.appRequired);
    const name = nameOf(req);
    await unique(req, 'SELECT 1 AS x FROM modules WHERE application_id=@p1 AND ISNULL(parent_id,0)=ISNULL(@p2,0) AND name=@p3', [application_id, parent_id || null, name], M.moduleExists);
    const id = await tx(req.user, (c) => insertId(c, 'INSERT INTO modules (application_id,parent_id,name) VALUES (@p1,@p2,@p3)', [application_id, parent_id || null, name]));
    res.status(201).json({ id, application_id, parent_id: parent_id || null, name });
  }));
  router.put('/modules/:id', need('struct.write'), wrap(async (req, res) => {
    const name = nameOf(req);
    await unique(req, 'SELECT 1 AS x FROM modules m WHERE m.name=@p1 AND m.id<>@p2 AND EXISTS (SELECT 1 FROM modules s WHERE s.id=@p2 AND s.application_id=m.application_id AND ISNULL(s.parent_id,0)=ISNULL(m.parent_id,0))', [name, req.params.id], M.moduleExists);
    if (!(await q(req, 'UPDATE modules SET name=@p1 WHERE id=@p2', [name, req.params.id])).rowCount) throw fail(404, M.notFound);
    res.json({ id: Number(req.params.id), name });
  }));
  router.delete('/modules/:id', need('struct.delete'), wrap(async (req, res) => {
    await q(req, 'DELETE FROM modules WHERE id=@p1', [req.params.id]);
    res.json({ ok: true });
  }));

  // ---- test cases
  // Filters shared by the list, the "select everything that matches" call and the pickers.
  const tcFilter = (b, req) => {
    const where = [], params = []; let cte = '';
    const add = (v) => { params.push(v); return `@p${params.length}`; };
    if (b.status) where.push(`t.status=${add(String(b.status))}`);
    if (b.type === 'none') where.push('t.type_id IS NULL'); else if (b.type) where.push(`t.type_id=${add(Number(b.type))}`);
    if (b.project_id) where.push(`a.project_id=${add(Number(b.project_id))}`);
    if (b.application_id) where.push(`t.application_id=${add(Number(b.application_id))}`);
    if (b.module_id) {
      cte = `;WITH mp AS (SELECT id FROM modules WHERE id=${add(Number(b.module_id))} UNION ALL SELECT m.id FROM modules m JOIN mp ON m.parent_id=mp.id) `;
      where.push('t.module_id IN (SELECT id FROM mp)');
    }
    if (b.search) { const p = add('%' + String(b.search).trim().replace(/[%_[]/g, (x) => '[' + x + ']') + '%'); where.push(`(t.description LIKE ${p} OR t.expected_result LIKE ${p} OR dbo.fnTcCode(t.id) LIKE ${p})`); }
    return { cte, where: ' WHERE 1=1' + where.map((w) => ' AND ' + w).join('') + (req ? scopeSql(req, 't.application_id') : ''), params };
  };
  const FROM_TC = ' FROM testCases t JOIN applications a ON a.id=t.application_id LEFT JOIN testTypes ty ON ty.id=t.type_id';
  router.get('/test-cases', wrap(async (req, res) => {
    if (!req.query.page) return res.json(withSteps((await q(req, TEST_CASES + ' WHERE 1=1' + scopeSql(req, 't.application_id') + ' ORDER BY t.id')).rows));
    const f = tcFilter(req.query, req);
    const size = Math.min(200, Math.max(1, Number(req.query.pageSize) || 25)), page = Math.max(1, Number(req.query.page) || 1);
    const total = (await q(req, `${f.cte}SELECT COUNT(*) AS n${FROM_TC}${f.where}`, f.params)).rows[0].n;
    const rows = (await q(req, `${f.cte}${TEST_CASES}${f.where} ORDER BY t.id OFFSET ${(page - 1) * size} ROWS FETCH NEXT ${size} ROWS ONLY`, f.params)).rows;
    res.json({ rows: withSteps(rows), total, page, pageSize: size });
  }));
  // Light list for pickers (no steps) and the ids of everything that matches a filter.
  router.get('/test-cases/lite', wrap(async (req, res) => {
    const f = tcFilter(req.query, req);
    const size = Math.min(200, Math.max(1, Number(req.query.pageSize) || 25)), page = Math.max(1, Number(req.query.page) || 1);
    const total = (await q(req, `${f.cte}SELECT COUNT(*) AS n${FROM_TC}${f.where}`, f.params)).rows[0].n;
    const rows = (await q(req, `${f.cte}SELECT t.id, dbo.fnTcCode(t.id) AS tc_code, t.description, t.status, t.application_id, t.module_id, a.name AS application, ty.name AS type${FROM_TC}${f.where}
      ORDER BY t.id OFFSET ${(page - 1) * size} ROWS FETCH NEXT ${size} ROWS ONLY`, f.params)).rows;
    res.json({ rows, total });
  }));
  router.get('/test-cases/counts', wrap(async (req, res) =>
    res.json((await q(req, 'SELECT application_id, module_id, COUNT(*) AS n FROM testCases t WHERE 1=1' + scopeSql(req, 't.application_id') + ' GROUP BY application_id, module_id')).rows)));
  // Steps of one test case, for "import steps from another test case".
  router.get('/test-cases/:id/steps', wrap(async (req, res) => {
    const ok = (await q(req, 'SELECT 1 AS x FROM testCases t WHERE t.id=@p1' + scopeSql(req, 't.application_id'), [req.params.id])).rows.length;
    if (!ok) throw fail(404, M.notFound);
    res.json((await q(req, 'SELECT id, position, action, expected FROM testSteps WHERE test_case_id=@p1 ORDER BY position', [req.params.id])).rows);
  }));
  router.get('/test-cases/ids', wrap(async (req, res) => {
    const f = tcFilter(req.query, req);
    res.json({ ids: (await q(req, `${f.cte}SELECT TOP 5000 t.id${FROM_TC}${f.where} ORDER BY t.id`, f.params)).rows.map((x) => x.id) });
  }));
  router.post('/test-cases', need('tc.write'), wrap(async (req, res) => {
    const { _files, ...tc } = await tx(req.user, (c) => saveTestCase(c, null, req.body, req));
    res.status(201).json(tc);
  }));
  router.put('/test-cases/:id', need('tc.write'), wrap(async (req, res) => {
    const { _files, ...tc } = await tx(req.user, (c) => saveTestCase(c, req.params.id, req.body, req));
    await removeFiles(_files);
    res.json(tc);
  }));
  const deleteCase = async (user, id) => {
    let files;
    try {
      files = await tx(user, async (c) => {
        const names = await purgeAttachments(c, `test_case_id=@p1 OR ${attachmentsOfSteps(STEPS_OF_TC)}`, [id]);
        await c.query('DELETE FROM testSuiteCases WHERE test_case_id=@p1', [id]);
        await c.query('DELETE FROM testCases WHERE id=@p1', [id]);
        return names;
      });
    } catch (e) { throw e.number === 547 ? fail(409, M.tcInUse) : e; }
    await removeFiles(files);
  };
  router.delete('/test-cases/:id', need('tc.delete'), wrap(async (req, res) => { await deleteCase(req.user, req.params.id); res.json({ ok: true }); }));
  // Bulk status change (for example Draft -> Reviewed) for the ticked test cases.
  router.post('/test-cases/bulk-status', wrap(async (req, res) => {
    if (!req.role.perms.includes('tc.write') && !req.role.perms.includes('tc.review')) throw fail(403, M.forbidden(req.role.label));
    const ids = [...new Set((req.body?.ids || []).map(Number).filter(Number.isInteger))].slice(0, 1000);
    const status = String(req.body?.status || '');
    if (!ids.length) throw fail(400, M.statusInvalid);
    const updated = await tx(req.user, async (c) => {
      if (!(await c.query('SELECT 1 AS x FROM reviewStatuses WHERE name=@p1', [status])).rows.length) throw fail(400, M.statusInvalid);
      if (status === 'Reviewed' && !req.role.perms.includes('tc.review')) throw fail(403, M.reviewNeeded);
      return (await c.query(`UPDATE testCases SET status=@p1 WHERE id IN (SELECT CAST(value AS int) FROM OPENJSON(@p2))${scopeSql(req, 'application_id')}`, [status, JSON.stringify(ids)])).rowCount;
    });
    res.json({ updated });
  }));
  // Bulk delete: administrators only. Cases used in a test run are skipped and reported.
  router.post('/test-cases/bulk-delete', need('tc.delete'), wrap(async (req, res) => {
    if (!(req.role.names || [req.role.name]).includes('admin')) throw fail(403, M.adminOnly);
    const ids = [...new Set((req.body?.ids || []).map(Number).filter(Number.isInteger))].slice(0, 500);
    const skipped = []; let deleted = 0;
    for (const id of ids) {
      try { await deleteCase(req.user, id); deleted++; } catch (e) { if (e.status === 409 || e.statusCode === 409) skipped.push(id); else throw e; }
    }
    res.json({ deleted, skipped });
  }));
  // Files of a test case and of its steps (the expected screenshots).
  router.get('/test-cases/:id/attachments', wrap(async (req, res) => {
    res.json((await q(req, `SELECT id, test_case_id, test_step_id, file_name, mime_type, size_bytes FROM attachments
      WHERE test_case_id=@p1 OR test_step_id IN (${STEPS_OF_TC}) ORDER BY id`, [req.params.id])).rows);
  }));

  // ---- Excel
  router.get('/export.xlsx', wrap(async (req, res) => {
    const template = !!req.query.template;
    const sql = `${MODULE_PATHS} SELECT dbo.fnTcCode(t.id) AS tc_code, a.name AS application, ISNULL(p.path, N'') AS module_path, t.description,
      t.expected_result, t.status, ty.name AS type, (SELECT s.action, s.expected FROM testSteps s WHERE s.test_case_id=t.id ORDER BY s.position FOR JSON PATH) AS steps
      FROM testCases t JOIN applications a ON a.id=t.application_id LEFT JOIN testTypes ty ON ty.id=t.type_id LEFT JOIN p ON p.id=t.module_id ORDER BY t.id`;
    const cases = template ? [] : withSteps((await q(req, sql)).rows);
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${template ? 'test-case-template' : 'test-cases'}.xlsx"` });
    res.send(await buildWorkbook(template ? exportHeaders().slice(1) : exportHeaders(), casesToRows(cases, !template)));
  }));
  router.post('/import', need('tc.write'), (req, res, next) => router.rawBody(req, res, next), wrap(async (req, res) => {
    if (!req.body?.length) throw fail(400, M.noFile);
    let rows;
    try { rows = await readRows(req.body); } catch { throw fail(400, M.badXlsx); }
    const { cases, errors } = rowsToCases(rows);
    const valid = new Map((await q(req, 'SELECT name FROM reviewStatuses')).rows.map((r) => [r.name.toLowerCase(), r.name]));
    cases.forEach((t) => { const s = valid.get(t.status.toLowerCase()); s ? (t.status = s) : errors.push(`Row ${t.line}: unknown status "${t.status}"`); });
    const types = new Map((await q(req, 'SELECT id, name FROM testTypes')).rows.map((x) => [x.name.toLowerCase(), x.id]));
    cases.forEach((t) => { if (!t.type) return; const id = types.get(t.type.toLowerCase()); id ? (t.type_id = id) : errors.push(`Row ${t.line}: unknown type "${t.type}"`); });
    if (errors.length) throw fail(400, M.importNothing(errors.slice(0, 10).join('; '), Math.max(0, errors.length - 10)));
    await tx(req.user, async (c) => {
      for (const t of cases) await saveTestCase(c, null, { ...t, ...(await ensureStructure(c, t.application, t.modulePath)) }, req);
    });
    res.json({ created: cases.length });
  }));

  // ---- sprints, cycles, results
  runRoutes(router, { CYCLES, GROUP, insertId, newCycle, q });
  router.delete('/sprints/:id', need('sprint.delete'), wrap(async (req, res) => {
    const files = await tx(req.user, async (c) => {
      const names = await purgeAttachments(c, `result_id IN (SELECT r.id FROM results r JOIN cycles c ON c.id=r.cycle_id WHERE c.sprint_id=@p1)
        OR result_step_id IN (SELECT rs.id FROM resultSteps rs JOIN results r ON r.id=rs.result_id JOIN cycles c ON c.id=r.cycle_id WHERE c.sprint_id=@p1)`, [req.params.id]);
      await c.query('DELETE FROM sprints WHERE id=@p1', [req.params.id]);
      return names;
    });
    await removeFiles(files);
    res.json({ ok: true });
  }));
  // Starting a cycle while an earlier one is unfinished needs { force: true }.
  router.post('/sprints/:id/cycles', need('sprint.write'), wrap(async (req, res) => {
    res.status(201).json(await tx(req.user, async (c) => {
      const open = (await c.query(`${CYCLES} WHERE c.sprint_id=@p1${GROUP}`, [req.params.id])).rows.filter((x) => x.status !== 'Completed');
      if (open.length && !req.body?.force) throw fail(409, M.cycleActive(open.map((x) => x.cycle_no).join(', ')), { code: 'CYCLE_ACTIVE' });
      return { cycle_id: await newCycle(c, req.params.id, req.user) };
    }));
  }));
  router.post('/cycles/:id/email', wrap(async (req, res) => {
    if (!req.role.perms.some((p) => ['sprint.write', 'execute'].includes(p))) throw fail(403, M.forbidden(req.role.label));
    res.json({ sent_to: await sendRunSummary(req.params.id) });
  }));
  router.get('/results/:id/steps', wrap(async (req, res) => {
    res.json((await q(req, `SELECT s.id AS step_id, s.position, s.action, s.expected, ISNULL(rs.actual, N'') AS actual
      FROM results r JOIN testSteps s ON s.test_case_id=r.test_case_id
      LEFT JOIN resultSteps rs ON rs.result_id=r.id AND rs.test_step_id=s.id
      WHERE r.id=@p1 ORDER BY s.position`, [req.params.id])).rows);
  }));
  // Actual screenshots of a result and of its steps.
  router.get('/results/:id/attachments', wrap(async (req, res) => {
    res.json((await q(req, `SELECT a.id, a.result_id, rs.test_step_id, a.file_name, a.mime_type, a.size_bytes
      FROM attachments a LEFT JOIN resultSteps rs ON rs.id=a.result_step_id
      WHERE a.result_id=@p1 OR rs.result_id=@p1 ORDER BY a.id`, [req.params.id])).rows);
  }));
  // ---- dashboard and monitoring
  router.get('/dashboard', wrap(async (req, res) => {
    const rows = async (sql) => (await q(req, sql)).rows;
    res.json({
      byReview: await rows('SELECT status AS label, COUNT(*) AS value FROM testCases GROUP BY status ORDER BY status'),
      byApplication: await rows(`SELECT a.name AS label, COUNT(t.id) AS value FROM applications a
        LEFT JOIN testCases t ON t.application_id=a.id GROUP BY a.id, a.name ORDER BY COUNT(t.id) DESC, a.name`),
      cycles: await rows(CYCLES + GROUP),
    });
  }));
  router.get('/monitor', need('settings'), wrap(async (req, res) => {
    const started = Date.now();
    await q(req, 'SELECT 1 AS ok');
    const dbMs = Date.now() - started;
    const running = (await q(req, `SELECT r.id, dbo.fnTcCode(t.id) AS tc_code, t.description, r.executed_by, s.name AS sprint, c.cycle_no,
      DATEDIFF(SECOND, r.started_at, SYSUTCDATETIME()) AS seconds
      FROM results r JOIN testCases t ON t.id=r.test_case_id JOIN cycles c ON c.id=r.cycle_id
      JOIN sprints s ON s.id=c.sprint_id WHERE r.status=N'Running' ORDER BY r.started_at`)).rows;
    res.json({ dbMs, uptime: Math.round(process.uptime()), requests: stats.requests, errors: stats.errors,
      avgMs: stats.requests ? Math.round(stats.totalMs / stats.requests) : 0, running });
  }));
}
