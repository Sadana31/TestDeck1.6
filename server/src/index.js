import './env.js';
import { log, setLogLimits } from './logger.js';
import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { connect, describeConnection, migrate } from './db.js';
import { ensureAudit } from './audit.js';
import { errorHandler, logger } from './middleware.js';
import { M } from './messages.js';
import { privateRoutes, publicRoutes } from './routes.js';
import { fileDownload, fileUpload } from './files.js';
import { startSnapshotScheduler } from './snapshots.js';
import { ensureAdmin } from './setup.js';
import { purgeSessions } from './auth.js';

try {
  await connect();
  await migrate();
  await ensureAudit();
  await ensureAdmin();
  const st = (await import('./settings.js')).allSettings;
  const s = await st();
  setLogLimits({ maxMb: s.log_max_mb, keep: s.log_keep });
  log.info(`Starting TestDeck, database ${describeConnection()}`);
} catch (e) {
  log.error('Cannot start', e);
  const why = e.code === 'ELOGIN' ? (process.env.MSSQL_AUTH === 'windows' ? 'SQL Server did not accept your Windows account (add it as a login, see README)' : 'wrong user name or password') : e.code === 'ESOCKET' || e.code === 'ETIMEOUT' ? 'SQL Server is not reachable on that host and port (is TCP/IP enabled?)' : e.message;
  console.error(`\nCannot start: ${why}`);
  console.error(`Tried ${describeConnection()}. Check server/.env (copy .env.example to .env).\n`);
  process.exit(1);
}

const app = express();
const api = express.Router();
api.rawBody = express.raw({ type: '*/*', limit: '10mb' });

app.use(logger);
app.use(express.json({ limit: '2mb' }));
publicRoutes(api);
privateRoutes(api); // everything after this line needs a login
fileDownload(api);
fileUpload(api);
app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: M.notFound }));
app.use(errorHandler);

// After "npm run build" in client/, the API also serves the screens (one process, one port).
const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile('index.html', { root: dist }));
}

const port = process.env.PORT || 4000;
// Only this computer by default. To let other computers in (see README) set HOST=0.0.0.0 in server/.env.
const host = process.env.HOST || '127.0.0.1';
app.listen(port, host, () => console.log(`API on http://localhost:${port}  (database ${describeConnection()})`));
startSnapshotScheduler();
setInterval(() => purgeSessions().catch(() => {}), 3600 * 1000).unref();
