import { existsSync } from 'node:fs';
if (existsSync('.env')) process.loadEnvFile('.env');
const e = process.env;
export const OPEN = +(e.OPEN_MINUTES || 120), CLOSE = +(e.CLOSE_MINUTES || 60), ABSENT = +(e.FINE_ABSENT || 30), TIERS = e.FINE_TIERS;
export const PORT = +(e.PORT || 8443), HOST = e.HOST || '0.0.0.0', SECURE = e.HTTPS_ENABLED !== 'false';
