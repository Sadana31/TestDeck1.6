// v1.5: test suites, test runs with an assignee, completion/locking, statistics and the PDF report.
import { need, scopeSql, seesAllResults } from './auth.js';
import { query, tx } from './db.js';
import { fail, wrap } from './middleware.js';
import { M } from './messages.js';
import { notifyResult } from './mailer.js';
import { Pdf } from './pdf.js';

const can = (req, p) => req.role.perms.includes(p);
const DONE = ['Pass', 'Fail', 'Blocked'];
const EXE_PERM = "EXISTS (SELECT 1 FROM userRoles ur JOIN rolePermissions rp ON rp.role_name=ur.role_name AND rp.permission_code='execute' WHERE ur.userid=u.userid)";
const fmt = (s) => (s == null ? '-' : s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`);

export function runRoutes(router, { CYCLES, GROUP, insertId, newCycle, q }) {
  // Testers only see the test cases assigned to them (and the cycles that contain some).
  const mine = (req) => !seesAllResults(req.role);
  const cyclesFor = (req) => (mine(req) ? { sql: CYCLES.replace('LEFT JOIN results r ON r.cycle_id=c.id', `LEFT JOIN results r ON r.cycle_id=c.id AND r.assignee=N'${req.user}'`), group: GROUP.replace(' ORDER BY', ' HAVING COUNT(r.id) > 0 ORDER BY') } : { sql: CYCLES, group: GROUP });
  // ---- people who can be given a test run: active users whose role may execute
  router.get('/assignees', wrap(async (req, res) => res.json((await q(req, `SELECT u.userid, ISNULL(NULLIF(u.display_name, N''), u.userid) AS name
    FROM users u WHERE u.active=1 AND EXISTS (SELECT 1 FROM userRoles ur JOIN rolePermissions rp ON rp.role_name=ur.role_name AND rp.permission_code='execute' WHERE ur.userid=u.userid) ORDER BY name`)).rows)));

  // ---- test suites
  router.get('/suites', wrap(async (req, res) => res.json((await q(req, `SELECT s.id, s.name, s.description, s.requirement_id, s.created_by, s.created_at,
    (SELECT COUNT(*) FROM testSuiteCases x WHERE x.suite_id=s.id) AS case_count FROM testSuites s ORDER BY s.name`)).rows)));
  router.get('/suites/:id', wrap(async (req, res) => {
    const s = (await q(req, 'SELECT id, name, description FROM testSuites WHERE id=@p1', [req.params.id])).rows[0];
    if (!s) throw fail(404, M.notFound);
    const cases = (await q(req, `SELECT t.id, dbo.fnTcCode(t.id) AS tc_code, t.description, t.status, a.name AS application, ty.name AS type
      FROM testSuiteCases x JOIN testCases t ON t.id=x.test_case_id JOIN applications a ON a.id=t.application_id LEFT JOIN testTypes ty ON ty.id=t.type_id
      WHERE x.suite_id=@p1${scopeSql(req, 't.application_id')} ORDER BY t.id`, [req.params.id])).rows;
    res.json({ ...s, cases });
  }));
  const saveSuite = async (c, id, b) => {
    const name = String(b.name || '').trim(), desc = String(b.description || '').slice(0, 1000), req = String(b.requirement_id || '').trim().slice(0, 100) || null;
    const ids = [...new Set((b.testCaseIds || []).map(Number))].filter(Boolean);
    if (!name || !ids.length) throw fail(400, M.suiteNeeds);
    const notReviewed = (await c.query(`SELECT COUNT(*) AS n FROM testCases WHERE status<>N'Reviewed' AND id IN (SELECT CAST(value AS int) FROM OPENJSON(@p1))
      AND id NOT IN (SELECT test_case_id FROM testSuiteCases WHERE suite_id=@p2)`, [JSON.stringify(ids), id || 0])).rows[0].n; // cases already in the suite may keep any status
    if (notReviewed) throw fail(400, M.suiteReviewed);
    if (id) {
      if (!(await c.query('UPDATE testSuites SET name=@p1, description=@p2, requirement_id=@p4 WHERE id=@p3', [name, desc, id, req])).rowCount) throw fail(404, M.notFound);
      await c.query('DELETE FROM testSuiteCases WHERE suite_id=@p1', [id]);
    } else id = await insertId(c, 'INSERT INTO testSuites (name, description, requirement_id) VALUES (@p1,@p2,@p3)', [name, desc, req]);
    await c.query('INSERT INTO testSuiteCases (suite_id, test_case_id) SELECT @p1, id FROM testCases WHERE id IN (SELECT CAST(value AS int) FROM OPENJSON(@p2))', [id, JSON.stringify(ids)]);
    return { id, name };
  };
  router.post('/suites', need('tc.write'), wrap(async (req, res) => res.status(201).json(await tx(req.user, (c) => saveSuite(c, null, req.body || {})))));
  router.put('/suites/:id', need('tc.write'), wrap(async (req, res) => res.json(await tx(req.user, (c) => saveSuite(c, Number(req.params.id), req.body || {})))));
  router.delete('/suites/:id', need('tc.write'), wrap(async (req, res) => {
    await tx(req.user, async (c) => {
      await c.query('DELETE FROM sprintSuites WHERE suite_id=@p1', [req.params.id]);
      await c.query('DELETE FROM testSuites WHERE id=@p1', [req.params.id]);
    });
    res.json({ ok: true });
  }));

  // ---- test runs
  router.get('/sprints', wrap(async (req, res) => {
    res.json((await q(req, `SELECT s.id, s.code, s.name, s.created_by, s.created_at, s.assignee, ISNULL(NULLIF(u.display_name, N''), s.assignee) AS assignee_name,
      s.completed_at, s.environment_id, s.os_id, s.device_id, e.name AS environment, o.name AS os, d.name AS device,
      (SELECT COUNT(*) FROM sprintTestCases l WHERE l.sprint_id=s.id) AS test_count,
      (SELECT COUNT(*) FROM cycles c WHERE c.sprint_id=s.id) AS cycle_count,
      (SELECT STRING_AGG(x.name, N', ') FROM sprintSuites ss JOIN testSuites x ON x.id=ss.suite_id WHERE ss.sprint_id=s.id) AS suites,
      CASE WHEN s.completed_at IS NOT NULL THEN N'Completed'
           WHEN EXISTS (SELECT 1 FROM results r JOIN cycles c ON c.id=r.cycle_id WHERE c.sprint_id=s.id AND r.status <> N'Not Run') THEN N'In Progress'
           ELSE N'Not Started' END AS status
      FROM sprints s LEFT JOIN environments e ON e.id=s.environment_id LEFT JOIN operatingSystems o ON o.id=s.os_id LEFT JOIN devices d ON d.id=s.device_id
      LEFT JOIN users u ON u.userid=s.assignee
      WHERE 1=1${mine(req) ? ` AND EXISTS (SELECT 1 FROM results r JOIN cycles c ON c.id=r.cycle_id WHERE c.sprint_id=s.id AND r.assignee=N'${req.user}')` : ''} ORDER BY s.id DESC`)).rows);
  }));

  // One run per chosen operating system / device, all for the same person. Cases come from suites and from single picks, without duplicates.
  router.post('/sprints', need('sprint.write'), wrap(async (req, res) => {
    const b = req.body || {};
    const base = String(b.name || '').trim();
    const caseIds = [...new Set((b.testCaseIds || []).map(Number))].filter(Boolean);
    const suiteIds = [...new Set((b.suiteIds || []).map(Number))].filter(Boolean);
    if (!base || (!caseIds.length && !suiteIds.length)) throw fail(400, M.sprintNeeds);
    if (!b.assignee) throw fail(400, M.assigneeNeeded);
    const ok = (await q(req, `SELECT 1 AS x FROM users u WHERE u.userid=@p1 AND u.active=1 AND ${EXE_PERM}`, [String(b.assignee)])).rows.length;
    if (!ok) throw fail(400, M.assigneeInvalid);
    const oses = [...new Set((b.os_ids || (b.os_id ? [b.os_id] : [])).map(Number))].filter(Boolean);
    const devs = [...new Set((b.device_ids || (b.device_id ? [b.device_id] : [])).map(Number))].filter(Boolean);
    const combos = [];
    for (const o of oses.length ? oses : [null]) for (const d of devs.length ? devs : [null]) combos.push([o, d]);
    const names = async (table, id) => (id ? (await q(req, `SELECT name FROM ${table} WHERE id=@p1`, [id])).rows[0]?.name : null);
    const runs = await tx(req.user, async (c) => {
      const out = [];
      for (const [o, d] of combos) {
        const tags = combos.length > 1 ? [await names('operatingSystems', o), await names('devices', d)].filter(Boolean) : [];
        const name = tags.length ? `${base} - ${tags.join(' ')}` : base;
        // Run id = project short form + running number, e.g. DEF-R0001 (taken from the project of the first test case).
        const prefix = (await c.query(`SELECT TOP 1 p.code FROM testCases t JOIN applications a ON a.id=t.application_id JOIN projects p ON p.id=a.project_id
          WHERE t.id IN (SELECT CAST(value AS int) FROM OPENJSON(@p1)) OR t.id IN (SELECT x.test_case_id FROM testSuiteCases x WHERE x.suite_id IN (SELECT CAST(value AS int) FROM OPENJSON(@p2)))
          ORDER BY t.id`, [JSON.stringify(caseIds), JSON.stringify(suiteIds)])).rows[0]?.code || 'RUN';
        const top = (await c.query(`SELECT ISNULL(MAX(TRY_CAST(SUBSTRING(code, LEN(@p1) + 3, 20) AS int)), 0) AS n FROM sprints WITH (UPDLOCK, HOLDLOCK) WHERE code LIKE @p1 + N'-R[0-9]%'`, [prefix])).rows[0].n;
        const id = await insertId(c, 'INSERT INTO sprints (name, code, assignee, environment_id, os_id, device_id) VALUES (@p1,@p2,@p3,@p4,@p5,@p6)',
          [name, `${prefix}-R${String(top + 1).padStart(4, '0')}`, String(b.assignee), b.environment_id || null, o, d]);
        const added = await c.query(`INSERT INTO sprintTestCases (sprint_id, test_case_id)
          SELECT @p1, t.id FROM testCases t WHERE t.status <> N'Obsolete'${scopeSql(req, 't.application_id')} AND (t.id IN (SELECT CAST(value AS int) FROM OPENJSON(@p2))
            OR t.id IN (SELECT x.test_case_id FROM testSuiteCases x WHERE x.suite_id IN (SELECT CAST(value AS int) FROM OPENJSON(@p3))))`,
          [id, JSON.stringify(caseIds), JSON.stringify(suiteIds)]);
        if (!added.rowCount) throw fail(400, M.noActiveCases);
        if (suiteIds.length) await c.query('INSERT INTO sprintSuites (sprint_id, suite_id) SELECT @p1, id FROM testSuites WHERE id IN (SELECT CAST(value AS int) FROM OPENJSON(@p2))', [id, JSON.stringify(suiteIds)]);
        out.push({ sprint_id: id, cycle_id: await newCycle(c, id, req.user), name });
      }
      return out;
    });
    res.status(201).json({ runs, sprint_id: runs[0].sprint_id, cycle_id: runs[0].cycle_id });
  }));

  // Ids can be edited (for example to match an automation tool). Letters, digits . _ - only, and unique.
  const editCode = (table) => wrap(async (req, res) => {
    const code = String(req.body?.code || '').trim();
    if (!/^[A-Za-z0-9._-]{1,40}$/.test(code)) throw fail(400, M.codeInvalid);
    if ((await q(req, `SELECT 1 AS x FROM ${table} WHERE code=@p1 AND id<>@p2`, [code, req.params.id])).rows.length) throw fail(409, M.codeTaken);
    if (!(await q(req, `UPDATE ${table} SET code=@p1 WHERE id=@p2`, [code, req.params.id])).rowCount) throw fail(404, M.notFound);
    res.json({ id: Number(req.params.id), code });
  });
  router.put('/sprints/:id/code', need('sprint.write'), editCode('sprints'));
  router.put('/cycles/:id/code', need('sprint.write'), editCode('cycles'));

  // ---- cycles and completion
  router.get('/cycles', wrap(async (req, res) => { const c = cyclesFor(req); res.json((await q(req, c.sql + c.group)).rows); }));
  const mayFinish = (req, sprint) => can(req, 'settings') || can(req, 'sprint.write') || !!sprint.mine;
  router.post('/cycles/:id/complete', wrap(async (req, res) => {
    const s = (await q(req, 'SELECT s.completed_at, (SELECT COUNT(*) FROM results r WHERE r.cycle_id=c.id AND r.assignee=@p2) AS mine FROM cycles c JOIN sprints s ON s.id=c.sprint_id WHERE c.id=@p1', [req.params.id, req.user])).rows[0];
    if (!s) throw fail(404, M.notFound);
    if (!mayFinish(req, s)) throw fail(403, M.forbidden(req.role.label));
    await q(req, 'UPDATE cycles SET completed_at=ISNULL(completed_at, SYSUTCDATETIME()), completed_by=ISNULL(completed_by, @p2) WHERE id=@p1', [req.params.id, req.user]);
    res.json({ ok: true });
  }));
  router.post('/sprints/:id/complete', wrap(async (req, res) => {
    const s = (await q(req, 'SELECT (SELECT COUNT(*) FROM results r JOIN cycles c ON c.id=r.cycle_id WHERE c.sprint_id=s.id AND r.assignee=@p2) AS mine FROM sprints s WHERE s.id=@p1', [req.params.id, req.user])).rows[0];
    if (!s) throw fail(404, M.notFound);
    if (!mayFinish(req, s)) throw fail(403, M.forbidden(req.role.label));
    await tx(req.user, async (c) => {
      await c.query('UPDATE cycles SET completed_at=ISNULL(completed_at, SYSUTCDATETIME()), completed_by=ISNULL(completed_by, @p2) WHERE sprint_id=@p1', [req.params.id, req.user]);
      await c.query('UPDATE sprints SET completed_at=ISNULL(completed_at, SYSUTCDATETIME()), completed_by=ISNULL(completed_by, @p2) WHERE id=@p1', [req.params.id, req.user]);
    });
    res.json({ ok: true });
  }));

  // ---- results (execution time only for people with time.view)
  router.get('/cycles/:id/results', wrap(async (req, res) => {
    const time = can(req, 'time.view');
    const rows = (await q(req, `SELECT r.id, r.cycle_id, r.test_case_id, r.status, r.actual_result, r.executed_by,
      r.assignee, ISNULL(NULLIF(au.display_name, N''), r.assignee) AS assignee_name,
      r.started_at, r.finished_at, DATEDIFF(SECOND, r.started_at, r.finished_at) AS duration_seconds,
      r.environment_id, r.os_id, r.device_id, e.name AS environment, o.name AS os, d.name AS device,
      dbo.fnTcCode(t.id) AS tc_code, t.description, t.expected_result, ty.name AS type FROM results r JOIN testCases t ON t.id=r.test_case_id
      LEFT JOIN testTypes ty ON ty.id=t.type_id LEFT JOIN users au ON au.userid=r.assignee
      LEFT JOIN environments e ON e.id=r.environment_id LEFT JOIN operatingSystems o ON o.id=r.os_id LEFT JOIN devices d ON d.id=r.device_id
      WHERE r.cycle_id=@p1${mine(req) ? ' AND r.assignee=@p2' : ''}${scopeSql(req, 't.application_id')} ORDER BY t.id`, mine(req) ? [req.params.id, req.user] : [req.params.id])).rows;
    res.json(rows.map((r) => (time ? r : { ...r, started_at: null, finished_at: null, duration_seconds: null })));
  }));

  // "Assign to" for one test case of a run: one person who may execute. Allowed for the current assignee, run creators and admins.
  router.put('/results/:id/assignee', wrap(async (req, res) => {
    const who = req.body?.assignee ? String(req.body.assignee) : null;
    const cur = (await q(req, `SELECT r.assignee, c.completed_at AS cycle_done, s.completed_at AS run_done FROM results r JOIN cycles c ON c.id=r.cycle_id
      JOIN sprints s ON s.id=c.sprint_id WHERE r.id=@p1`, [req.params.id])).rows[0];
    if (!cur) throw fail(404, M.resultNotFound);
    if (cur.run_done) throw fail(409, M.runCompleted);
    if (cur.cycle_done) throw fail(409, M.cycleCompleted);
    if (!(can(req, 'settings') || can(req, 'sprint.write') || cur.assignee === req.user)) throw fail(403, M.forbidden(req.role.label));
    if (who && !(await q(req, `SELECT 1 AS x FROM users u WHERE u.userid=@p1 AND u.active=1 AND EXISTS (SELECT 1 FROM userRoles ur JOIN rolePermissions rp ON rp.role_name=ur.role_name AND rp.permission_code='execute' WHERE ur.userid=u.userid)`, [who])).rows.length)
      throw fail(400, M.assigneeInvalid);
    await q(req, 'UPDATE results SET assignee=@p2 WHERE id=@p1', [req.params.id, who]);
    res.json({ ok: true });
  }));

  // Called automatically while the tester types (autosave) and by the Start/Pass/Fail buttons.
  router.put('/results/:id', need('execute'), wrap(async (req, res) => {
    const { status, actual_result = '', steps = [] } = req.body;
    const env = [req.body.environment_id || null, req.body.os_id || null, req.body.device_id || null];
    let before;
    const out = await tx(req.user, async (c) => {
      const cur = (await c.query(`SELECT r.status, r.assignee, c.completed_at AS cycle_done, s.completed_at AS run_done,
        ISNULL(NULLIF(u.display_name, N''), r.assignee) AS assignee_name
        FROM results r JOIN cycles c ON c.id=r.cycle_id JOIN sprints s ON s.id=c.sprint_id LEFT JOIN users u ON u.userid=r.assignee
        WHERE r.id=@p1`, [req.params.id])).rows[0];
      if (!cur) throw fail(404, M.resultNotFound);
      if (cur.run_done) throw fail(409, M.runCompleted);
      if (cur.cycle_done) throw fail(409, M.cycleCompleted);
      if (cur.assignee && cur.assignee !== req.user && !can(req, 'settings')) throw fail(403, M.notAssignee(cur.assignee_name));
      before = cur.status;
      await c.query(`UPDATE results SET status=@p1, actual_result=@p2, executed_by=@p3,
        environment_id=@p5, os_id=@p6, device_id=@p7,
        started_at = CASE WHEN @p1=N'Not Run' THEN NULL WHEN started_at IS NULL THEN SYSUTCDATETIME() ELSE started_at END,
        finished_at = CASE WHEN @p1 IN (N'Not Run', N'Running') THEN NULL WHEN status=@p1 THEN finished_at ELSE SYSUTCDATETIME() END
        WHERE id=@p4`, [status, actual_result, req.user, req.params.id, ...env]);
      for (const s of steps) {
        await c.query(`UPDATE resultSteps SET actual=@p3 WHERE result_id=@p1 AND test_step_id=@p2;
          IF @@ROWCOUNT=0 INSERT INTO resultSteps (result_id, test_step_id, actual) VALUES (@p1,@p2,@p3);`, [req.params.id, s.step_id, String(s.actual || '')]);
      }
      const t = can(req, 'time.view')
        ? (await c.query('SELECT started_at, finished_at, DATEDIFF(SECOND, started_at, finished_at) AS duration_seconds FROM results WHERE id=@p1', [req.params.id])).rows[0] : {};
      return { id: Number(req.params.id), status, actual_result, executed_by: req.user, environment_id: env[0], os_id: env[1], device_id: env[2], ...t };
    });
    if (status !== before && DONE.includes(status)) notifyResult(Number(req.params.id)); // e-mail, see mailer.js
    res.json(out);
  }));

  // Bulk status (for example Pass or Fail) for the ticked test cases of a cycle. Results that are locked, or belong to someone else, are skipped.
  router.post('/results/bulk-status', need('execute'), wrap(async (req, res) => {
    const ids = [...new Set((req.body?.ids || []).map(Number).filter(Number.isInteger))].slice(0, 1000);
    const status = String(req.body?.status || '');
    if (!ids.length) throw fail(400, M.resultsNeeded);
    if (!(await q(req, 'SELECT 1 AS x FROM runStatuses WHERE name=@p1', [status])).rows.length) throw fail(400, M.statusInvalid);
    const done = []; const skipped = [];
    for (const id of ids) {
      const ok = await tx(req.user, async (c) => {
        const cur = (await c.query(`SELECT r.status, r.assignee, c.completed_at AS cycle_done, s.completed_at AS run_done FROM results r JOIN cycles c ON c.id=r.cycle_id
          JOIN sprints s ON s.id=c.sprint_id WHERE r.id=@p1`, [id])).rows[0];
        if (!cur || cur.run_done || cur.cycle_done || (cur.assignee && cur.assignee !== req.user && !can(req, 'settings'))) return false;
        await c.query(`UPDATE results SET status=@p1, executed_by=@p3,
          started_at = CASE WHEN @p1=N'Not Run' THEN NULL WHEN started_at IS NULL THEN SYSUTCDATETIME() ELSE started_at END,
          finished_at = CASE WHEN @p1 IN (N'Not Run', N'Running') THEN NULL WHEN status=@p1 THEN finished_at ELSE SYSUTCDATETIME() END WHERE id=@p2`, [status, id, req.user]);
        return cur.status !== status;
      });
      (ok === false ? skipped : done).push(id);
    }
    res.json({ updated: done.length, skipped: skipped.length });
  }));

  // ---- statistics and report (stats.view; time figures also need time.view)
  async function runStats(req, id) {
    const run = (await q(req, `SELECT s.id, s.name, s.created_at, s.completed_at, s.assignee, ISNULL(NULLIF(u.display_name, N''), s.assignee) AS assignee_name,
      e.name AS environment, o.name AS os, d.name AS device FROM sprints s LEFT JOIN users u ON u.userid=s.assignee
      LEFT JOIN environments e ON e.id=s.environment_id LEFT JOIN operatingSystems o ON o.id=s.os_id LEFT JOIN devices d ON d.id=s.device_id WHERE s.id=@p1`, [id])).rows[0];
    if (!run) throw fail(404, M.notFound);
    const rows = (await q(req, `SELECT c.cycle_no, dbo.fnTcCode(t.id) AS tc_code, t.description, r.status, r.executed_by, a.name AS application, ISNULL(ty.name, N'No type') AS type,
      DATEDIFF(SECOND, r.started_at, r.finished_at) AS secs FROM results r JOIN cycles c ON c.id=r.cycle_id JOIN testCases t ON t.id=r.test_case_id
      JOIN applications a ON a.id=t.application_id LEFT JOIN testTypes ty ON ty.id=t.type_id WHERE c.sprint_id=@p1 ORDER BY c.cycle_no, t.id`, [id])).rows;
    const cycles = (await q(req, `${CYCLES} WHERE c.sprint_id=@p1 ${GROUP}`, [id])).rows.reverse();
    const colors = Object.fromEntries((await q(req, 'SELECT name, color FROM runStatuses')).rows.map((r) => [r.name, r.color]));
    const blank = () => ({ total: 0, pass: 0, fail: 0, blocked: 0, running: 0, not_run: 0 });
    const add = (o, st) => { o.total++; const k = { Pass: 'pass', Fail: 'fail', Blocked: 'blocked', Running: 'running' }[st] || 'not_run'; o[k]++; };
    const group = (key) => { const m = new Map(); for (const r of rows) { if (!m.has(r[key])) m.set(r[key], { label: r[key], ...blank() }); add(m.get(r[key]), r.status); } return [...m.values()]; };
    const totals = blank(); rows.forEach((r) => add(totals, r.status));
    const decided = totals.pass + totals.fail + totals.blocked;
    const out = {
      run: { ...run, status: run.completed_at ? 'Completed' : rows.some((r) => r.status !== 'Not Run') ? 'In Progress' : 'Not Started' },
      totals: { ...totals, pass_rate: decided ? Math.round((1000 * totals.pass) / decided) / 10 : 0 },
      cycles: cycles.map((x) => ({ cycle_no: x.cycle_no, status: x.status, total: x.total, pass: x.pass, fail: x.fail, blocked: x.blocked, running: x.running, not_run: x.not_run })),
      byType: group('type'), byApplication: group('application'),
      failures: rows.filter((r) => ['Fail', 'Blocked'].includes(r.status)).map((r) => ({ cycle_no: r.cycle_no, tc_code: r.tc_code, description: r.description, status: r.status })),
      colors, time: null,
    };
    if (can(req, 'time.view')) {
      const t = rows.filter((r) => r.secs != null);
      const sum = t.reduce((n, r) => n + r.secs, 0);
      out.time = { total_seconds: sum, average_seconds: t.length ? Math.round(sum / t.length) : 0,
        slowest: [...t].sort((a, b) => b.secs - a.secs).slice(0, 5).map((r) => ({ tc_code: r.tc_code, description: r.description, cycle_no: r.cycle_no, seconds: r.secs })) };
    }
    return out;
  }
  router.get('/sprints/:id/stats', need('stats.view'), wrap(async (req, res) => res.json(await runStats(req, req.params.id))));
  router.get('/sprints/:id/report.pdf', need('stats.view'), wrap(async (req, res) => {
    const s = await runStats(req, req.params.id);
    const d = new Pdf(), col = (n) => s.colors[n] || '#888888';
    d.text('Test run report', d.m, d.y, { size: 20, bold: true }); d.y += 30;
    d.text(s.run.name, d.m, d.y, { size: 13, bold: true }); d.y += 22;
    const dt = (v) => (v ? new Date(v).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '-');
    for (const [k, v] of [['Status', s.run.status], ['Environment', s.run.environment || '-'], ['Operating system', s.run.os || '-'],
      ['Device', s.run.device || '-'], ['Created', dt(s.run.created_at)], ['Completed', dt(s.run.completed_at)], ['Generated', dt(new Date())]]) {
      d.text(k, d.m, d.y, { size: 9, color: '#666666' }); d.text(String(v), d.m + 90, d.y, { size: 9 }); d.y += 13;
    }
    d.heading('Test case statistics');
    d.para(`${s.totals.total} test case results across ${s.cycles.length} cycle(s). Pass rate (of finished results): ${s.totals.pass_rate}%.`);
    d.y += 4;
    for (const [label, key, st] of [['Pass', 'pass', 'Pass'], ['Fail', 'fail', 'Fail'], ['Blocked', 'blocked', 'Blocked'], ['Running', 'running', 'Running'], ['Not run', 'not_run', 'Not Run']])
      d.bar(label, s.totals[key], s.totals.total, col(st), s.totals.total);
    const cols = (first) => [{ label: first, w: 4 }, ...['Total', 'Pass', 'Fail', 'Blocked', 'Not run'].map((l) => ({ label: l, w: 1.2, align: 'right' }))];
    const line = (r) => [r.label ?? `Cycle ${r.cycle_no}`, r.total, r.pass, r.fail, r.blocked, r.not_run + r.running].map(String);
    d.heading('By cycle', 12); d.table(cols('Cycle'), s.cycles.map(line));
    d.heading('By test type', 12); d.table(cols('Type'), s.byType.map(line));
    d.heading('By application', 12); d.table(cols('Application'), s.byApplication.map(line));
    if (s.time) {
      d.heading('Execution time', 12);
      d.para(`Total ${fmt(s.time.total_seconds)}, average ${fmt(s.time.average_seconds)} per test case.`);
      if (s.time.slowest.length) d.table([{ label: 'Slowest test cases', w: 6 }, { label: 'Cycle', w: 1, align: 'right' }, { label: 'Time', w: 1.5, align: 'right' }],
        s.time.slowest.map((r) => [`${r.tc_code}  ${r.description}`, String(r.cycle_no), fmt(r.seconds)]));
    }
    d.heading('Failed and blocked test cases', 12);
    if (s.failures.length) d.table([{ label: 'Test case', w: 6 }, { label: 'Cycle', w: 1, align: 'right' }, { label: 'Status', w: 1.5 }],
      s.failures.map((r) => [`${r.tc_code}  ${r.description}`, String(r.cycle_no), { t: r.status, color: col(r.status) }]));
    else d.para('None.');
    d.footer(`TestDeck - ${s.run.name}`);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${s.run.name.replace(/[^A-Za-z0-9._-]+/g, '_')}-report.pdf"` });
    res.send(d.build());
  }));
}
