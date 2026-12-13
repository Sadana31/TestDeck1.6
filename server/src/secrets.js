// Encrypts secrets kept in the database (LDAP bind password, SMTP password) with AES-256-GCM.
// The key comes from APP_SECRET in .env, or from the file server/.secret (created on first start).
// BACK UP server/.secret together with the database: without it the stored passwords cannot be read.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../.secret', import.meta.url));
let key;
function getKey() {
  if (key) return key;
  if (process.env.APP_SECRET) key = scryptSync(process.env.APP_SECRET, 'testdeck-v1', 32);
  else {
    if (!existsSync(FILE)) writeFileSync(FILE, randomBytes(32).toString('hex'), { mode: 0o600 });
    key = Buffer.from(readFileSync(FILE, 'utf8').trim(), 'hex');
  }
  return key;
}

export function encrypt(text) {
  if (!text) return '';
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', getKey(), iv);
  const body = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return 'enc:' + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function decrypt(value) {
  if (!value || !value.startsWith('enc:')) return value || '';
  try {
    const raw = Buffer.from(value.slice(4), 'base64');
    const d = createDecipheriv('aes-256-gcm', getKey(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
  } catch { return ''; } // wrong key: treat as not set
}
