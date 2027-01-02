import './env.js';
const e0 = process.env;
// MSSQL_AUTH=windows logs in with the Windows account that runs TestDeck (integrated security, no password).
// That needs the optional package msnodesqlv8 and the Microsoft ODBC driver; SQL logins use the pure JavaScript driver.
// MSSQL_AUTH=sql (user + password), windows (the Windows account that runs TestDeck, integrated security)
// or auto (default: the SQL login if MSSQL_USER and MSSQL_PASSWORD are filled in, and the Windows login as the other choice).
// Windows login needs the optional package msnodesqlv8 and the Microsoft ODBC driver.
const MODE = String(e0.MSSQL_AUTH || 'auto').toLowerCase();
const haveSql = !!(e0.MSSQL_USER && e0.MSSQL_PASSWORD);
export let WINDOWS_AUTH = MODE === 'windows' || (MODE === 'auto' && !haveSql);
let sql;
const drivers = {};
async function driver(win) {
  if (!drivers[win]) drivers[win] = win ? (await import('mssql/msnodesqlv8.js')).default : (await import('mssql')).default;
  return drivers[win];
}
import { readdir, readFile } from 'node:fs/promises';

const e = process.env;
export const DB_NAME = e.MSSQL_DATABASE || 'testdeck';
// MSSQL_PROTOCOL: tcp (default), pipe (Named Pipes) or memory (Shared Memory, same computer). pipe and memory do not need TCP/IP
// to be enabled in SQL Server; they use the ODBC driver (msnodesqlv8), with the Windows login or with MSSQL_USER / MSSQL_PASSWORD.
const PROTOCOL = String(e.MSSQL_PROTOCOL || 'tcp').toLowerCase();
const NO_TCP = PROTOCOL === 'pipe' || PROTOCOL === 'np' || PROTOCOL === 'memory' || PROTOCOL === 'lpc';
const hostPart = () => {
  const host = e.MSSQL_SERVER || 'localhost', inst = e.MSSQL_INSTANCE ? '\\' + e.MSSQL_INSTANCE : '';
  if (PROTOCOL === 'memory' || PROTOCOL === 'lpc') return `lpc:${host === 'localhost' || host === '127.0.0.1' ? '(local)' : host}${inst}`;
  if (PROTOCOL === 'pipe' || PROTOCOL === 'np') {
    if (e.MSSQL_PIPE) return `np:${e.MSSQL_PIPE}`; // for example \\.\pipe\MSSQL$SQLEXPRESS\sql\query
    const h = host === 'localhost' || host === '127.0.0.1' ? '.' : host;
    return `np:\\\\${h}\\pipe\\${e.MSSQL_INSTANCE ? `MSSQL$${e.MSSQL_INSTANCE}\\sql\\query` : 'sql\\query'}`;
  }
  return `${host}${inst || ',' + Number(e.MSSQL_PORT || 1433)}`;
};
const odbcConfig = (database, integrated) => ({
  server: e.MSSQL_SERVER || 'localhost',
  database,
  driver: 'msnodesqlv8',
  connectionString: `Driver={${e.MSSQL_ODBC_DRIVER || 'ODBC Driver 17 for SQL Server'}};Server=${hostPart()};Database=${database};${integrated ? 'Trusted_Connection=Yes;' : `Uid=${e.MSSQL_USER || 'sa'};Pwd=${e.MSSQL_PASSWORD || ''};`}Encrypt=${e.MSSQL_ENCRYPT === 'true' ? 'Yes' : 'No'};TrustServerCertificate=Yes;`,
  pool: { max: 10 },
  requestTimeout: 60000,
});
const config = (database) => (WINDOWS_AUTH || NO_TCP) ? odbcConfig(database, WINDOWS_AUTH) : ({
  server: e.MSSQL_SERVER || 'localhost',
  ...(e.MSSQL_INSTANCE ? {} : { port: Number(e.MSSQL_PORT || 1433) }),
  user: e.MSSQL_USER || 'sa',
  password: e.MSSQL_PASSWORD || '',
  database,
  options: { encrypt: e.MSSQL_ENCRYPT === 'true', trustServerCertificate: true, ...(e.MSSQL_INSTANCE ? { instanceName: e.MSSQL_INSTANCE } : {}) },
  pool: { max: 10 },
  requestTimeout: 60000,
});
export const describeConnection = () =>
  `${NO_TCP ? `[${PROTOCOL} protocol, no TCP/IP] ` : ''}${WINDOWS_AUTH ? 'Windows login (' + (e.USERDOMAIN ? e.USERDOMAIN + '\\' : '') + (e.USERNAME || 'current user') + ')' : e.MSSQL_USER || 'sa'}@${e.MSSQL_SERVER || 'localhost'}${e.MSSQL_INSTANCE ? '\\' + e.MSSQL_INSTANCE : ':' + (e.MSSQL_PORT || 1433)}/${DB_NAME}`;

let pool;

// Statements use @p1, @p2 ... and take a plain array of values.
class Conn {
  constructor(target) { this.target = target; }
  async query(text, params = []) {
    const req = new sql.Request(this.target);
    params.forEach((v, i) => req.input(`p${i + 1}`, v === undefined ? null : v));
    const res = await req.query(text);
    return { rows: res.recordset || [], rowCount: res.rowsAffected?.[0] ?? 0 };
  }
}

// Writes run in a transaction; the user id goes into SESSION_CONTEXT for the audit triggers.
export async function tx(user, fn) {
  const t = new sql.Transaction(pool);
  await t.begin();
  try {
    await new sql.Request(t).input('u', sql.NVarChar(60), user || 'system').query("EXEC sp_set_session_context N'appUser', @u");
    const out = await fn(new Conn(t));
    await t.commit();
    return out;
  } catch (err) {
    try { await t.rollback(); } catch { /* already rolled back */ }
    throw err;
  }
}
// Plain reads skip the transaction.
export const query = (text, params, user) =>
  /^\s*;?\s*(SELECT|WITH)\b/i.test(text) ? new Conn(pool).query(text, params) : tx(user, (c) => c.query(text, params));
// For statements SQL Server refuses inside a transaction (BACKUP).
export const direct = (text, params) => new Conn(pool).query(text, params);

export async function connect() {
  if (!/^[A-Za-z0-9_]+$/.test(DB_NAME)) throw new Error('MSSQL_DATABASE may only contain letters, digits and _');
  const order = MODE === 'auto' ? [WINDOWS_AUTH, !WINDOWS_AUTH] : [WINDOWS_AUTH];
  let last;
  for (const win of order) {
    try {
      sql = await driver(win || NO_TCP); WINDOWS_AUTH = win;
      const master = await new sql.ConnectionPool(config('master')).connect();
      try {
        const r = await master.request().input('n', sql.NVarChar(128), DB_NAME).query('SELECT DB_ID(@n) AS id');
        if (r.recordset[0].id === null) { await master.request().batch(`CREATE DATABASE [${DB_NAME}]`); console.log(`Created database ${DB_NAME}`); }
      } finally { await master.close(); }
      pool = await new sql.ConnectionPool(config(DB_NAME)).connect();
      return;
    } catch (err) {
      last = err;
      if (order.length > 1 && win === order[0]) console.log(`${win ? 'Windows' : 'SQL'} login did not work (${err.message}); trying the ${win ? 'SQL' : 'Windows'} login.`);
    }
  }
  throw last;
}

// Runs db/migrations/*.sql once each, in name order. Add 002_something.sql to change the schema.
export async function migrate() {
  await pool.request().batch(`IF OBJECT_ID(N'schemaMigrations') IS NULL
    CREATE TABLE schemaMigrations (name nvarchar(200) NOT NULL PRIMARY KEY, applied_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME())`);
  const dir = new URL('../../db/migrations/', import.meta.url);
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
    const done = await pool.request().input('n', sql.NVarChar(200), file).query('SELECT 1 AS x FROM schemaMigrations WHERE name=@n');
    if (done.recordset.length) continue;
    const batches = (await readFile(new URL(file, dir), 'utf8')).split(/^\s*GO\s*$/im).map((b) => b.trim()).filter(Boolean);
    for (const b of batches) await pool.request().batch(b);
    await pool.request().input('n', sql.NVarChar(200), file).query('INSERT INTO schemaMigrations (name) VALUES (@n)');
    console.log(`Applied ${file}`);
  }
}
export const batch = (text) => pool.request().batch(text);
export const errNumber = (err) => err?.number ?? err?.originalError?.info?.number;
