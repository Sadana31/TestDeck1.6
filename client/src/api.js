import { notify } from './dialogs.js';
// The login is a cookie that the server sets (HttpOnly, so scripts cannot read it). Here we only keep the profile in memory.
let session = null;
export const getSession = () => session;
export const setSession = (s) => { session = s; };
export const can = (perm) => !!session?.perms?.includes(perm);

async function call(path, method, body) {
  const isFile = body instanceof Blob;
  return fetch('/api' + path, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': isFile ? 'application/octet-stream' : 'application/json' } : {},
    body: isFile ? body : body && JSON.stringify(body),
  });
}
export async function api(path, method = 'GET', body) {
  const res = await call(path, method, body);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && session && path !== '/login') { session = null; dispatchEvent(new Event('td-logout')); }
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { data, status: res.status });
  return data;
}
export const upload = (owner, id, file) =>
  api(`/${owner}/${id}/attachments?name=${encodeURIComponent(file.name || 'screenshot.png')}&type=${encodeURIComponent(file.type)}`, 'POST', file);
export async function download(path, filename) {
  const res = await call(path, 'GET');
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Download failed');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// Shows API errors to the user instead of failing silently.
export const run = (fn) => async (...args) => { try { return await fn(...args); } catch (e) { notify(e.message); } };
