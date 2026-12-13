// End-of-day snapshots: a full BACKUP DATABASE once a day, kept for 7 days on the SQL Server machine.
import { readdir, stat, unlink, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { DB_NAME, direct, query } from './db.js';
import { fail } from './middleware.js';
import { M } from './messages.js';

export const KEEP_DAYS = 7;
const join = (dir, f) => (dir.includes('\\') ? path.win32.join(dir, f) : path.posix.join(dir, f));

async function backupDir() {
  if (process.env.BACKUP_DIR) return process.env.BACKUP_DIR;
  const r = await direct("SELECT CAST(SERVERPROPERTY('InstanceDefaultBackupPath') AS nvarchar(260)) AS p");
  return r.rows[0]?.p || null;
}

export async function takeSnapshot(user = 'system') {
  const dir = await backupDir();
  if (!dir) throw fail(500, M.snapshotNoDir);
  await mkdir(dir, { recursive: true }).catch(() => {}); // works when SQL Server is on this machine
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const file = `${DB_NAME}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.bak`;
  try {
    await direct(`BACKUP DATABASE [${DB_NAME}] TO DISK = @p1 WITH INIT, CHECKSUM`, [join(dir, file)]);
    await query('INSERT INTO snapshotLog (file_name, status) VALUES (@p1, \'ok\')', [file], user);
  } catch (err) {
    await query('INSERT INTO snapshotLog (file_name, status, message) VALUES (@p1, \'failed\', @p2)', [file, String(err.message).slice(0, 500)], user).catch(() => {});
    throw fail(500, `${M.snapshotFailed}: ${err.message}`);
  }
  await cleanup(dir);
  return file;
}

// Deletes snapshot files and log rows older than KEEP_DAYS (files only when this server can see the folder).
async function cleanup(dir) {
  const limit = Date.now() - KEEP_DAYS * 86400000;
  try {
    for (const f of await readdir(dir)) {
      if (!f.startsWith(`${DB_NAME}_`) || !f.endsWith('.bak')) continue;
      if ((await stat(join(dir, f))).mtimeMs < limit) await unlink(join(dir, f));
    }
  } catch (e) { console.warn(`Could not clean old snapshots in ${dir}: ${e.message}`); }
  await query('DELETE FROM snapshotLog WHERE taken_at < DATEADD(DAY, @p1, SYSUTCDATETIME())', [-KEEP_DAYS], 'system');
}

export function startSnapshotScheduler() {
  let lastDay = '';
  setInterval(async () => {
    try {
      const t = (await query("SELECT setting_value AS v FROM settings WHERE setting_key='snapshot_time'")).rows[0]?.v || '23:55';
      const now = new Date(), p = (n) => String(n).padStart(2, '0');
      const day = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
      if (`${p(now.getHours())}:${p(now.getMinutes())}` === t && day !== lastDay) { lastDay = day; console.log('Snapshot', await takeSnapshot('scheduler')); }
    } catch (e) { console.error('Snapshot error:', e.message); }
  }, 30000);
}
