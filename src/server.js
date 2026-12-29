import { PORT, HOST, SECURE } from './config.js';
import express from 'express';
import bcrypt from 'bcryptjs';
import https from 'node:https';
import { get, run } from './db.js';
import { api } from './routes/index.js';
import { absences } from './services/attendanceService.js';
import { tls } from './utils/certs.js';
if (!get("SELECT 1 FROM users WHERE role='admin'")) {
  const p = process.env.ADMIN_INITIAL_PASSWORD || '';
  if (p.length < 10) { console.error('Configure ADMIN_INITIAL_PASSWORD (10+ caracteres) en .env'); process.exit(1); }
  run("INSERT INTO users(name,username,hash,role,created) VALUES('Administrador',?,?,'admin',?)", process.env.ADMIN_INITIAL_USERNAME || 'admin', bcrypt.hashSync(p, 12), Date.now());
}
absences(); setInterval(absences, 60000);
const app = express();
app.use(express.json({ limit: '20kb' }), express.static('public'));
app.get(['/admin', '/app'], (q, r) => r.sendFile('index.html', { root: 'public' }));
app.get('/ca.crt', (q, r) => r.download('certificates/ca.crt'));
app.use('/api', api);
app.use((e, req, res, next) => res.status(typeof e.code === 'number' ? e.code : 400).json({ error: /constraint/i.test(e.message) ? 'Dato duplicado o referencia inválida' : e.message }));
const server = SECURE ? https.createServer(await tls(), app) : app;
server.listen(PORT, HOST, () => console.log(`Listo: ${SECURE ? 'https' : 'http'}://localhost:${PORT}/admin y /app`));
