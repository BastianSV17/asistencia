export function distance(a, b, c, d) {
  const r = x => x * Math.PI / 180;
  const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
export const minutesLate = (start, now) => Math.max(0, Math.floor((now - start) / 60000));
export function fineFor(min, tiers = '10:2,20:5,30:10,99999:15') {
  if (min <= 0) return 0;
  const t = tiers.split(',').map(x => x.split(':').map(Number));
  return (t.find(([m]) => min <= m) ?? t.at(-1))[1];
}
export const inWindow = (start, now, open = 120, close = 60) =>
  now >= start - open * 60000 && now <= start + close * 60000;
// Fecha local de Bolivia (UTC-4, sin horario de verano)
export const parseLocal = s => Date.parse(String(s).replace(' ', 'T') + ':00-04:00');
// Multa por bloque iniciado. Los servicios creados antes conservan sus tramos.
export const lateFine = (min, v) => min <= 0 ? 0 : v.block ? Math.ceil(min / v.block) * v.rate : fineFor(min, v.tiers || undefined);
export const describe = v => v.block ? `Bs ${v.rate} por cada ${v.block} min de retraso (o fracción)`
  : (v.tiers || '10:2,20:5,30:10,99999:15').split(',').map(x => x.split(':')).map(([m, b]) => +m >= 99999 ? `más tarde Bs ${b}` : `hasta ${m} min Bs ${b}`).join(', ');
