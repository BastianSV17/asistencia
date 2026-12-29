const pflt = { user: '', status: '' };
function payments(d, main) {
  const c = card('Multas y pagos', main), bar = el('div', 'row g-2 no-print', '', c), out = el('div', 'table-responsive mt-3', '', c);
  const name = id => d.users.find(u => u.id === id)?.name;
  let data = [];
  const pick = (key, title, options) => {
    const s = el('select', 'form-select', '', el('div', 'col-md-4', '', bar), { onchange: () => { pflt[key] = s.value; draw(); } });
    el('option', '', title, s, { value: '' }); options.forEach(([value, t]) => el('option', '', t, s, { value })); s.value = pflt[key];
  };
  pick('user', 'Todos los usuarios', d.users.filter(u => u.role === 'user').map(u => [u.id, u.name]));
  pick('status', 'Pendientes y pagadas', [['pendiente', 'Pendientes'], ['pagada', 'Pagadas']]);
  function edit(x) {
    const b = card(`Pago: ${name(x.user_id)}, ${x.name}`, main); main.prepend(b.parentNode);
    const f = form('Guardar pago', [['status', 'Estado', '', [['pendiente', 'Pendiente'], ['pagada', 'Pagada']]], ['date', 'Fecha de pago (opcional)', 'date'], ['note', 'Nota (opcional)']],
      v => api('admin/pay', { ...v, user_id: x.user_id, service_id: x.service_id }), b);
    f.elements.status.value = x.status; f.elements.note.value = x.note || ''; if (x.paid_at) f.elements.date._flatpickr.setDate(day(x.paid_at));
    button('Cancelar', b, () => b.parentNode.remove(), 'btn btn-outline-light'); b.scrollIntoView();
  }
  function draw() {
    const rows = d.charges.filter(x => (!pflt.user || x.user_id == pflt.user) && (!pflt.status || x.status === pflt.status));
    const sum = k => rows.reduce((n, x) => n + x[k], 0);
    out.replaceChildren(); el('p', 'fs-5', `Pendiente: Bs ${sum('pending')}. Pagado: Bs ${sum('paid')}.`, out);
    if (pflt.user && sum('pending')) button(`Marcar todo lo de ${name(+pflt.user)} como pagado`, out, () => confirm('¿Confirmar el pago de todas sus multas pendientes?') && act(() => api('admin/payAll', { user_id: pflt.user })), 'btn btn-success mb-2');
    data = [['Usuario', 'Servicio', 'Fecha', 'Motivo', 'Multa Bs', 'Pagado Bs', 'Pendiente Bs', 'Estado', 'Fecha de pago', 'Nota'],
      ...rows.map(x => [name(x.user_id), x.name, date(x.start), x.reason, x.amount, x.paid, x.pending, x.status, x.paid_at ? date(x.paid_at, { dateStyle: 'short' }) : '', x.note || ''])];
    const t = el('table', 'table table-sm', '', out);
    data.forEach((r, i) => {
      const tr = el('tr', '', '', t); r.forEach(v => el(i ? 'td' : 'th', '', v, tr));
      if (!i) return;
      const x = rows[i - 1], cell = el('td', 'no-print text-nowrap', '', tr), next = x.status === 'pagada' ? 'pendiente' : 'pagada';
      button('Marcar ' + next, cell, () => act(() => api('admin/pay', { user_id: x.user_id, service_id: x.service_id, status: next })), `btn btn-sm me-1 btn-${next === 'pagada' ? 'success' : 'outline-light'}`);
      button('Editar', cell, () => edit(x), 'btn btn-sm btn-outline-info');
    });
  }
  const exp = ext => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Multas'); XLSX.writeFile(wb, 'multas.' + ext, { FS: ';' }); };
  const tools = el('div', 'd-flex gap-2 mt-2 no-print', '', c);
  button('Exportar Excel', tools, () => exp('xlsx'), 'btn btn-success'); button('Exportar CSV', tools, () => exp('csv'), 'btn btn-outline-light'); button('Imprimir / PDF', tools, () => print(), 'btn btn-outline-light');
  draw();
}
