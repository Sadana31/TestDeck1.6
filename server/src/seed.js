import './env.js';
import { readFile } from 'node:fs/promises';
import { batch, connect, migrate, query } from './db.js';
import { ensureAudit } from './audit.js';
import { hashPassword } from './passwords.js';

await connect();
await migrate();
await ensureAudit();
// Dummy testers so the "assign to" list has people in it. Password Welcome@123 (changed at first login).
const DEMO = [['sadana', 'Sadana'], ['avinash', 'Avinash'], ['priya', 'Priya'], ['rahul', 'Rahul'], ['meena', 'Meena']];
for (const [id, name] of DEMO) {
  if ((await query('SELECT 1 AS x FROM users WHERE userid=@p1', [id])).rows.length) continue;
  await query("INSERT INTO users (userid, role_name, auth_type, password_hash, must_change, display_name) VALUES (@p1, N'executor', 'local', @p2, 1, @p3)",
    [id, await hashPassword('Welcome@123'), name], 'system');
  console.log(`Added demo user ${id} (password Welcome@123)`);
}
const { rows } = await query('SELECT COUNT(*) AS n FROM testCases');
if (rows[0].n && !process.argv.includes('--force')) {
  console.log('Test cases already exist, so nothing was added. Use "npm run seed -- --force" to add the samples anyway.');
} else {
  await batch(await readFile(new URL('../../db/seed.sql', import.meta.url), 'utf8'));
  console.log('Sample data added.');
}
process.exit(0);
