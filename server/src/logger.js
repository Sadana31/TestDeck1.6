// Log file with rotation: server/logs/testdeck.log (folder: LOG_DIR). When the file reaches the size limit it becomes testdeck.log.1,
// older ones move up, and only "keep" files in total are retained. The size and the number of files are set by the admin
// in Settings > General (defaults: 5 MB, 10 files; LOG_MAX_MB and LOG_KEEP in .env are used until the settings are read).
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DIR = process.env.LOG_DIR || fileURLToPath(new URL('../logs', import.meta.url));
const FILE = path.join(DIR, 'testdeck.log');
const limits = { maxBytes: (Number(process.env.LOG_MAX_MB) || 5) * 1024 * 1024, keep: Number(process.env.LOG_KEEP) || 10 };
let size = -1;

export function setLogLimits({ maxMb, keep } = {}) {
  if (Number(maxMb) >= 1) limits.maxBytes = Math.min(Number(maxMb), 500) * 1024 * 1024;
  if (Number(keep) >= 1) limits.keep = Math.min(Number(keep), 100);
}
export const logFolder = () => DIR;

function rotate() {
  for (let n = limits.keep; n >= 1; n--) { // drop what is beyond the limit, then shift everything up by one
    const from = n === 1 ? FILE : `${FILE}.${n - 1}`, to = `${FILE}.${n}`;
    try {
      if (n >= limits.keep && existsSync(to)) unlinkSync(to);
      if (n < limits.keep && existsSync(from)) renameSync(from, to);
    } catch { /* a file in use: try again next time */ }
  }
  try { if (existsSync(FILE)) renameSync(FILE, `${FILE}.1`); } catch { /* ignore */ }
  for (let n = limits.keep + 1; n <= limits.keep + 50; n++) { try { if (existsSync(`${FILE}.${n}`)) unlinkSync(`${FILE}.${n}`); else break; } catch { break; } }
  size = 0;
}

function write(level, text) {
  const line = `${new Date().toISOString()} ${level.padEnd(5)} ${text}\n`;
  try {
    if (size < 0) { mkdirSync(DIR, { recursive: true }); size = existsSync(FILE) ? statSync(FILE).size : 0; }
    if (size + line.length > limits.maxBytes && size > 0) rotate();
    appendFileSync(FILE, line);
    size += Buffer.byteLength(line);
  } catch { /* logging must never stop the application */ }
}

const text = (args) => args.map((a) => (a instanceof Error ? a.stack || a.message : typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
export const log = {
  debug: (...a) => write('DEBUG', text(a)), info: (...a) => write('INFO', text(a)),
  warn: (...a) => write('WARN', text(a)), error: (...a) => write('ERROR', text(a)),
};

// Everything the server prints (console.log and friends) also goes to the file.
const out = { log: console.log, warn: console.warn, error: console.error };
console.log = (...a) => { out.log(...a); log.info(...a); };
console.warn = (...a) => { out.warn(...a); log.warn(...a); };
console.error = (...a) => { out.error(...a); log.error(...a); };
process.on('uncaughtException', (e) => { log.error('Uncaught exception', e); out.error(e); });
process.on('unhandledRejection', (e) => { log.error('Unhandled rejection', e); out.error(e); });
