import { all, get, run, tx } from '../db.js';
import { OPEN, CLOSE, TIERS, ABSENT } from '../config.js';
import { distance, minutesLate, lateFine, inWindow, parseLocal } from '../rules.js';
export const fail = (m, code = 400) => { throw Object.assign(new Error(m), { code }); };
const assigned = (u, s) => get(`SELECT v.start,l.lat,l.lng,l.radius,k.tiers,k.absent FROM assignments a JOIN services v ON v.id=a.service_id
  JOIN locations l ON l.id=v.location_id LEFT JOIN kinds k ON k.id=v.kind_id WHERE a.user_id=? AND v.id=?`, u, s) || fail('No asignado');
export const record = (u, s) => get('SELECT * FROM attendance WHERE user_id=? AND service_id=?', u, s);
export const total = (u, s) => get('SELECT TOTAL(amount) t FROM fines WHERE user_id=? AND service_id=?', u, s).t;
export function setFine(u, s, want, why) {
  const d = want - total(u, s);
  if (d) run('INSERT INTO fines(user_id,service_id,amount,reason,at) VALUES(?,?,?,?,?)', u, s, d, why, Date.now());
}
const info = s => get('SELECT v.start,v.block,v.rate,k.tiers,COALESCE(v.absent,k.absent) absent FROM services v LEFT JOIN kinds k ON k.id=v.kind_id WHERE v.id=?', s);
export function settle(u, s) {
  const r = record(u, s), v = info(s);
  if (r?.status === 'falta') return setFine(u, s, v.absent ?? ABSENT, 'Inasistencia');
  if (!r?.at || r.status === 'justificada') return setFine(u, s, 0, 'Anulación / justificación');
  const m = minutesLate(v.start, r.at);
  setFine(u, s, lateFine(m, { ...v, tiers: v.tiers || TIERS }), `Tardanza ${m} min`);
}
export function absences() {
  tx(() => {
    for (const a of all(`SELECT a.user_id u,a.service_id s FROM assignments a JOIN services v ON v.id=a.service_id JOIN users p ON p.id=a.user_id
      WHERE p.active=1 AND v.start+?<? AND NOT EXISTS(SELECT 1 FROM attendance t WHERE t.user_id=a.user_id AND t.service_id=a.service_id)`, CLOSE * 60000, Date.now())) {
      run("INSERT INTO attendance(user_id,service_id,status) VALUES(?,?,'falta')", a.u, a.s); settle(a.u, a.s);
    }
  });
}
export function attend(u, { service, lat, lng, accuracy }) {
  const now = Date.now(), s = +service;
  if (![lat, lng, accuracy].every(Number.isFinite)) fail('GPS inválido');
  const v = assigned(u, s);
  if (!inWindow(v.start, now, OPEN, CLOSE)) fail('Fuera del horario');
  if (accuracy < 0 || accuracy > 100) fail('Precisión GPS insuficiente');
  if (distance(lat, lng, v.lat, v.lng) > v.radius) fail('Fuera de ubicación');
  return tx(() => {
    if (record(u, s)) fail('Ya registrado');
    const status = minutesLate(v.start, now) ? 'tardanza' : 'puntual';
    run('INSERT INTO attendance(user_id,service_id,at,status) VALUES(?,?,?,?)', u, s, now, status);
    settle(u, s);
    return { status };
  });
}
export function setAttendance(u, s, { status, at, note }, admin) {
  assigned(u, s);
  const when = status === 'presente' ? parseLocal(at) || fail('Indique la hora de llegada') : null;
  if (!['presente', 'falta', 'justificada'].includes(status)) fail('Estado inválido');
  run('DELETE FROM attendance WHERE user_id=? AND service_id=?', u, s);
  run('INSERT INTO attendance(user_id,service_id,at,status,note,admin_id) VALUES(?,?,?,?,?,?)', u, s, when, when ? 'manual' : status, String(note || ''), admin);
  settle(u, s);
}
export function recalc(s) {
  for (const r of all('SELECT * FROM attendance WHERE service_id=?', s)) {
    if (r.status === 'falta' && info(s).start + CLOSE * 60000 > Date.now()) run('DELETE FROM attendance WHERE id=?', r.id);
    else if (r.status === 'puntual' || r.status === 'tardanza') run('UPDATE attendance SET status=? WHERE id=?', minutesLate(info(s).start, r.at) ? 'tardanza' : 'puntual', r.id);
    settle(r.user_id, s);
  }
}
