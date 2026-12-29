import { existsSync, copyFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
if (!existsSync('node_modules/express') || !existsSync('node_modules/mkcert')) execSync('npm ci', { stdio: 'inherit' });
if (!existsSync('.env')) { copyFileSync('.env.example', '.env'); console.log('Se creó .env: defina ADMIN_INITIAL_PASSWORD y ejecute otra vez npm start'); process.exit(1); }
await import('../src/server.js');
