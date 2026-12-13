// Attachments and screenshots. Files go to disk (server/uploads), details go to the database.
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { need } from './auth.js';
import { query, tx } from './db.js';
import { fail, wrap } from './middleware.js';
import { M } from './messages.js';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || fileURLToPath(new URL('../uploads', import.meta.url));
const INLINE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const OWNERS = { 'test-cases': ['test_case_id', 'tc.write'], 'test-steps': ['test_step_id', 'tc.write'],
  results: ['result_id', 'execute'], 'result-steps': ['result_step_id', 'execute'] };
const PERM_OF_COLUMN = { test_case_id: 'tc.write', test_step_id: 'tc.write', result_id: 'execute', result_step_id: 'execute' };

// Registered after the login check (index.js). <img> tags send the login cookie automatically.
export function fileDownload(router) {
  router.get('/attachments/:id', wrap(async (req, res) => {
    const f = (await query('SELECT file_name, mime_type, stored_name FROM attachments WHERE id=@p1', [req.params.id])).rows[0];
    if (!f) throw fail(404, M.notFound);
    const inline = INLINE.includes(f.mime_type);
    res.set({
      'Content-Type': inline ? f.mime_type : 'application/octet-stream',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.file_name)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    res.sendFile(f.stored_name, { root: path.resolve(UPLOAD_DIR) });
  }));
}

export function fileUpload(router) {
  router.post('/:owner/:id/attachments', (req, res, next) => {
    const o = OWNERS[req.params.owner];
    if (!o) return next(fail(404, M.notFound));
    need(o[1])(req, res, () => router.rawBody(req, res, next));
  }, wrap(async (req, res) => {
    const [column] = OWNERS[req.params.owner];
    if (!req.body?.length) throw fail(400, M.emptyFile);
    const stored = randomUUID(); // never use the uploaded name as a path
    await mkdir(UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(UPLOAD_DIR, stored), req.body);
    try {
      const id = await tx(req.user, async (c) => {
        let owner = req.params.id;
        if (column === 'result_step_id') { // id is "resultId:stepId"; the step row is created on first upload
          const [r, s] = req.params.id.split(':').map(Number);
          owner = (await c.query(`IF NOT EXISTS (SELECT 1 FROM resultSteps WHERE result_id=@p1 AND test_step_id=@p2)
              INSERT INTO resultSteps (result_id, test_step_id) VALUES (@p1,@p2);
            SELECT id FROM resultSteps WHERE result_id=@p1 AND test_step_id=@p2;`, [r, s])).rows[0].id;
        }
        return (await c.query(`INSERT INTO attachments (${column}, file_name, stored_name, mime_type, size_bytes)
          VALUES (@p1,@p2,@p3,@p4,@p5); SELECT CAST(SCOPE_IDENTITY() AS int) AS id;`, [owner, String(req.query.name || 'file').slice(0, 200), stored,
          String(req.query.type || 'application/octet-stream').slice(0, 100), req.body.length])).rows[0].id;
      });
      res.status(201).json({ id });
    } catch (e) { await unlink(path.join(UPLOAD_DIR, stored)).catch(() => {}); throw e; }
  }));

  router.delete('/attachments/:id', wrap(async (req, res) => {
    const f = (await query('SELECT * FROM attachments WHERE id=@p1', [req.params.id])).rows[0];
    if (!f) return res.json({ ok: true });
    const column = Object.keys(PERM_OF_COLUMN).find((k) => f[k] != null);
    await new Promise((ok, no) => need(PERM_OF_COLUMN[column])(req, res, (e) => (e ? no(e) : ok())));
    await query('DELETE FROM attachments WHERE id=@p1', [f.id], req.user);
    await unlink(path.join(UPLOAD_DIR, f.stored_name)).catch(() => {});
    res.json({ ok: true });
  }));
}
