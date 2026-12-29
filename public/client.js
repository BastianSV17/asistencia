let ctab = 'Inicio';
const fullDay = t => date(t, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}),
    hour = t => date(t, {hour: '2-digit', minute: '2-digit'});
const colors = {
    puntual: 'success',
    pagada: 'success',
    tardanza: 'warning',
    manual: 'info',
    justificada: 'info',
    falta: 'danger',
    pendiente: 'danger'
};
const badge = (text, parent) => el('span', `badge fs-6 text-bg-${colors[text] || 'secondary'}`, text.toUpperCase(), parent);
const line = (label, value, parent) => {
    const p = el('div', 'd-flex justify-content-between gap-3 border-bottom border-secondary-subtle py-2', '', parent);
    el('span', 'opacity-75', label, p);
    el('strong', 'text-end', value, p);
};
const tiles = (items, parent) => {
    const r = el('div', 'row g-2 mb-3', '', parent);
    for (const [label, value] of items) {
        const c = el('div', 'card text-center p-2', '', el('div', 'col-4', '', r));
        el('div', 'fs-3 fw-bold', value, c);
        el('div', 'small', label, c);
    }
};

function client(me) {
    const root = el('div', 'mx-auto', '', m, {style: 'max-width:520px;padding-bottom:100px'}),
        offset = me.now - Date.now(), live = [];
    const top = el('div', 'position-sticky top-0 d-flex justify-content-end z-3 py-2', '', root);
    button(me.debt ? `Debes Bs ${me.debt}` : 'Sin deudas', top, () => show('Multas'), `btn btn-lg fw-bold shadow btn-${me.debt ? 'danger' : 'success'}`);
    const pages = Object.fromEntries(['Inicio', 'Multas', 'Historial'].map(n => [n, el('div', '', '', root)]));
    const nav = el('nav', 'card position-fixed bottom-0 start-0 w-100 flex-row gap-2 p-2 z-3', '', m);
    const tabs = Object.keys(pages).map(n => [n, button(n, nav, () => show(n))]);

    function show(name) {
        ctab = name;
        for (const n in pages) pages[n].hidden = n !== name;
        tabs.forEach(([n, b]) => b.className = `btn flex-fill py-3 ${n === name ? 'btn-info' : 'btn-outline-light'}`);
    }

    const home = pages.Inicio, count = s => me.history.filter(h => h.status === s).length;
    el('p', 'text-capitalize fs-5', fullDay(me.now), home);
    tiles([['Puntual', count('puntual')], ['Tardanzas', count('tardanza')], ['Faltas', count('falta')]], home);
    if (me.device !== 'vinculado') {
        const c = card(me.device === 'ninguno' ? 'Teléfono sin vincular' : 'Teléfono no autorizado', home);
        if (me.device === 'ninguno') button('Vincular este teléfono', c, () => act(() => api('device', {})));
        else el('p', '', 'Pida al administrador que retire el teléfono anterior.', c);
    }
    if (!me.services.length) el('p', '', 'No tiene servicios en los próximos dos días.', card('Próximos servicios', home));
    let pos;
    for (const v of me.services) {
        const c = card(v.name, home);
        line('Fecha', fullDay(v.start), c);
        line('Hora límite', hour(v.start), c);
        line('Lugar', `${v.place} (radio ${v.radius} m)`, c);
        line('Puede marcar', `de ${hour(v.start - me.open * 60000)} a ${hour(v.start + me.close * 60000)}`, c);
        line('Multa por retraso', v.late, c);
        line('Si no asiste', 'Bs ' + v.absent, c);
        const b = button('Registrar asistencia', c, () => act(() => api('attend', {
            service: v.id,
            lat: pos.latitude,
            lng: pos.longitude,
            accuracy: pos.accuracy
        })), 'btn btn-success w-100 big mt-3');
        live.push([v, b, el('p', 'text-center mt-2', '', c)]);
    }
    const sum = k => me.fines.reduce((n, f) => n + f[k], 0);
    tiles([['Pendiente Bs', sum('pending')], ['Pagado Bs', sum('paid')], ['Multas', me.fines.length]], pages.Multas);
    if (!me.fines.length) el('p', '', 'No tiene multas.', card('Mis multas', pages.Multas));
    for (const f of me.fines) {
        const c = card(f.name, pages.Multas);
        badge(f.status, c);
        line('Fecha del servicio', fullDay(f.start), c);
        line('Hora programada', hour(f.start), c);
        line('Su llegada', f.at ? hour(f.at) : 'Sin registro', c);
        line('Motivo', f.reason, c);
        line('Multa', 'Bs ' + f.amount, c);
        line('Pagado', 'Bs ' + f.paid, c);
        line('Por pagar', 'Bs ' + f.pending, c);
        if (f.paid_at) line('Fecha de pago', date(f.paid_at, {dateStyle: 'short'}), c);
        if (f.paid > f.amount) line('Saldo a su favor', 'Bs ' + (f.paid - f.amount), c);
        if (f.note) line('Nota', f.note, c);
    }
    if (!me.history.length) el('p', '', 'Aún no hay registros.', card('Historial', pages.Historial));
    for (const h of me.history) {
        const c = card(h.name, pages.Historial), f = me.fines.find(x => x.service_id === h.id);
        badge(h.status, c);
        line('Fecha', fullDay(h.start), c);
        line('Lugar', h.place, c);
        line('Hora programada', hour(h.start), c);
        line('Su llegada', h.at ? hour(h.at) : 'Sin registro', c);
        if (h.at) line('Retraso', Math.max(0, Math.floor((h.at - h.start) / 60000)) + ' min', c);
        line('Multa', f ? `Bs ${f.amount} (${f.status})` : 'Sin multa', c);
    }
    show(ctab);
    const refresh = () => live.forEach(([v, b, note]) => {
        const now = Date.now() + offset;
        const far = pos && Math.round(Math.hypot((pos.latitude - v.lat) * 111320, (pos.longitude - v.lng) * 111320 * Math.cos(v.lat * Math.PI / 180)));
        const why = v.status ? 'Ya registrado: ' + v.status : me.device !== 'vinculado' ? 'Teléfono no autorizado'
            : now < v.start - me.open * 60000 ? 'Todavía no está habilitado' : now > v.start + me.close * 60000 ? 'Servicio finalizado'
                : !pos ? 'Esperando ubicación GPS' : far > v.radius ? `Fuera de ubicación (a ${far} m)` : '';
        b.disabled = !!why;
        note.textContent = why || 'Disponible: puede registrar su asistencia';
    });
    refresh();
    if (live.length) watch = navigator.geolocation.watchPosition(p => {
        pos = p.coords;
        refresh();
    }, () => live.forEach(x => x[2].textContent = 'Active el permiso de ubicación'), {enableHighAccuracy: true});
}
