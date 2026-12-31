// Sessions: after a correct login the server stores a hashed random token and sends it as an HttpOnly cookie.
// The browser cannot read the cookie from scripts, and SameSite=Strict stops other websites from using it.
import { createHash, randomBytes } from 'node:crypto';
import { query } from './db.js';
import { M } from './messages.js';

export const COOKIE = 'td_session';
const HOURS = 12;
export const validUser = (u) => /^[A-Za-z0-9_.@-]{1,40}$/.test(u || '');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const cache = new Map();
export const clearAuthCache = () => cache.clear();

export async function getRole(name) {
  if (cache.has(name)) return cache.get(name);
  const r = (await query('SELECT name, label, landing_page FROM roles WHERE name=@p1', [name])).rows[0];
  if (!r) return null;
  const perms = (await query('SELECT permission_code FROM rolePermissions WHERE role_name=@p1', [name])).rows.map((x) => x.permission_code);
  const role = { name: r.name, label: r.label, landing: r.landing_page, perms };
  cache.set(name, role);
  return role;
}

// A user can hold several roles: the permissions of all of them add up. users.role_name is the main role (landing page).
export async function getUserRole(userid, primary) {
  const key = 'u:' + userid;
  if (cache.has(key)) return cache.get(key);
  const extra = (await query('SELECT role_name FROM userRoles WHERE userid=@p1', [userid])).rows.map((x) => x.role_name);
  const roles = (await Promise.all([...new Set([primary, ...extra])].map(getRole))).filter(Boolean);
  if (!roles.length) return null;
  const main = roles.find((x) => x.name === primary) || roles[0];
  const merged = { name: main.name, label: roles.map((x) => x.label).join(', '), landing: main.landing, names: roles.map((x) => x.name), perms: [...new Set(roles.flatMap((x) => x.perms))] };
  cache.set(key, merged);
  return merged;
}
// null = the user sees every application; otherwise the list of application ids they may see.
export async function allowedApps(userid, mode) {
  if (mode === 'apps') return (await query('SELECT application_id AS id FROM userApps WHERE userid=@p1', [userid])).rows.map((x) => x.id);
  if (mode === 'projects') return (await query('SELECT a.id FROM applications a JOIN userProjects p ON p.project_id=a.project_id WHERE p.userid=@p1', [userid])).rows.map((x) => x.id);
  return null;
}
// SQL piece that limits a query to the user's applications, e.g. scopeSql(req, 't.application_id').
export const scopeSql = (req, col) => (req.appIds ? ` AND ${col} IN (${req.appIds.length ? req.appIds.map(Number).join(',') : 'NULL'})` : '');
// Testers only see the test cases assigned to them; people who manage runs (or admins) see everything.
export const seesAllResults = (role) => role.perms.includes('settings') || role.perms.includes('sprint.write') || !role.perms.includes('execute');

export const tokenOf = (req) => {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.get('cookie') || '');
  return m ? decodeURIComponent(m[1]) : '';
};
export async function startSession(res, userid) {
  const token = randomBytes(32).toString('base64url');
  await query('INSERT INTO sessions (token_hash, userid, expires_at) VALUES (@p1,@p2,DATEADD(HOUR,@p3,SYSUTCDATETIME()))', [sha(token), userid, HOURS], userid);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true', maxAge: HOURS * 3600 * 1000, path: '/' });
}
export async function endSession(req, res) {
  const t = tokenOf(req);
  if (t) await query('DELETE FROM sessions WHERE token_hash=@p1', [sha(t)]);
  res.clearCookie(COOKIE, { path: '/' });
}
export const endAllSessions = (userid, exceptToken) =>
  query('DELETE FROM sessions WHERE userid=@p1 AND token_hash<>@p2', [userid, exceptToken ? sha(exceptToken) : ''], 'system');
export const purgeSessions = () => query('DELETE FROM sessions WHERE expires_at < SYSUTCDATETIME()', [], 'system');

// Only these calls work while the user still has to choose a new password.
const ALLOWED_WHEN_MUST_CHANGE = ['/me', '/logout', '/change-password'];

export const auth = async (req, res, next) => {
  try {
    const token = tokenOf(req);
    const u = token ? (await query(`SELECT u.userid, u.role_name, u.active, u.must_change, u.auth_type, u.display_name, u.email, u.access_mode, u.lang
      FROM sessions s JOIN users u ON u.userid=s.userid WHERE s.token_hash=@p1 AND s.expires_at > SYSUTCDATETIME()`, [sha(token)])).rows[0] : null;
    const role = u ? await getUserRole(u.userid, u.role_name) : null;
    if (!u || !role) return res.status(401).json({ error: M.loginRequired });
    if (!u.active) return res.status(403).json({ error: M.userInactive });
    req.user = u.userid; req.role = role; req.account = u;
    req.appIds = await allowedApps(u.userid, u.access_mode);
    if (u.must_change && !ALLOWED_WHEN_MUST_CHANGE.includes(req.path)) return res.status(403).json({ error: M.mustChange, code: 'MUST_CHANGE' });
    next();
  } catch (e) { next(e); }
};
export const need = (perm) => (req, res, next) =>
  req.role.perms.includes(perm) ? next() : res.status(403).json({ error: M.forbidden(req.role.label) });

// Too many wrong passwords in a row lock that user name (from that address) for a few minutes.
const tries = new Map();
const MAX = 5, LOCK_MS = 5 * 60 * 1000;
export const throttleKey = (req, userid) => `${req.ip}|${String(userid).toLowerCase()}`;
export function lockedFor(key) {
  const t = tries.get(key);
  return t && t.until > Date.now() ? Math.ceil((t.until - Date.now()) / 60000) : 0;
}
export function recordFailure(key) {
  const t = tries.get(key) || { n: 0, until: 0 };
  if (t.until && t.until <= Date.now()) { t.n = 0; t.until = 0; }
  t.n += 1;
  if (t.n >= MAX) t.until = Date.now() + LOCK_MS;
  tries.set(key, t);
}
export const clearFailures = (key) => tries.delete(key);
export const clearUserFailures = (userid) => { for (const k of tries.keys()) if (k.endsWith('|' + String(userid).toLowerCase())) tries.delete(k); };
