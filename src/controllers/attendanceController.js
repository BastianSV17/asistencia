import { all, get } from '../db.js';
import { OPEN, CLOSE, TIERS, ABSENT } from '../config.js';
import { sha, cookie } from '../middlewares/auth.js';
import * as service from '../services/attendanceService.js';
import { charges } from '../services/paymentService.js';
import { describe } from '../rules.js';
const deviceOk = req => req.user.device === sha(cookie(req, 'dev'));
export function me(req, res) {
  const u = req.user.id, now = Date.now();
  const fines = charges(u);
  res.json({ name: req.user.name, role: req.user.role, now, open: OPEN, close: CLOSE, fines,
    debt: fines.reduce((n, f) => n + f.pending, 0),
    device: deviceOk(req) ? 'vinculado' : req.user.device ? 'otro' : 'ninguno',
    services: all(`SELECT v.id,v.name,v.start,l.name place,l.lat,l.lng,l.radius,t.status,k.tiers,COALESCE(v.absent,k.absent) absent,v.block,v.rate FROM assignments a JOIN services v ON v.id=a.service_id JOIN locations l ON l.id=v.location_id
      LEFT JOIN kinds k ON k.id=v.kind_id LEFT JOIN attendance t ON t.user_id=a.user_id AND t.service_id=v.id WHERE a.user_id=? AND v.start BETWEEN ? AND ? ORDER BY v.start`, u, now - CLOSE * 60000, now + 1728e5)
      .map(v => ({ ...v, late: describe({ ...v, tiers: v.tiers || TIERS }), absent: v.absent ?? ABSENT })),
    history: all('SELECT v.id,v.name,v.start,l.name place,t.at,t.status FROM attendance t JOIN services v ON v.id=t.service_id JOIN locations l ON l.id=v.location_id WHERE t.user_id=? ORDER BY v.start DESC LIMIT 200', u) });
}
export function attend(req, res) {
  if (!deviceOk(req)) service.fail('Dispositivo no autorizado', 403);
  res.json(service.attend(req.user.id, req.body));
}
