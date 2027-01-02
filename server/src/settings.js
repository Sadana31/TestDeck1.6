// Reads and writes the settings table. Secrets are stored encrypted and never sent to the browser.
import { query } from './db.js';
import { decrypt, encrypt } from './secrets.js';

export const SECRET_KEYS = ['ldap_bind_password', 'smtp_password'];

export async function allSettings() {
  return Object.fromEntries((await query('SELECT setting_key AS k, setting_value AS v FROM settings')).rows.map((r) => [r.k, SECRET_KEYS.includes(r.k) ? decrypt(r.v) : r.v]));
}
export async function saveSettings(c, values) {
  for (const [k, v] of Object.entries(values)) {
    const stored = SECRET_KEYS.includes(k) ? encrypt(v) : String(v ?? '');
    await c.query(`UPDATE settings SET setting_value=@p2 WHERE setting_key=@p1;
      IF @@ROWCOUNT=0 INSERT INTO settings (setting_key, setting_value) VALUES (@p1,@p2);`, [k, stored]);
  }
}
export const parseTheme = (s) => { try { const t = JSON.parse(s || '{}'); return t && typeof t === 'object' ? t : {}; } catch { return {}; } };

// What every screen (including the login screen) may know.
export async function readConfig() {
  const s = await allSettings();
  return {
    company_name: s.company_name, tc_prefix: s.tc_prefix, tc_digits: Number(s.tc_digits), snapshot_time: s.snapshot_time, log_keep: Number(s.log_keep) || 10, log_max_mb: Number(s.log_max_mb) || 5,
    theme: parseTheme(s.theme), ldap_enabled: s.ldap_enabled === '1',
    review: (await query('SELECT name, color FROM reviewStatuses ORDER BY sort')).rows,
    run: (await query('SELECT name, color FROM runStatuses ORDER BY sort')).rows,
    roles: (await query('SELECT name, label FROM roles ORDER BY label')).rows,
  };
}
