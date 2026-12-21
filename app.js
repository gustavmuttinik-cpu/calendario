'use strict';
const API = 'https://www.googleapis.com/calendar/v3';
const SCOPE = 'https://www.googleapis.com/auth/calendar';
const $ = s => document.querySelector(s);
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const state = {
  view: localStorage.view || 'month',
  date: new Date(),
  cals: [],
  hidden: new Set(JSON.parse(localStorage.hiddenCals || '[]')),
  events: [],
  token: null, tokenExp: 0, client: null, demo: false,
  editing: null,
};

const mqMobile = matchMedia('(max-width:760px), (pointer:coarse) and (max-height:500px)');
const NATIVE = !!window.Native; // dentro de la app de Android
const isMobile = () => NATIVE || mqMobile.matches;
if (!NATIVE) mqMobile.addEventListener('change', () => location.reload());

/* ---------- utilidades de fecha ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const startOfWeek = d => { const x = sod(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const toLocalInput = d => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmtTime = d => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isAll = e => !!e.start.date;
const evStart = e => isAll(e) ? new Date(e.start.date + 'T00:00:00') : new Date(e.start.dateTime);
const evEnd = e => isAll(e) ? new Date(e.end.date + 'T00:00:00') : new Date(e.end.dateTime);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.hidden = true, 3500);
}

/* ---------- autenticación (Google Identity Services) ---------- */
const getClientId = () => (window.CONFIG && CONFIG.CLIENT_ID) || localStorage.clientId || '';

function setToken(r) {
  state.token = r.access_token;
  state.tokenExp = Date.now() + (r.expires_in - 60) * 1000;
  localStorage.tok = JSON.stringify({ t: state.token, e: state.tokenExp });
}

function initClient() {
  if (state.client || !getClientId() || !window.google?.accounts) return;
  state.client = google.accounts.oauth2.initTokenClient({
    client_id: getClientId(),
    scope: SCOPE,
    error_callback: e => state.authErr?.(e),
    callback: r => {
      if (r.error) { $('#loginErr').textContent = 'Error de Google: ' + r.error; showLogin(); return; }
      setToken(r); localStorage.signedIn = '1'; start();
    },
  });
}
window.gsiReady = () => { initClient(); autoLogin(); };

function refreshToken() {
  return new Promise((res, rej) => {
    initClient();
    if (!state.client) return rej(new Error('Sin cliente de Google'));
    state.authErr = e => rej(new Error(e.type || 'ventana cerrada'));
    state.client.callback = r => {
      if (r.error) return rej(new Error(r.error));
      setToken(r); res();
    };
    state.client.requestAccessToken({ prompt: '', login_hint: localStorage.hint || undefined });
  });
}

function showLogin() {
  $('#shell').hidden = true; $('#login').hidden = false;
  const hasId = !!getClientId();
  $('#setup').hidden = hasId; $('#signIn').hidden = !hasId;
}

function restoreToken() {
  try {
    const s = JSON.parse(localStorage.tok || 'null');
    if (s && s.e > Date.now()) { state.token = s.t; state.tokenExp = s.e; }
  } catch { /* ignorar */ }
}

function autoLogin() {
  if (M.on) return;
  if (state.demo || state.token || localStorage.signedIn !== '1') return;
  try {
    const s = JSON.parse(localStorage.tok || 'null');
    if (s && s.e > Date.now()) { state.token = s.t; state.tokenExp = s.e; start(); return; }
  } catch { /* ignorar */ }
  refreshToken().then(start).catch(() => showLogin());
}

/* ---------- app de Android: mismas rutas, pero contra el calendario del móvil ---------- */
const nativeWait = new Map();
window.nativeDone = (id, ok, r) => { const w = nativeWait.get(id); nativeWait.delete(id); ok ? w?.res(r) : w?.rej(new Error(r)); };
window.nativeNew = () => M.nuevo(); // tocar el widget
window.nativeChanged = () => { if (!document.hidden) M.sync(); };
function nativeApi(path, opt) {
  return new Promise((res, rej) => {
    const id = nativeApi.n = (nativeApi.n || 0) + 1;
    nativeWait.set(id, { res, rej });
    Native.call(id, opt.method || 'GET', path, opt.body || '');
  });
}

/* ---------- API ---------- */
async function api(path, opt = {}) {
  if (state.demo) return demoApi(path, opt);
  if (NATIVE) return nativeApi(path, opt);
  const expired = () => Object.assign(new Error('la sesión ha caducado'), { auth: true });
  if (Date.now() > state.tokenExp) { if (isMobile()) throw expired(); await refreshToken(); }
  const r = await fetch(API + path, {
    ...opt,
    headers: { Authorization: 'Bearer ' + state.token, 'Content-Type': 'application/json', ...(opt.headers || {}) },
  });
  if (r.status === 204) return null;
  if (r.status === 401) { state.tokenExp = 0; throw expired(); }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.error?.message || ('HTTP ' + r.status));
  }
  return r.json();
}
const calPath = id => `/calendars/${encodeURIComponent(id)}/events`;

/* ---------- carga de datos ---------- */
async function start() {
  if (isMobile()) { M.start(); return; }
  $('#login').hidden = true; $('#shell').hidden = false;
  $('#demoNote').hidden = !state.demo;
  try {
    const r = await api('/users/me/calendarList');
    state.cals = r.items.filter(c => !c.deleted);
  } catch (e) {
    toast('No se pudieron cargar los calendarios: ' + e.message);
    state.cals = JSON.parse(localStorage.calcache || '[]');
  }
  localStorage.calcache = JSON.stringify(state.cals);
  renderCals();
  await load();
}

function range() {
  const d = state.date;
  if (state.view === 'month') {
    const s = startOfWeek(new Date(d.getFullYear(), d.getMonth(), 1));
    return [s, addDays(s, 42)];
  }
  if (state.view === 'week') { const s = startOfWeek(d); return [s, addDays(s, 7)]; }
  const s = sod(d); return [s, addDays(s, 30)];
}

async function load() {
  const [from, to] = range();
  const key = state.view + from.toISOString();
  const cals = state.cals.filter(c => !state.hidden.has(c.id));
  try {
    const res = await Promise.all(cals.map(c =>
      api(`${calPath(c.id)}?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(from.toISOString())}&timeMax=${encodeURIComponent(to.toISOString())}`)
        .then(r => (r.items || []).filter(i => i.status !== 'cancelled').map(i => ({ ...i, _cal: c })))));
    state.events = res.flat();
    if (!state.demo) localStorage.evcache = JSON.stringify({ key, ev: state.events });
  } catch (e) {
    const c = JSON.parse(localStorage.evcache || 'null');
    state.events = c && c.key === key ? c.ev.filter(x => !state.hidden.has(x._cal.id)) : [];
    toast('Sin conexión, mostrando datos guardados. ' + e.message);
  }
  render();
  scheduleNotifs();
}

/* ---------- render ---------- */
function renderCals() {
  $('#cals').innerHTML = state.cals.map(c => `
    <li><label style="--c:${c.backgroundColor || '#1a73e8'}">
      <input type="checkbox" data-id="${esc(c.id)}" ${state.hidden.has(c.id) ? '' : 'checked'}>
      <span class="dot"></span>${esc(c.summaryOverride || c.summary)}</label></li>`).join('');
}

function render() {
  const d = state.date;
  const fmt = (o, x = d) => x.toLocaleDateString('es-ES', o);
  if (state.view === 'month') $('#title').textContent = fmt({ month: 'long', year: 'numeric' });
  else if (state.view === 'week') {
    const s = startOfWeek(d), e = addDays(s, 6);
    $('#title').textContent = `${fmt({ day: 'numeric', month: 'short' }, s)} – ${fmt({ day: 'numeric', month: 'short', year: 'numeric' }, e)}`;
  } else $('#title').textContent = 'Próximos 30 días';
  $('#view').value = state.view;
  $('#main').innerHTML = state.view === 'month' ? monthHTML() : state.view === 'week' ? weekHTML() : agendaHTML();
  if (state.view === 'week') {
    const main = $('#main');
    if (!render.scrolled) { main.scrollTop = 7.5 * 48; render.scrolled = true; }
  }
}

function eventsOnDay(day) {
  const a = sod(day), b = addDays(a, 1);
  return state.events.filter(e => evStart(e) < b && evEnd(e) > a)
    .sort((x, y) => (isAll(y) - isAll(x)) || (evStart(x) - evStart(y)));
}
const color = e => e._cal.backgroundColor || '#1a73e8';
const evAttr = e => `data-id="${esc(e.id)}" data-cal="${esc(e._cal.id)}"`;

function monthHTML() {
  const [s] = range();
  const names = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  let h = `<div class="dowrow">${names.map(n => `<div>${n}</div>`).join('')}</div><div class="month">`;
  const today = ymd(new Date());
  for (let i = 0; i < 42; i++) {
    const day = addDays(s, i), evs = eventsOnDay(day);
    const cls = ['cell', day.getMonth() !== state.date.getMonth() ? 'other' : '', ymd(day) === today ? 'today' : ''].join(' ');
    h += `<div class="${cls}" data-day="${ymd(day)}"><span class="n">${day.getDate()}</span>`;
    h += evs.slice(0, 3).map(e => `<span class="chip ${isAll(e) ? '' : 'timed'}" style="--c:${color(e)}" ${evAttr(e)}>${isAll(e) ? '' : fmtTime(evStart(e)) + ' '}${esc(e.summary || '(sin título)')}</span>`).join('');
    if (evs.length > 3) h += `<div class="more">+${evs.length - 3} más</div>`;
    h += '</div>';
  }
  return h + '</div>';
}

function weekHTML() {
  const s = startOfWeek(state.date), today = ymd(new Date());
  const days = [...Array(7)].map((_, i) => addDays(s, i));
  let h = '<div class="week"><div class="whead"><div></div>';
  h += days.map(d => `<div class="${ymd(d) === today ? 'today' : ''}"><div class="d">${d.toLocaleDateString('es-ES', { weekday: 'short' })}</div><span class="num">${d.getDate()}</span>
    <div class="wallday">${eventsOnDay(d).filter(isAll).map(e => `<span class="chip" style="--c:${color(e)}" ${evAttr(e)}>${esc(e.summary || '(sin título)')}</span>`).join('')}</div></div>`).join('');
  h += '</div><div class="wbody"><div class="hours">' + [...Array(24)].map((_, i) => `<div>${i ? pad(i) + ':00' : ''}</div>`).join('') + '</div>';
  for (const d of days) {
    const a = sod(d), b = addDays(a, 1);
    const evs = eventsOnDay(d).filter(e => !isAll(e));
    // reparto en carriles para eventos que se solapan
    const lanes = [];
    const placed = evs.map(e => {
      const st = new Date(Math.max(evStart(e), a)), en = new Date(Math.min(evEnd(e), b));
      let l = lanes.findIndex(end => end <= st);
      if (l < 0) { l = lanes.length; lanes.push(0); }
      lanes[l] = en;
      return { e, st, en, l };
    });
    const n = Math.max(1, lanes.length);
    h += `<div class="col ${ymd(d) === today ? 'today' : ''}" data-day="${ymd(d)}">`;
    h += placed.map(({ e, st, en, l }) => {
      const top = (st - a) / 3600000 * 48, ht = Math.max(18, (en - st) / 3600000 * 48 - 2);
      return `<div class="wev" style="--c:${color(e)};top:${top}px;height:${ht}px;left:${l * 100 / n}%;width:${100 / n}%" ${evAttr(e)}><b>${fmtTime(st)}</b> ${esc(e.summary || '(sin título)')}</div>`;
    }).join('');
    if (ymd(d) === today) { const now = new Date(); h += `<div class="nowline" style="top:${(now - a) / 3600000 * 48}px"></div>`; }
    h += '</div>';
  }
  return h + '</div></div>';
}

function agendaHTML() {
  const [s] = range();
  let h = '<div class="agenda">', any = false;
  const today = ymd(new Date());
  for (let i = 0; i < 30; i++) {
    const d = addDays(s, i), evs = eventsOnDay(d);
    if (!evs.length) continue;
    any = true;
    h += `<div class="aday ${ymd(d) === today ? 'today' : ''}"><div class="adate"><b>${d.getDate()}</b><span>${d.toLocaleDateString('es-ES', { weekday: 'short', month: 'short' })}</span></div><div class="aevs">`;
    h += evs.map(e => `<div class="aev" ${evAttr(e)}><span class="dot" style="--c:${color(e)}"></span><span class="t">${isAll(e) ? 'Todo el día' : fmtTime(evStart(e)) + ' – ' + fmtTime(evEnd(e))}</span><span>${esc(e.summary || '(sin título)')}${e.location ? ` <small class="hint">· ${esc(e.location)}</small>` : ''}</span></div>`).join('');
    h += '</div></div>';
  }
  return any ? h + '</div>' : '<div class="empty">No hay eventos en los próximos 30 días.</div>';
}

/* ---------- diálogo de evento ---------- */
function fillCalSelect(sel) {
  const w = state.cals.filter(c => ['owner', 'writer'].includes(c.accessRole));
  $('#fCal').innerHTML = w.map(c => `<option value="${esc(c.id)}">${esc(c.summaryOverride || c.summary)}</option>`).join('');
  if (sel) $('#fCal').value = sel;
  else { const p = w.find(c => c.primary) || w[0]; if (p) $('#fCal').value = p.id; }
}

function setAllDayInputs(all) {
  const s = $('#fStart'), e = $('#fEnd');
  const sv = s.value, ev = e.value;
  s.type = e.type = all ? 'date' : 'datetime-local';
  if (all) { s.value = sv.slice(0, 10); e.value = ev.slice(0, 10); }
  else {
    s.value = sv.length === 10 ? sv + 'T09:00' : sv;
    e.value = ev.length === 10 ? ev + 'T10:00' : ev;
  }
}

function openDialog(ev, defaults) {
  state.editing = ev || null;
  $('#dlgTitle').textContent = ev ? 'Editar evento' : 'Nuevo evento';
  $('#fDelete').hidden = !ev;
  fillCalSelect(ev?._cal.id);
  $('#fCal').disabled = !!ev;
  const all = ev ? isAll(ev) : false;
  $('#fAll').checked = all;
  $('#fStart').type = $('#fEnd').type = all ? 'date' : 'datetime-local';
  if (ev) {
    $('#fTitle').value = ev.summary || '';
    const s = evStart(ev); let e = evEnd(ev);
    if (all) e = addDays(e, -1);
    $('#fStart').value = all ? ymd(s) : toLocalInput(s);
    $('#fEnd').value = all ? ymd(e) : toLocalInput(e);
    $('#fLoc').value = ev.location || '';
    $('#fDesc').value = ev.description || '';
    const r = ev.reminders;
    $('#fRem').value = !r || r.useDefault ? 'default' : (r.overrides?.length ? String(r.overrides[0].minutes) : 'none');
    if (![...$('#fRem').options].some(o => o.value === $('#fRem').value)) $('#fRem').value = 'default';
  } else {
    $('#fTitle').value = ''; $('#fLoc').value = ''; $('#fDesc').value = ''; $('#fRem').value = 'default';
    const s = defaults?.start || new Date(Math.ceil(Date.now() / 3600000) * 3600000);
    $('#fStart').value = toLocalInput(s);
    $('#fEnd').value = toLocalInput(new Date(+s + 3600000));
  }
  $('#dlg').showModal();
  $('#fTitle').focus();
}

async function saveEvent(e) {
  e.preventDefault();
  const all = $('#fAll').checked;
  const body = { summary: $('#fTitle').value.trim(), location: $('#fLoc').value, description: $('#fDesc').value };
  if (all) {
    body.start = { date: $('#fStart').value };
    body.end = { date: ymd(addDays(new Date($('#fEnd').value + 'T00:00:00'), 1)) };
  } else {
    const s = new Date($('#fStart').value), en = new Date($('#fEnd').value);
    if (en <= s) { toast('El fin debe ser posterior al inicio'); return; }
    body.start = { dateTime: s.toISOString(), timeZone: TZ };
    body.end = { dateTime: en.toISOString(), timeZone: TZ };
  }
  const rem = $('#fRem').value;
  body.reminders = rem === 'default' ? { useDefault: true }
    : rem === 'none' ? { useDefault: false, overrides: [] }
      : { useDefault: false, overrides: [{ method: 'popup', minutes: +rem }] };
  try {
    if (state.editing) for (const k of ['start', 'end']) body[k] = all ? { dateTime: null, timeZone: null, ...body[k] } : { date: null, ...body[k] };
    if (state.editing) await api(`${calPath(state.editing._cal.id)}/${encodeURIComponent(state.editing.id)}`, { method: 'PATCH', body: JSON.stringify(body) });
    else await api(calPath($('#fCal').value), { method: 'POST', body: JSON.stringify(body) });
    $('#dlg').close(); toast('Guardado'); load();
  } catch (err) { toast('Error al guardar: ' + err.message); }
}

async function deleteEvent() {
  if (!state.editing || !confirm('¿Eliminar este evento?')) return;
  try {
    await api(`${calPath(state.editing._cal.id)}/${encodeURIComponent(state.editing.id)}`, { method: 'DELETE' });
    $('#dlg').close(); toast('Eliminado'); load();
  } catch (err) { toast('Error al eliminar: ' + err.message); }
}

async function quickAdd(e) {
  e.preventDefault();
  const text = $('#quick').value.trim();
  if (!text) return;
  const p = state.cals.find(c => c.primary) || state.cals[0];
  try {
    await api(`${calPath(p.id)}/quickAdd?text=${encodeURIComponent(text)}`, { method: 'POST' });
    $('#quick').value = ''; toast('Evento creado'); load();
  } catch (err) { toast('Error: ' + err.message); }
}

/* ---------- notificaciones (con la app abierta) ---------- */
let notifTimers = [];
function scheduleNotifs() {
  notifTimers.forEach(clearTimeout); notifTimers = [];
  if (localStorage.notif !== '1' || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = Date.now();
  for (const e of state.events) {
    if (isAll(e)) continue;
    const at = +evStart(e) - 10 * 60000;
    if (at > now && at - now < 6 * 3600000)
      notifTimers.push(setTimeout(() => new Notification(e.summary || 'Evento', { body: `A las ${fmtTime(evStart(e))}${e.location ? ' · ' + e.location : ''}`, icon: 'icon.svg' }), at - now));
  }
}

/* ---------- navegación y eventos de UI ---------- */
function shift(dir) {
  const d = new Date(state.date);
  if (state.view === 'month') d.setMonth(d.getMonth() + dir, 1);
  else if (state.view === 'week') d.setDate(d.getDate() + 7 * dir);
  else d.setDate(d.getDate() + 30 * dir);
  state.date = d; load();
}

function bind() {
  $('#prev').onclick = () => shift(-1);
  $('#next').onclick = () => shift(1);
  $('#today').onclick = () => { state.date = new Date(); load(); };
  $('#sync').onclick = () => { load(); toast('Sincronizando…'); };
  $('#view').onchange = e => { state.view = localStorage.view = e.target.value; load(); };
  $('#menu').onclick = () => $('#side').classList.toggle('open');
  $('#newEvent').onclick = () => { $('#side').classList.remove('open'); openDialog(); };
  $('#quickForm').onsubmit = quickAdd;
  $('#form').onsubmit = saveEvent;
  $('#fDelete').onclick = deleteEvent;
  $('#fCancel').onclick = () => $('#dlg').close();
  $('#fAll').onchange = e => setAllDayInputs(e.target.checked);
  $('#cals').onchange = e => {
    const id = e.target.dataset.id;
    e.target.checked ? state.hidden.delete(id) : state.hidden.add(id);
    localStorage.hiddenCals = JSON.stringify([...state.hidden]);
    load();
  };
  $('#notif').checked = localStorage.notif === '1';
  $('#notif').onchange = async e => {
    if (e.target.checked) {
      const p = 'Notification' in window ? await Notification.requestPermission() : 'denied';
      if (p !== 'granted') { e.target.checked = false; toast('Permiso de notificaciones denegado'); return; }
    }
    localStorage.notif = e.target.checked ? '1' : '0'; scheduleNotifs();
  };
  $('#main').onclick = e => {
    const ev = e.target.closest('[data-id]');
    if (ev) {
      const f = state.events.find(x => x.id === ev.dataset.id && x._cal.id === ev.dataset.cal);
      if (f) openDialog(f);
      return;
    }
    const day = e.target.closest('[data-day]');
    if (!day) return;
    let start = new Date(day.dataset.day + 'T09:00:00');
    if (day.classList.contains('col')) {
      const y = e.clientY - day.getBoundingClientRect().top;
      start = new Date(day.dataset.day + 'T00:00:00'); start.setMinutes(Math.floor(y / 48 * 2) * 30);
    }
    openDialog(null, { start });
  };
  $('#signOut').onclick = () => {
    if (state.token && window.google?.accounts) google.accounts.oauth2.revoke(state.token, () => { });
    localStorage.removeItem('signedIn'); localStorage.removeItem('tok');
    state.token = null; state.demo = false; showLogin();
  };
  $('#signIn').onclick = () => { initClient(); state.client?.requestAccessToken({ prompt: 'consent' }); };
  $('#saveClientId').onclick = () => {
    const v = $('#clientIdInput').value.trim();
    if (!/\.apps\.googleusercontent\.com$/.test(v)) { $('#loginErr').textContent = 'Eso no parece un Client ID válido.'; return; }
    localStorage.clientId = v; $('#loginErr').textContent = ''; initClient(); showLogin();
  };
  $('#demoBtn').onclick = () => { state.demo = true; start(); };
  document.addEventListener('keydown', e => {
    if (e.target.matches('input,textarea,select') || $('#dlg').open) return;
    if (e.key === 't') $('#today').click();
    if (e.key === 'ArrowLeft') shift(-1);
    if (e.key === 'ArrowRight') shift(1);
    if (e.key === 'm') { state.view = 'month'; load(); }
    if (e.key === 'w') { state.view = 'week'; load(); }
    if (e.key === 'a') { state.view = 'agenda'; load(); }
    if (e.key === 'n') { e.preventDefault(); openDialog(); }
  });
}

/* ---------- modo demo (datos locales) ---------- */
function demoApi(path, opt) {
  const D = state.demoData ||= (() => {
    const t = sod(new Date()), at = (n, h, m = 0) => { const d = addDays(t, n); d.setHours(h, m); return d.toISOString(); };
    const mk = (id, cal, summary, s, e, extra = {}) => ({ id, status: 'confirmed', summary, calId: cal, start: { dateTime: s }, end: { dateTime: e }, ...extra });
    return {
      cals: [
        { id: 'personal', summary: 'Personal', backgroundColor: '#1a73e8', accessRole: 'owner', primary: true },
        { id: 'work', summary: 'Trabajo', backgroundColor: '#e8710a', accessRole: 'owner' },
        { id: 'fest', summary: 'Festivos', backgroundColor: '#0b8043', accessRole: 'reader' },
      ],
      evs: [
        ...[...Array(121)].map((_, i) => mk('b' + i, 'personal', 'Bocata', at(i - 60, 7, 15), at(i - 60, 8, 15))),
        mk('x1', 'personal', 'Viaje', at(-20, 18), at(-19, 19)),
        { id: '9b', status: 'confirmed', summary: 'Navidad', calId: 'fest', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } },
        mk('1', 'personal', 'Gimnasio', at(0, 18), at(0, 19, 30)),
        mk('2', 'work', 'Reunión de equipo', at(0, 10), at(0, 11), { location: 'Sala 2' }),
        mk('3', 'work', 'Entrega informe', at(1, 12), at(1, 13)),
        mk('4', 'personal', 'Dentista', at(2, 17), at(2, 18), { location: 'Clínica Centro' }),
        mk('5', 'personal', 'Cena con amigos', at(3, 21), at(3, 23)),
        mk('6', 'work', 'Revisión de proyecto', at(3, 10), at(3, 12)),
        { id: '7', status: 'confirmed', summary: 'Vacaciones', calId: 'personal', start: { date: ymd(addDays(t, 6)) }, end: { date: ymd(addDays(t, 9)) } },
        { id: '8', status: 'confirmed', summary: 'Nochebuena', calId: 'fest', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } },
        { id: '9', status: 'confirmed', summary: 'Navidad', calId: 'fest', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } },
      ],
      n: 1000,
    };
  })();
  const u = new URL('http://x' + path), p = u.pathname, m = opt.method || 'GET';
  const body = opt.body ? JSON.parse(opt.body) : null;
  if (p === '/users/me/calendarList') return Promise.resolve({ items: D.cals });
  let mm;
  if ((mm = p.match(/^\/calendars\/([^/]+)\/events\/quickAdd$/))) {
    const s = new Date(Math.ceil(Date.now() / 3600000) * 3600000);
    D.evs.push({ id: String(++D.n), status: 'confirmed', summary: u.searchParams.get('text'), calId: decodeURIComponent(mm[1]), start: { dateTime: s.toISOString() }, end: { dateTime: new Date(+s + 3600000).toISOString() } });
    return Promise.resolve({});
  }
  if ((mm = p.match(/^\/calendars\/([^/]+)\/events$/))) {
    const cal = decodeURIComponent(mm[1]);
    if (m === 'POST') { const e = { id: String(++D.n), status: 'confirmed', calId: cal, ...body }; D.evs.push(e); return Promise.resolve(e); }
    const from = new Date(u.searchParams.get('timeMin')), to = new Date(u.searchParams.get('timeMax'));
    return Promise.resolve({ items: D.evs.filter(e => e.calId === cal && evStart(e) < to && evEnd(e) > from && (!u.searchParams.get('q') || e.summary.toLowerCase().includes(u.searchParams.get('q').toLowerCase()))) });
  }
  if ((mm = p.match(/^\/calendars\/([^/]+)\/events\/([^/]+)$/))) {
    const i = D.evs.findIndex(e => e.id === decodeURIComponent(mm[2]));
    if (m === 'DELETE') D.evs.splice(i, 1);
    else if (m === 'PATCH') Object.assign(D.evs[i], body);
    return Promise.resolve(D.evs[i] || null);
  }
  return Promise.reject(new Error('Ruta demo no soportada'));
}

/* ---------- actualización automática ----------
   Compara los archivos en uso (guardados por sw.js al cargar) con los publicados y recarga si cambian. */
const APP_FILES = ['index.html', 'style.css', 'mobile.css', 'mobile.js', 'app.js', 'config.js'];
const tag = r => (r?.headers.get('etag') || '').replace(/^W\//, '');
async function checkUpdate(manual) {
  if (NATIVE || !('caches' in window) || checkUpdate.busy) return false;
  checkUpdate.busy = true;
  try {
    const news = (await Promise.all(APP_FILES.map(async f => {
      const [live, used] = await Promise.all([fetch(f, { method: 'HEAD', cache: 'no-store' }), caches.match(f)]);
      return live.ok && !!tag(live) && !!used && tag(live) !== tag(used);
    }))).some(Boolean);
    if (!news) return false;
    if (!manual) {
      if (M.busy || $('#dlg').open) return true; // no interrumpe si estás escribiendo; lo reintenta luego
      if (Date.now() - (+sessionStorage.updated || 0) < 60000) return true; // evita recargar en bucle
    }
    sessionStorage.updated = Date.now();
    location.reload();
    return true;
  } finally { checkUpdate.busy = false; }
}
const autoUpdate = () => { if (!document.hidden) checkUpdate().catch(() => { }); };
document.addEventListener('visibilitychange', autoUpdate);
setTimeout(autoUpdate, 4000);
setInterval(autoUpdate, 120000);

/* ---------- arranque ---------- */
bind();
if (!NATIVE && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
if (new URLSearchParams(location.search).has('demo')) { state.demo = true; start(); }
else if (NATIVE) { start(); if (new URLSearchParams(location.search).has('nuevo')) M.nuevo(); }
else if (isMobile() && localStorage.signedIn === '1') { restoreToken(); start(); initClient(); }
else { showLogin(); if (window.google?.accounts) window.gsiReady(); }
