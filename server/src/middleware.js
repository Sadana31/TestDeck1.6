import { log } from './logger.js';
import { errNumber } from './db.js';
import { M } from './messages.js';

export const stats = { requests: 0, errors: 0, totalMs: 0 };

export const logger = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    stats.requests += 1; stats.totalMs += ms;
    if (res.statusCode >= 500) stats.errors += 1;
    const line = `${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${ms}ms user=${req.user || '-'} ip=${req.ip}`;
    if (res.statusCode >= 500) log.error(line); else if (res.statusCode >= 400) log.warn(line); else log.info(line);
  });
  next();
};

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, extra });

export const errorHandler = (err, req, res, _next) => {
  // SQL Server error numbers: 2601/2627 duplicate, 547 foreign key or check, 245/8114 bad conversion, 515 NULL not allowed
  const known = {
    2601: [409, M.duplicate], 2627: [409, M.duplicate],
    547: [409, req.method === 'DELETE' ? M.inUse : M.linkMissing],
    245: [400, M.invalidInput], 8114: [400, M.invalidInput], 515: [400, M.invalidValue],
  };
  const dupMsg = /uq_applications_short/i.test(err.message) ? M.shortTaken : /uq_applications_name/i.test(err.message) ? M.appExists
    : /uq_modules_name/i.test(err.message) ? M.moduleExists : /uq_projects_name/i.test(err.message) ? M.projectExists : null;
  if (dupMsg && [2601, 2627].includes(errNumber(err))) known[errNumber(err)] = [409, dupMsg];
  const [code, message] = known[errNumber(err)] || [err.status || 500, err.status ? err.message : M.serverError];
  const sqlNo = errNumber(err);
  const what = `${req.method} ${req.originalUrl.split('?')[0]} user=${req.user || '-'} -> ${code} ${message}`;
  if (code >= 500) console.error(`Unhandled exception: ${what}\n`, err); // full stack in the log file
  else log.warn(`Rejected: ${what}${sqlNo ? ` (SQL error ${sqlNo}: ${err.message})` : ''}`);
  res.status(code).json({ error: message, ...(err.extra || {}) });
};
