// Replacement for the browser's alert / confirm / prompt. Call from anywhere; <DialogHost/> (mounted once in App) shows them.
let host = null;
export const registerHost = (fn) => { host = fn; return () => { if (host === fn) host = null; }; };
const show = (d) => new Promise((resolve) => host ? host({ ...d, resolve }) : resolve(d.kind === 'confirm' ? false : null));

export const confirmDialog = (message, { title, okLabel, danger = true } = {}) => show({ kind: 'confirm', message, title, okLabel, danger });
// Resolves to the text, or null when cancelled.
export const promptDialog = (title, { value = '', label, okLabel } = {}) => show({ kind: 'prompt', title, value, label, okLabel });
export const notify = (message, type = 'error') => host?.({ kind: 'toast', message, type });
