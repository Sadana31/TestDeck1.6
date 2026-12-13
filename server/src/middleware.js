import { errNumber } from './db.js';
import { M } from './messages.js';

export const stats = { requests: 0, errors: 0, totalMs: 0 };

export const logger = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    stats.requests += 1; stats.totalMs += ms;
    if (res.statusCode >= 500) stats.errors += 1;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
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
  const [code, message] = known[errNumber(err)] || [err.status || 500, err.status ? err.message : M.serverError];
  if (code >= 500) console.error(err);
  res.status(code).json({ error: message, ...(err.extra || {}) });
};
