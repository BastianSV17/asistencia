const flt = {by: 'Detalle'};
const day = t => new Date(t - 144e5).toISOString().slice(0, 10),
    hm = t => new Date(t - 144e5).toISOString().slice(11, 16);

function admin(d) {
    const row = el('div', 'row'), nav = el('nav', 'col-md-2 mb-3', '', row), main = el('div', 'col-md-10', '', row);
    const find = (l, id) => l.find(x => x.id === id), live = k => d[k].filter(x => !x.deleted);
    const opt = (l, f = x => x.name) => l.map(x => [x.id, f(x)]);
    const users = d.users.filter(u => u.role === 'user'), services = live('services');
    const label = s => `${s.name} ${date(s.start)}`;
    const send = (a, b) => act(() => api('admin/' + a, b));
    const add = (title, fields, action) => form(title, fields, b => api('admin/' + action, b), card(title, main));
    const list = (title, heads, rows) => table(title, heads, rows, main);
    const fill = (f, v) => Object.entries(v).forEach(([n, x]) => {
        const i = f.elements[n];
        if (i) i._flatpickr ? i._flatpickr.setDate(x ?? '') : i.value = x ?? '';
    });
    const edit = (title, fields, values, action, extra) => {
        const c = card(title, main);
        main.prepend(c.parentNode);
        fill(form('Guardar cambios', fields, b => api('admin/' + action, {...extra, ...b}), c), values);
        button('Cancelar', c, () => c.parentNode.remove(), 'btn btn-outline-light');
        c.scrollIntoView();
    };
    const acts = (...list) => {
        const s = document.createElement('div');
        s.className = 'd-flex gap-1';
        list.forEach(([t, fn]) => button(t, s, fn, 'btn btn-sm btn-outline-info'));
        return s;
    };
    const remove = (text, action, body) => ['Eliminar', () => confirm(`¿Eliminar ${text}?`) && send(action, body)];

    function reports() {
        const c = card('Reportes', main), bar = el('div', 'row g-2 no-print', '', c),
            out = el('div', 'table-responsive mt-3', '', c);
        let data = [];
        const pick = (key, title, options) => {
            const s = el('select', 'form-select', '', el('div', 'col-md-3', '', bar), {
                onchange: () => {
                    flt[key] = s.value;
                    draw();
                }
            });
            if (title) el('option', '', title, s, {value: ''});
            options.forEach(([value, t]) => el('option', '', t, s, {value}));
            s.value = flt[key] || (title ? '' : options[0][0]);
        };
        for (const [key, title] of [['from', 'Desde'], ['to', 'Hasta']]) {
            const i = el('input', 'form-control', '', el('div', 'col-md-3', '', bar), {
                placeholder: title,
                value: flt[key] || ''
            });
            flatpickr(i, {
                dateFormat: 'Y-m-d', altInput: true, altFormat: 'd/m/Y', onChange: (_, v) => {
                    flt[key] = v;
                    draw();
                }
            });
        }
        pick('user', 'Todos los usuarios', opt(users));
        pick('group', 'Todos los grupos', opt(d.groups));
        pick('kind', 'Todos los nombres de servicio', [...new Set(services.map(s => s.name))].map(n => [n, n]));
        pick('service', 'Todos los servicios', opt(services, label));
        pick('status', 'Todos los estados', ['pendiente', 'puntual', 'tardanza', 'manual', 'falta', 'justificada'].map(x => [x, x]));
        pick('by', '', ['Detalle', 'Usuario', 'Grupo', 'Servicio', 'Fecha'].map(x => [x, 'Agrupar: ' + x]));
        const key = x => x.user_id + '-' + x.service_id, att = new Map(d.attendance.map(a => [key(a), a])), money = {};
        d.fines.forEach(f => money[key(f)] = (money[key(f)] || 0) + f.amount);
        const rows = d.assignments.map(a => {
            const s = find(d.services, a.service_id), r = att.get(key(a));
            return {
                ...a,
                s,
                r,
                u: find(d.users, a.user_id),
                groups: d.members.filter(x => x.user_id === a.user_id).map(x => x.group_id),
                status: r?.status || 'pendiente',
                bs: money[key(a)] || 0
            };
        }).sort((a, b) => b.s.start - a.s.start);

        function draw() {
            const list = rows.filter(x => (!flt.from || day(x.s.start) >= flt.from) && (!flt.to || day(x.s.start) <= flt.to) && (!flt.user || x.user_id == flt.user)
                && (!flt.group || x.groups.includes(+flt.group)) && (!flt.kind || x.s.name === flt.kind) && (!flt.service || x.service_id == flt.service) && (!flt.status || x.status === flt.status));
            out.replaceChildren();
            const sum = list.reduce((n, x) => n + x.bs, 0);
            el('p', '', `${list.length} registros. Multas: Bs ${sum}`, out);
            const t = el('table', 'table table-sm table-hover', '', out);
            if (flt.by === 'Detalle') data = [['Fecha', 'Servicio', 'Usuario', 'Llegada', 'Estado', 'Multa Bs', 'Nota', 'Pago'], ...list.map(x => [date(x.s.start), x.s.name, x.u.name, x.r?.at ? hm(x.r.at) : '', x.status, x.bs, x.r?.note || '', d.charges.find(c => c.user_id === x.user_id && c.service_id === x.service_id)?.status || ''])];
            else {
                const states = ['puntual', 'tardanza', 'manual', 'falta', 'justificada', 'pendiente'],
                    totals = new Map();
                for (const x of list) {
                    const names = {
                        Usuario: [x.u.name], Servicio: [label(x.s)], Fecha: [date(x.s.start, {dateStyle: 'short'})],
                        Grupo: x.groups.length ? x.groups.filter(g => !flt.group || g == flt.group).map(g => find(d.groups, g).name) : ['Sin grupo']
                    }[flt.by];
                    for (const n of names) {
                        const v = totals.get(n) || [n, 0, 0, 0, 0, 0, 0, 0];
                        v[1 + states.indexOf(x.status)]++;
                        v[7] += x.bs;
                        totals.set(n, v);
                    }
                }
                data = [[flt.by, ...states, 'Multa Bs'], ...totals.values()];
            }
            data.forEach((r, i) => {
                const tr = el('tr', '', '', t);
                r.forEach(v => el(i ? 'td' : 'th', '', v, tr));
                if (i && flt.by === 'Detalle') {
                    const x = list[i - 1];
                    el('td', 'no-print', '', tr).append(acts(['Editar', () => edit(`${x.u.name}: ${label(x.s)}`,
                            [['status', 'Estado', '', [['presente', 'Asistió'], ['falta', 'Falta'], ['justificada', 'Falta justificada']]], ['at', 'Llegada (si asistió) (opcional)', 'datetime'], ['note', 'Motivo del cambio'], ['fine', 'Multa fija en Bs (opcional, vacío = automática)', 'number']],
                            {
                                status: x.r?.at ? 'presente' : x.r?.status,
                                at: `${day(x.r?.at || x.s.start)} ${hm(x.r?.at || x.s.start)}`
                            }, 'attendance', {user_id: x.user_id, service_id: x.service_id})],
                        remove('a esta persona del servicio', 'unassign', {
                            user_id: x.user_id,
                            service_id: x.service_id
                        })));
                }
            });
        }

        const exp = ext => {
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Reporte');
            XLSX.writeFile(wb, 'reporte.' + ext, {FS: ';'});
        };
        const tools = el('div', 'd-flex gap-2 mt-2 no-print', '', c);
        button('Exportar Excel', tools, () => exp('xlsx'), 'btn btn-success');
        button('Exportar CSV', tools, () => exp('csv'), 'btn btn-outline-light');
        button('Imprimir / PDF', tools, () => print(), 'btn btn-outline-light');
        draw();
    }

    function serviceForm(s) {
        const c = card(s ? 'Editar servicio' : 'Crear servicio', main);
        if (s) main.prepend(c.parentNode);
        const f = el('form', '', '', c);
        const field = (name, title, parent = f, props = {}) => {
            el('label', 'form-label mt-2 mb-0', title, parent);
            return el('input', 'form-control', '', parent, {name, ...props});
        };
        const select = (name, title, options) => {
            el('label', 'form-label mt-2 mb-0', title, f);
            const x = el('select', 'form-select', '', f, {name});
            options.forEach(([value, t]) => el('option', '', t, x, {value}));
            return x;
        };
        field('name', 'Nombre del servicio', f, {required: true, value: s?.name || ''});
        const loc = select('location_id', 'Ubicación', opt(live('locations')));
        if (s) loc.value = s.location_id;
        const time = field('time', 'Hora límite de llegada (desde aquí corre la multa)', f, {
            required: true,
            value: s ? hm(s.start) : ''
        });
        const box = el('div', 'border border-info rounded-3 p-3 mt-3', '', f);
        el('strong', '', 'Multas', box);
        const g = el('div', 'input-group my-2', '', box),
            num = (name, value, min, step) => el('input', 'form-control', '', g, {
                name,
                value,
                min,
                step,
                type: 'number',
                required: true
            });
        el('span', 'input-group-text', 'Cobrar Bs', g);
        const rate = num('rate', s?.rate ?? 1, 0, 'any');
        el('span', 'input-group-text', 'por cada', g);
        const block = num('block', s?.block ?? 1, 1, 1);
        el('span', 'input-group-text', 'min de retraso', g);
        const absent = field('absent', 'Multa si NO asiste (Bs)', box, {
            type: 'number',
            min: 0,
            step: 'any',
            required: true,
            value: s?.absent ?? find(d.kinds, s?.kind_id)?.absent ?? 30
        });
        const example = el('div', 'alert alert-info mt-2 mb-0', '', box, {style: 'white-space:pre-line'});
        const mode = !s && select('mode', '¿Cuántas veces?', [['one', 'Un solo servicio'], ['many', 'Serie semanal']]);
        const one = el('div', '', '', f), many = el('div', '', '', f);
        const first = field('date', 'Fecha', one, {value: s ? day(s.start) : ''}), from = field('', 'Desde', many),
            to = field('', 'Hasta', many);
        many.hidden = true;
        el('div', 'mt-2', 'Días que se repite:', many);
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((t, i) => {
            const l = el('label', 'me-3', '', many),
                b = el('input', 'form-check-input me-1', '', l, {type: 'checkbox', checked: i === 0});
            l.append(t);
            return b;
        });
        select('group_id', s ? 'Agregar un grupo (opcional)' : '¿Quiénes asisten?', [['', s ? 'Ninguno' : 'Asignar después'], ...opt(d.groups)]);
        if (s?.series) select('following', 'Aplicar cambios a (en serie, cada uno conserva su fecha)', [['no', 'Solo este'], ['si', 'Este y los siguientes']]);
        const preview = el('div', 'mt-2', '', f);
        button(s ? 'Guardar cambios' : 'Crear', f);
        if (s) button('Cancelar', f, () => c.parentNode.remove(), 'btn btn-outline-light w-100');
        flatpickr(time, {enableTime: true, noCalendar: true, time_24hr: true, allowInput: true, dateFormat: 'H:i'});
        [first, from, to].forEach(i => flatpickr(i, {dateFormat: 'Y-m-d', altInput: true, altFormat: 'd/m/Y'}));
        const plus = (t, n) => {
            const [h, min] = t.split(':').map(Number), x = (h * 60 + min + n) % 1440;
            return [Math.floor(x / 60), x % 60].map(v => String(v).padStart(2, '0')).join(':');
        };
        let dates = [];
        const update = () => {
            const t = time.value, size = +block.value, cost = n => Math.ceil(n / size) * +rate.value;
            example.textContent = !t || size < 1 ? 'Elija la hora límite para ver un ejemplo.' : [`Ejemplo: hasta las ${t} no paga.`,
                ...[1, 5, 10, 30].map(n => `Llega ${plus(t, n)} (${n} min tarde): paga Bs ${cost(n)}`),
                `Después de las ${plus(t, d.close)} es falta: paga Bs ${absent.value}.`,
                cost(d.close) > +absent.value ? `Atención: llegar muy tarde puede costar Bs ${cost(d.close)}, más que faltar.` : ''].join('\n');
            if (s) return;
            const series = mode.value === 'many';
            one.hidden = series;
            many.hidden = !series;
            dates = series || !first.value ? [] : [first.value];
            if (series && from.value && to.value) for (let x = Date.parse(from.value), n = 0; x <= Date.parse(to.value) && n < 800; x += 864e5, n++) if (days[new Date(x).getUTCDay()].checked) dates.push(new Date(x).toISOString().slice(0, 10));
            preview.textContent = dates.length ? `Se crearán ${dates.length} servicio(s): ${dates.map(x => x.split('-').reverse().join('/')).join(', ')}` : 'Elija las fechas';
        };
        f.oninput = f.onchange = update;
        f.onsubmit = e => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(f));
            s ? send('service', {...body, id: s.id}) : send('services', {...body, dates});
        };
        update();
        if (s) c.scrollIntoView();
    }

    const pages = {
        'Reportes': reports,
        'Multas y pagos': () => payments(d, main),
        'Servicios': () => {
            serviceForm();
            add('Agregar una persona a un servicio', [['user_id', 'Usuario', '', opt(users)], ['service_id', 'Servicio', '', opt(services, label)]], 'assignments');
            list('Servicios', ['Fecha y hora límite', 'Nombre', 'Retraso', 'Falta', 'Serie', 'Personas', 'Acciones'], services.map(s => [date(s.start), s.name,
                s.block ? `Bs ${s.rate} cada ${s.block} min` : 'Tramos anteriores', 'Bs ' + (s.absent ?? find(d.kinds, s.kind_id)?.absent ?? 30), s.series ? 'Sí' : 'No', d.assignments.filter(a => a.service_id === s.id).length,
                acts(['Editar', () => serviceForm(s)], ['Eliminar', () => confirm('¿Eliminar este servicio y anular sus multas?') && send('delService', {
                    id: s.id,
                    following: s.series && confirm('¿Eliminar TAMBIÉN los siguientes de la serie?') ? 'si' : 'no'
                })])]));
        },
        'Usuarios': () => {
            add('Crear usuario', [['name', 'Nombre completo'], ['username', 'Usuario'], ['password', 'Contraseña', 'password']], 'users');
            list('Usuarios', ['Nombre', 'Usuario', 'Estado', 'Teléfono', 'Acciones'], d.users.map(u => [u.name, u.username, u.active ? 'Activo' : 'Inactivo', date(u.device_at), acts(
                ['Editar', () => edit('Editar usuario', [['name', 'Nombre'], ['username', 'Usuario'], ['password', 'Nueva contraseña (opcional)', 'password'], ['active', 'Estado', '', [['1', 'Activo'], ['0', 'Inactivo']]]], u, 'users', {id: u.id})],
                ['Quitar teléfono', () => confirm('¿Revocar el teléfono?') && send('revoke', {user_id: u.id})])]));
        },
        'Grupos': () => {
            add('Crear grupo', [['name', 'Nombre']], 'groups');
            add('Agregar integrante', [['group_id', 'Grupo', '', opt(d.groups)], ['user_id', 'Usuario', '', opt(users)]], 'members');
            list('Grupos', ['Nombre', 'Acciones'], d.groups.map(g => [g.name, acts(['Renombrar', () => edit('Renombrar grupo', [['name', 'Nombre']], g, 'groups', {id: g.id})], remove(g.name, 'remove', {
                type: 'groups',
                id: g.id
            }))]));
            list('Integrantes', ['Grupo', 'Usuario', 'Acciones'], d.members.map(x => [find(d.groups, x.group_id).name, find(d.users, x.user_id).name, acts(remove('del grupo', 'unmember', x))]));
        },
        'Ubicaciones': () => {
            const c = card('Ubicación (toque el mapa)', main), div = el('div', '', '', c, {id: 'map'}),
                id = {value: null};
            const f = form('Guardar ubicación', [['name', 'Nombre'], ['lat', 'Latitud', 'number'], ['lng', 'Longitud', 'number'], ['radius', 'Radio en metros', 'number']], b => api('admin/locations', {
                ...b,
                id: id.value
            }), c);
            const map = L.map(div).setView([-17.39, -66.16], 13);
            let marker, circle;
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap'}).addTo(map);
            f.radius.value = 50;
            const draw = p => {
                f.lat.value = p.lat;
                f.lng.value = p.lng;
                if (!marker) {
                    marker = L.marker(p, {draggable: true}).addTo(map).on('dragend', () => draw(marker.getLatLng()));
                    circle = L.circle(p).addTo(map);
                }
                marker.setLatLng(p);
                circle.setLatLng(p).setRadius(+f.radius.value || 50);
            };
            map.on('click', e => draw(e.latlng));
            f.radius.oninput = () => marker && draw(marker.getLatLng());
            list('Ubicaciones', ['Nombre', 'Radio (m)', 'Acciones'], live('locations').map(l => [l.name, l.radius, acts(['Editar', () => {
                id.value = l.id;
                fill(f, l);
                draw({lat: l.lat, lng: l.lng});
                map.setView([l.lat, l.lng], 17);
                c.scrollIntoView();
            }], remove(l.name, 'remove', {type: 'locations', id: l.id}))]));
        },
        'Auditoría': () => list(`Integridad: ${d.integrity ? 'correcta' : 'ALTERADA'} (solo lectura)`, ['Fecha y hora', 'Responsable', 'Acción', 'Detalle'],
            d.audit.map(a => {
                const x = JSON.parse(a.data);
                return [date(x.at), find(d.users, x.admin)?.name, x.action, JSON.stringify(x.detail)];
            }))
    };
    Object.keys(pages).forEach((name, i) => button(name, nav, () => {
        tab = i;
        load();
    }, `btn w-100 mb-1 ${i === tab ? 'btn-info' : 'btn-outline-light'}`));
    Object.values(pages)[tab]();
}
