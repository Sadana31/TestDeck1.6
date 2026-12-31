// Makes sure a local "admin" account exists so there is always a way in, even if LDAP is down or misconfigured.
import { query } from './db.js';
import { hashPassword } from './passwords.js';

export const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@123';

export async function ensureAdmin({ reset = false } = {}) {
  const u = (await query("SELECT password_hash FROM users WHERE userid=N'admin'")).rows[0];
  const hash = await hashPassword(DEFAULT_ADMIN_PASSWORD);
  if (!u) {
    await query("INSERT INTO users (userid, role_name, auth_type, password_hash, must_change, display_name) VALUES (N'admin', N'admin', 'local', @p1, 1, N'Administrator')", [hash], 'system');
    console.log('Created the first account: admin (password in README, you will be asked to change it).');
  } else if (reset || !u.password_hash) {
    await query("UPDATE users SET role_name=N'admin', auth_type='local', active=1, password_hash=@p1, must_change=1 WHERE userid=N'admin'", [hash], 'system');
    await query("DELETE FROM sessions WHERE userid=N'admin'", [], 'system');
    await query("IF NOT EXISTS (SELECT 1 FROM userRoles WHERE userid=N'admin' AND role_name=N'admin') INSERT INTO userRoles (userid, role_name) VALUES (N'admin', N'admin')", [], 'system');
    await query("UPDATE users SET access_mode='all' WHERE userid=N'admin'", [], 'system');
    console.log('The admin password was reset (you will be asked to change it at the next login).');
  }
}
