import bcrypt from 'bcryptjs';
import { get, run, audit } from '../db.js';
import { sha, token, cookie, opts } from '../middlewares/auth.js';
import { fail } from '../services/attendanceService.js';
const tries = new Map();
function session(res, u) {
  const t = token();
  run('INSERT INTO sessions VALUES(?,?,?)', sha(t), u.id, Date.now() + 432e5);
  res.cookie('sid', t, opts(0.5)).json({});
}
export function login(req, res) {
  const t = tries.get(req.ip);
  if (t && t.n >= 8 && Date.now() - t.at < 900000) fail('Demasiados intentos. Espere 15 minutos', 429);
  const u = get('SELECT * FROM users WHERE username=? AND active=1', String(req.body.username));
  if (!u || !bcrypt.compareSync(String(req.body.password), u.hash)) {
    tries.set(req.ip, { n: (t?.n || 0) + 1, at: Date.now() }); fail('Credenciales incorrectas', 401);
  }
  tries.delete(req.ip); session(res, u);
}
export function deviceLogin(req, res) {
  const u = get('SELECT * FROM users WHERE device=? AND active=1', sha(cookie(req, 'dev')));
  u ? session(res, u) : fail('Este dispositivo no está vinculado. Ingrese con su contraseña', 401);
}
export function bind(req, res) {
  if (req.user.device) fail('Ya hay un dispositivo vinculado. Pida al administrador revocarlo');
  if (get('SELECT 1 FROM users WHERE device=?', sha(cookie(req, 'dev')))) fail('Este teléfono ya pertenece a otra cuenta');
  const t = token();
  run('UPDATE users SET device=?,device_at=? WHERE id=?', sha(t), Date.now(), req.user.id);
  audit(req.user.id, 'vincular_dispositivo', {}, req.ip);
  res.cookie('dev', t, opts(365)).json({});
}
export function logout(req, res) { run('DELETE FROM sessions WHERE token=?', sha(cookie(req, 'sid'))); res.clearCookie('sid').json({}); }
