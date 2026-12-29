const m = document.querySelector('#m');
const el = (tag, cls = '', text = '', parent = m, props = {}) => {
    const e = Object.assign(document.createElement(tag), props);
    e.className = cls;
    e.textContent = text;
    parent.append(e);
    return e;
};
const date = (t, o = {
    dateStyle: 'short',
    timeStyle: 'short'
}) => t ? new Date(t).toLocaleString('es-BO', {timeZone: 'America/La_Paz', hour12: false, ...o}) : '';
const card = (title, parent = m) => {
    const c = el('section', 'card mb-3', '', parent), b = el('div', 'card-body', '', c);
    el('h2', 'h5', title, b);
    return b;
};
const button = (text, parent, onclick, cls = 'btn btn-info w-100 my-1') => el('button', cls, text, parent, {
    onclick,
    type: onclick ? 'button' : 'submit'
});
let watch, tab = 0;

async function api(url, body) {
    const r = await fetch('/api/' + url, body && {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify(body)
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j;
}

const act = async fn => {
    try {
        await fn();
        await load();
    } catch (e) {
        alert(e.message);
    }
};

function form(title, fields, send, parent) {
    const f = el('form', '', '', parent || card(title));
    for (const [name, label, type, options] of fields) {
        const cls = 'form-control my-1', optional = label.includes('opcional');
        el('label', 'form-label small mb-0 mt-2', label, f);
        if (options) {
            const i = el('select', 'form-select my-1', '', f, {name, required: !optional});
            el('option', '', label, i, {value: ''});
            options.forEach(([value, t]) => el('option', '', t, i, {value}));
            continue;
        }
        const picker = type === 'date' || type === 'time' || type === 'datetime';
        const i = el('input', cls, '', f, {
            name,
            placeholder: label,
            type: picker ? 'text' : type || 'text',
            required: !optional,
            step: 'any'
        });
        if (picker) flatpickr(i, {
            allowInput: true,
            time_24hr: true,
            noCalendar: type === 'time',
            enableTime: type !== 'date',
            dateFormat: {date: 'Y-m-d', time: 'H:i', datetime: 'Y-m-d H:i'}[type],
            altInput: type !== 'time',
            altFormat: type === 'date' ? 'd/m/Y' : 'd/m/Y H:i'
        });
    }
    button(title, f);
    f.onsubmit = e => {
        e.preventDefault();
        act(() => send(Object.fromEntries(new FormData(f))));
    };
    return f;
}

function table(title, heads, rows, parent) {
    const t = el('table', 'table table-sm', '', el('div', 'table-responsive', '', card(title, parent)));
    [heads, ...rows].forEach((r, i) => {
        const tr = el('tr', '', '', t);
        r.forEach(c => {
            const td = el(i ? 'td' : 'th', '', c instanceof Node ? '' : c ?? '', tr);
            if (c instanceof Node) td.append(c);
        });
    });
}

async function load() {
    navigator.geolocation?.clearWatch(watch);
    let me;
    try {
        me = await api('me');
    } catch {
        m.replaceChildren();
        const box = el('div', 'mx-auto mt-5', '', m, {style: 'max-width:380px'}),
            c = card('Control de asistencia', box);
        form('Ingresar', [['username', 'Usuario'], ['password', 'Contraseña', 'password']], b => api('login', b), c);
        return button('Entrar con este dispositivo', c, () => act(() => api('login-device', {})), 'btn btn-outline-light w-100 my-1');
    }
    const d = me.role === 'admin' && await api('admin/data');
    m.replaceChildren();
    const head = el('div', 'd-flex justify-content-between align-items-center mb-3');
    el('h1', 'h4 m-0', me.name, head);
    button('Salir', head, () => act(() => api('logout', {})), 'btn btn-outline-light');
    d ? admin(d) : client(me);
}

load();
