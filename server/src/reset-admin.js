// npm run reset-admin   -> sets the "admin" account back to the default password (or ADMIN_PASSWORD from .env).
import './env.js';
import { connect, migrate } from './db.js';
import { ensureAudit } from './audit.js';
import { ensureAdmin } from './setup.js';
await connect(); await migrate(); await ensureAudit();
await ensureAdmin({ reset: true });
process.exit(0);
