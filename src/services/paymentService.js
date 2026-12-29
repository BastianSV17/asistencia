import { all, run } from '../db.js';
import { parseLocal } from '../rules.js';
import { total, fail } from './attendanceService.js';
export const charges = (user = null) => all(`SELECT f.user_id,f.service_id,v.name,v.start,t.at,SUM(f.amount) amount,
  (SELECT reason FROM fines x WHERE x.user_id=f.user_id AND x.service_id=f.service_id ORDER BY x.id DESC LIMIT 1) reason,
  COALESCE(p.amount,0) paid,p.paid_at,p.note FROM fines f JOIN services v ON v.id=f.service_id
  LEFT JOIN attendance t ON t.user_id=f.user_id AND t.service_id=f.service_id LEFT JOIN payments p ON p.user_id=f.user_id AND p.service_id=f.service_id
  WHERE ? IS NULL OR f.user_id=? GROUP BY f.user_id,f.service_id HAVING SUM(f.amount)>0 OR paid>0 ORDER BY v.start DESC`, user, user)
  .map(c => ({ ...c, pending: Math.max(0, c.amount - c.paid), status: c.amount > c.paid ? 'pendiente' : 'pagada' }));
export function pay(u, s, { status, date, note }, admin) {
  if (status === 'pendiente') return run('DELETE FROM payments WHERE user_id=? AND service_id=?', u, s);
  const amount = total(u, s);
  if (status !== 'pagada' || amount <= 0) fail('No hay una multa que marcar como pagada');
  run('INSERT OR REPLACE INTO payments VALUES(?,?,?,?,?,?)', u, s, amount, date ? parseLocal(date + ' 12:00') : Date.now(), String(note || ''), admin);
}
