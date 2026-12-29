import { createHash, randomBytes } from 'node:crypto';
import { get } from '../db.js';
import { SECURE } from '../config.js';
export const sha = s => createHash('sha256').update(s).digest('hex');
export const token = () => randomBytes(32).toString('hex');
export const cookie = (req, k) => req.headers.cookie?.match(new RegExp(`(?:^|; )${k}=([a-f0-9]+)`))?.[1] || '';
export const opts = days => ({ httpOnly: true, sameSite: 'strict', secure: SECURE, maxAge: days * 864e5 });
export function auth(req, res, next) {
  req.user = get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1', sha(cookie(req, 'sid')), Date.now());
  req.user ? next() : res.status(401).json({ error: 'Inicie sesión' });
}
export const admin = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Sin permiso' });
