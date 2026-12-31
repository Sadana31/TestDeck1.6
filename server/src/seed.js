import './env.js';
import { readFile } from 'node:fs/promises';
import { batch, connect, migrate, query } from './db.js';
import { ensureAudit } from './audit.js';
import { hashPassword } from './passwords.js';

await connect();
await migrate();
await ensureAudit();
// Demo accounts, one per kind of role. Password Welcome@123 (changed at first login).
const DEMO = [['sadana', 'Sadana', 'executor'], ['avinash', 'Avinash', 'executor'], ['priya', 'Priya', 'executor'], ['rahul', 'Rahul', 'executor'], ['meena', 'Meena', 'executor'],
  ['creator1', 'Test Creator', 'creator'], ['manager1', 'Test Manager', 'manager'], ['viewer1', 'Read Only Viewer', 'readonly']];
for (const [id, name, role] of DEMO) {
  if ((await query('SELECT 1 AS x FROM users WHERE userid=@p1', [id])).rows.length) continue;
  await query("INSERT INTO users (userid, role_name, auth_type, password_hash, must_change, display_name, access_mode) VALUES (@p1, @p4, 'local', @p2, 1, @p3, 'all')",
    [id, await hashPassword('Welcome@123'), name, role], 'system');
  await query('INSERT INTO userRoles (userid, role_name) VALUES (@p1, @p2)', [id, role], 'system');
  console.log(`Added demo user ${id} (${role}, password Welcome@123)`);
}
if (process.argv.includes('--users-only')) process.exit(0);
const { rows } = await query('SELECT COUNT(*) AS n FROM testCases');
if (rows[0].n && !process.argv.includes('--force')) {
  console.log('Test cases already exist, so nothing was added. Use "npm run seed -- --force" to add the samples anyway.');
} else {
  await batch(await readFile(new URL('../../db/seed.sql', import.meta.url), 'utf8'));
  console.log('Sample data added.');
}
process.exit(0);
