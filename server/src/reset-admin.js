// npm run reset-admin   -> sets the "admin" account back to the default password (or ADMIN_PASSWORD from .env)
// and makes sure the demo accounts exist (creator1, manager1, viewer1 and the testers; password Welcome@123).
import './env.js';
import { connect, migrate } from './db.js';
import { ensureAudit } from './audit.js';
import { ensureAdmin } from './setup.js';
await connect(); await migrate(); await ensureAudit();
await ensureAdmin({ reset: true });
process.argv.push('--users-only'); await import('./seed.js');
