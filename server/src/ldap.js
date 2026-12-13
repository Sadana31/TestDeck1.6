// Sign in against LDAP / Active Directory (package "ldapts"). All values come from Settings > Sign-in.
//  Mode 1 (recommended): a service account searches for the user, then we try to bind as that user.
//  Mode 2: no service account; the user DN is built from a template such as {user}@corp.local.
import { Client, InvalidCredentialsError } from 'ldapts';
import { fail } from './middleware.js';

export const escapeFilter = (s) => String(s).replace(/[\\*()\0]/g, (ch) => '\\' + ch.charCodeAt(0).toString(16).padStart(2, '0'));
const one = (v) => (Array.isArray(v) ? v[0] : v);
const make = (cfg) => new Client({
  url: cfg.ldap_url, timeout: 8000, connectTimeout: 8000,
  tlsOptions: { rejectUnauthorized: cfg.ldap_tls_verify !== '0' },
});
async function bindAs(client, dn, password) {
  try { await client.bind(dn, password); return true; }
  catch (e) { if (e instanceof InvalidCredentialsError) return false; throw e; }
}
const close = (c) => c.unbind().catch(() => {});
const wrapError = (e) => (e.status ? e : fail(502, `Could not talk to the directory server: ${e.message}`));

// Returns { dn, name, email } when the password is right, null when it is wrong or the user is unknown.
export async function ldapAuthenticate(cfg, username, password) {
  if (!username || !password) return null; // an empty password would be an anonymous bind: never allow it
  if (!cfg.ldap_url) throw fail(400, 'LDAP is switched on but no server address is set');
  const attrs = [cfg.ldap_name_attr || 'displayName', cfg.ldap_mail_attr || 'mail'];
  const pick = (e) => e ? { name: one(e[attrs[0]]) || '', email: one(e[attrs[1]]) || '' } : { name: '', email: '' };
  const svc = make(cfg);
  try {
    if (cfg.ldap_bind_dn) {
      if (!(await bindAs(svc, cfg.ldap_bind_dn, cfg.ldap_bind_password))) throw fail(502, 'The service account in Settings > Sign-in was rejected by the directory');
      const filter = (cfg.ldap_user_filter || '(|(sAMAccountName={user})(userPrincipalName={user}))').replaceAll('{user}', escapeFilter(username));
      const { searchEntries } = await svc.search(cfg.ldap_base_dn, { scope: 'sub', filter, attributes: ['dn', ...attrs], sizeLimit: 2 });
      if (searchEntries.length !== 1) return null;
      const user = make(cfg);
      try {
        if (!(await bindAs(user, searchEntries[0].dn, password))) return null;
      } finally { await close(user); }
      return { dn: searchEntries[0].dn, ...pick(searchEntries[0]) };
    }
    if (!cfg.ldap_bind_template) throw fail(400, 'Set either a service account or a "user name pattern" in Settings > Sign-in');
    const dn = cfg.ldap_bind_template.replaceAll('{user}', username);
    if (!(await bindAs(svc, dn, password))) return null;
    let entry;
    if (cfg.ldap_base_dn) {
      try {
        const filter = (cfg.ldap_user_filter || '(|(sAMAccountName={user})(userPrincipalName={user}))').replaceAll('{user}', escapeFilter(username.split('@')[0]));
        entry = (await svc.search(cfg.ldap_base_dn, { scope: 'sub', filter, attributes: attrs, sizeLimit: 1 })).searchEntries[0];
      } catch { /* name and e-mail are optional */ }
    }
    return { dn, ...pick(entry) };
  } catch (e) { throw wrapError(e); } finally { await close(svc); }
}

// For the "Test connection" button. Returns a plain sentence.
export async function ldapTest(cfg, testUser, testPassword) {
  if (!cfg.ldap_url) throw fail(400, 'Enter the server address first');
  if (testUser) {
    const r = await ldapAuthenticate(cfg, testUser, testPassword);
    if (!r) return 'The server answered, but this user name / password was not accepted.';
    return `Works. Found ${r.dn}${r.name ? ` (${r.name})` : ''}${r.email ? `, ${r.email}` : ''}.`;
  }
  if (!cfg.ldap_bind_dn) return 'Nothing to test without a service account. Enter a test user and password below.';
  const c = make(cfg);
  try {
    if (!(await bindAs(c, cfg.ldap_bind_dn, cfg.ldap_bind_password))) return 'The server answered, but the service account name or password was rejected.';
    return 'Connected. The service account was accepted.';
  } catch (e) { throw wrapError(e); } finally { await close(c); }
}
