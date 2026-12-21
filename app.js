'use strict';
/* Base común: sesión de Google, acceso a la API, modo demo y actualización. La interfaz está en mobile.js (M). */
const API = 'https://www.googleapis.com/calendar/v3';
const SCOPE = 'https://www.googleapis.com/auth/calendar';
const $ = s => document.querySelector(s);
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const state = {
  cals: [],
  hidden: new Set(JSON.parse(localStorage.hiddenCals || '[]')),
  token: null, tokenExp: 0, client: null, demo: false,
};
const NATIVE = !!window.Native; // dentro de la app de Android

/* ---------- utilidades de fecha ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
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
window.gsiReady = initClient;

// Renueva el permiso de Google (una hora). Tiene que llamarse dentro de un clic.
function refreshToken() {
  return new Promise((res, rej) => {
    initClient();
    if (!state.client) return rej(new Error('Google aún no ha cargado'));
    state.authErr = e => rej(new Error(e.type || 'ventana cerrada'));
    state.client.callback = r => {
      if (r.error) return rej(new Error(r.error));
      setToken(r); res();
    };
    state.client.requestAccessToken({ prompt: '', login_hint: localStorage.hint || undefined });
  });
}

function showLogin() {
  $('#login').hidden = false;
  const hasId = !!getClientId();
  $('#setup').hidden = hasId; $('#signIn').hidden = !hasId;
}

function restoreToken() {
  try {
    const s = JSON.parse(localStorage.tok || 'null');
    if (s && s.e > Date.now()) { state.token = s.t; state.tokenExp = s.e; }
  } catch { /* ignorar */ }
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
  if (Date.now() > state.tokenExp) throw expired(); // la interfaz pide reconectar con un clic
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

function start() {
  $('#login').hidden = true;
  M.start();
}

function bindLogin() {
  $('#signIn').onclick = () => { initClient(); state.client?.requestAccessToken({ prompt: 'consent' }); };
  $('#saveClientId').onclick = () => {
    const v = $('#clientIdInput').value.trim();
    if (!/\.apps\.googleusercontent\.com$/.test(v)) { $('#loginErr').textContent = 'Eso no parece un Client ID válido.'; return; }
    localStorage.clientId = v; $('#loginErr').textContent = ''; initClient(); showLogin();
  };
  $('#demoBtn').onclick = () => { state.demo = true; start(); };
}

/* ---------- modo demo (datos locales) ---------- */
function demoApi(path, opt) {
  const D = state.demoData ||= (() => {
    const t = sod(new Date()), at = (n, h, m = 0) => { const d = addDays(t, n); d.setHours(h, m); return d.toISOString(); };
    const mk = (id, cal, summary, s, e, extra = {}) => ({ id, status: 'confirmed', summary, calId: cal, start: { dateTime: s }, end: { dateTime: e }, ...extra });
    return {
      cals: [
        { id: 'personal', summary: 'Personal', backgroundColor: '#1a73e8', accessRole: 'owner', primary: true, defaultReminders: [{ method: 'popup', minutes: 10 }] },
        { id: 'work', summary: 'Trabajo', backgroundColor: '#e8710a', accessRole: 'owner' },
        { id: 'fest', summary: 'Festivos', backgroundColor: '#0b8043', accessRole: 'reader' },
      ],
      evs: [
        ...[...Array(121)].map((_, i) => mk('b' + i, 'personal', 'Bocata', at(i - 60, 7, 15), at(i - 60, 8, 15))),
        mk('x1', 'personal', 'Viaje', at(-20, 18), at(-19, 19)),
        mk('1', 'personal', 'Gimnasio', at(0, 18), at(0, 19, 30)),
        mk('2', 'work', 'Reunión de equipo', at(0, 10), at(0, 11), { location: 'Sala 2' }),
        mk('3', 'work', 'Entrega informe', at(1, 12), at(1, 13)),
        mk('4', 'personal', 'Dentista', at(2, 17), at(2, 18), { location: 'Clínica Centro' }),
        mk('5', 'personal', 'Cena con amigos', at(3, 21), at(3, 23)),
        mk('6', 'work', 'Revisión de proyecto', at(3, 10), at(3, 12)),
        mk('6b', 'work', 'Llamada', at(3, 13), at(3, 13, 30)),
        mk('6c', 'personal', 'Clase de inglés', at(3, 17), at(3, 18)),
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
   Compara los archivos en uso (guardados por sw.js al cargar) con los publicados y recarga si cambian.
   Solo mira al volver a la ventana y cada 30 min, para gastar poca batería. */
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
      if (M.busy) return true; // no interrumpe si estás escribiendo; lo reintenta luego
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
setInterval(autoUpdate, 30 * 60000);

/* ---------- arranque: si ya entraste, se ve al instante con lo guardado ---------- */
bindLogin();
if (!NATIVE && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
if (new URLSearchParams(location.search).has('demo')) { state.demo = true; start(); }
else if (NATIVE) { start(); if (new URLSearchParams(location.search).has('nuevo')) M.nuevo(); }
else if (localStorage.signedIn === '1') { restoreToken(); start(); }
else { showLogin(); if (window.google?.accounts) initClient(); }
