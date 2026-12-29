import bcrypt from 'bcryptjs';
import { all, get, run, tx, audit, verifyAudit } from '../db.js';
import { parseLocal } from '../rules.js';
import { fail, record, total, setFine, setAttendance, recalc, absences } from '../services/attendanceService.js';
import { charges, pay } from '../services/paymentService.js';
import { CLOSE } from '../config.js';
const text = v => String(v ?? '').trim() || fail('Complete todos los campos');
const num = (v, min, max) => v !== '' && +v >= min && +v <= max ? +v : fail('Número fuera de rango');
const save = (t, id, o) => {
  const k = Object.keys(o), v = Object.values(o);
  if (id) run(`UPDATE ${t} SET ${k.map(x => x + '=?')} WHERE id=?`, ...v, +id);
  else return run(`INSERT INTO ${t}(${k}) VALUES(${k.map(() => '?')})`, ...v).lastInsertRowid;
};
const addGroup = (s, g) => g && run('INSERT OR IGNORE INTO assignments(user_id,service_id) SELECT user_id,? FROM members WHERE group_id=?', s, +g);
const time = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : fail('Hora inválida');
const when = (d, t) => parseLocal(`${d} ${time(t)}`) || fail('Fecha inválida');
const place = id => get('SELECT id FROM locations WHERE id=? AND deleted=0', +id)?.id ?? fail('Elija una ubicación');
const series = b => {
  const v = get('SELECT * FROM services WHERE id=? AND deleted=0', +b.id) || fail('Servicio no existe');
  return b.following === 'si' && v.series ? all('SELECT * FROM services WHERE series=? AND start>=? AND deleted=0', v.series, v.start) : [v];
};
const unassign = (u, s) => {
  run('DELETE FROM attendance WHERE user_id=? AND service_id=?', u, s); setFine(u, s, 0, 'Anulación');
  run('DELETE FROM assignments WHERE user_id=? AND service_id=?', u, s);
};
const penalty = b => ({ block: Math.round(num(b.block, 1, 240)), rate: num(b.rate, 0, 10000), absent: num(b.absent, 0, 10000) });
const actions = {
  pay: (b, admin) => { pay(+b.user_id, +b.service_id, b, admin); },
  payAll: (b, admin) => charges(+b.user_id).filter(c => c.pending > 0).map(c => { pay(c.user_id, c.service_id, { status: 'pagada' }, admin); return { service_id: c.service_id, bs: c.pending }; }),
  users: b => {
    const o = { name: text(b.name), username: text(b.username) };
    if (b.password || !b.id) o.hash = bcrypt.hashSync(String(b.password).length >= 8 ? String(b.password) : fail('Contraseña de 8+ caracteres'), 12);
    if (!b.id) Object.assign(o, { role: 'user', created: Date.now() });
    else if (get('SELECT role FROM users WHERE id=?', +b.id).role === 'user') o.active = b.active === '0' ? 0 : 1;
    save('users', b.id, o);
  },
  groups: b => save('groups', b.id, { name: text(b.name) }),
  members: b => run('INSERT INTO members VALUES(?,?)', +b.group_id, +b.user_id),
  unmember: b => run('DELETE FROM members WHERE group_id=? AND user_id=?', +b.group_id, +b.user_id),
  locations: b => save('locations', b.id, { name: text(b.name), lat: num(b.lat, -90, 90), lng: num(b.lng, -180, 180), radius: num(b.radius, 5, 5000) }),
  services: b => {
    const dates = Array.isArray(b.dates) && b.dates.length && b.dates.length <= 200 ? b.dates : fail('Elija fechas (máximo 200)');
    const sid = dates.length > 1 ? String(Date.now()) : null;
    for (const d of dates) addGroup(save('services', 0, { name: text(b.name), start: when(d, b.time), location_id: place(b.location_id), series: sid, ...penalty(b) }), b.group_id);
  },
  service: b => {
    for (const v of series(b)) {
      const d = b.following === 'si' ? new Date(v.start - 144e5).toISOString().slice(0, 10) : b.date;
      save('services', v.id, { name: text(b.name), start: when(d, b.time), location_id: place(b.location_id), ...penalty(b) });
      addGroup(v.id, b.group_id); recalc(v.id);
    }
  },
  delService: b => {
    for (const v of series(b)) {
      for (const a of all('SELECT user_id u FROM assignments WHERE service_id=?', v.id)) unassign(a.u, v.id);
      save('services', v.id, { deleted: 1 });
    }
  },
  assignments: b => run('INSERT INTO assignments(user_id,service_id) VALUES(?,?)', +b.user_id, +b.service_id),
  unassign: b => unassign(+b.user_id, +b.service_id),
  attendance: (b, admin) => {
    setAttendance(+b.user_id, +b.service_id, b, admin);
    if (b.fine !== '' && b.fine != null) setFine(+b.user_id, +b.service_id, num(b.fine, 0, 10000), 'Ajuste manual');
  },
  remove: b => {
    const id = +b.id;
    if (b.type === 'groups') { run('DELETE FROM members WHERE group_id=?', id); run('DELETE FROM groups WHERE id=?', id); }
    else if (b.type === 'kinds') run("UPDATE kinds SET deleted=1,name=name||' #'||id WHERE id=?", id);
    else if (b.type === 'locations') {
      if (get('SELECT 1 FROM services WHERE location_id=? AND deleted=0', id)) fail('La ubicación está en uso');
      save('locations', id, { deleted: 1 });
    } else fail('Tipo inválido');
  },
  revoke: b => { run('UPDATE users SET device=NULL,device_at=NULL WHERE id=?', +b.user_id); run('DELETE FROM sessions WHERE user_id=?', +b.user_id); }
};
export function data(req, res) {
  const table = (n, extra = '') => all(`SELECT * FROM ${n} ${extra}`);
  res.json({ close: CLOSE, charges: charges(), users: all('SELECT id,name,username,role,active,device_at FROM users'), groups: table('groups'), members: table('members'), locations: table('locations'), kinds: table('kinds'),
    services: table('services', 'ORDER BY start DESC'), assignments: table('assignments'), attendance: table('attendance', 'ORDER BY id DESC'),
    fines: table('fines'), audit: table('audit', 'ORDER BY id DESC LIMIT 300'), integrity: verifyAudit() });
}
export function action(req, res) {
  const name = req.params.action;
  if (!Object.hasOwn(actions, name)) fail('Acción desconocida', 404);
  tx(() => {
    const q = req.body, t = { users: 'users', groups: 'groups', locations: 'locations', kinds: 'kinds', service: 'services', delService: 'services', remove: ['groups', 'kinds', 'locations'].includes(q.type) && q.type }[name];
    const { hash, device, ...old } = (t && q.id && get(`SELECT * FROM ${t} WHERE id=?`, +q.id)) || {};
    const before = q.user_id && q.service_id ? { ...record(+q.user_id, +q.service_id), multa: total(+q.user_id, +q.service_id), pago: get('SELECT * FROM payments WHERE user_id=? AND service_id=?', +q.user_id, +q.service_id) } : old;
    const result = actions[name](req.body, req.user.id);
    const { password, ...after } = req.body;
    audit(req.user.id, name, { before, after, ...(name === 'payAll' && { result }) }, req.ip);
  });
  absences(); res.json({});
}
