'use strict';
/* Interfaz: mes + eventos del día. En el móvil se recoge deslizando; en el ordenador (pantalla ancha)
   el día va en un panel a la derecha y los calendarios a la izquierda. Usa state, api() y utilidades de app.js. */
const M = (() => {
  const GAP = 3, LANES = 5, PGAP = 6;
  const m = { on: false, p: 0, view: null, sel: null, evs: new Map(), idx: new Map(), from: null, to: null, last: 0, fin: null, H: 50, rows: 5, pc: false, lanes: LANES };
  const mqPC = matchMedia('(min-width:900px) and (hover:hover)');
  const q = s => document.querySelector('#m ' + s);

  /* ---------- colores: la API devuelve la paleta antigua; estos son los tonos actuales ---------- */
  const MODERN = { '#ac725e': '#795548', '#d06b64': '#e67c73', '#f83a22': '#d50000', '#fa573c': '#f4511e', '#ff7537': '#ef6c00', '#ffad46': '#f09300', '#42d692': '#009688', '#16a765': '#0b8043', '#7bd148': '#7cb342', '#b3dc6c': '#c0ca33', '#fbe983': '#e4c441', '#fad165': '#f6bf26', '#92e1c0': '#33b679', '#9fe1e7': '#039be5', '#9fc6e7': '#4285f4', '#4986e7': '#3f51b5', '#9a9cff': '#7986cb', '#b99aff': '#b39ddb', '#c2c2c2': '#616161', '#cabdbf': '#a79b8e', '#cca6ac': '#ad1457', '#f691b2': '#d81b60', '#cd74e6': '#8e24aa', '#a47ae2': '#9e69af' };
  const EVC = { 7: '#039be5', 9: '#3f51b5', 1: '#7986cb', 3: '#8e24aa', 4: '#e67c73', 11: '#d50000', 6: '#f4511e', 5: '#f6bf26', 2: '#33b679', 10: '#0b8043', 8: '#616161' };
  const calOf = id => state.cals.find(c => c.id === id);
  const calColor = c => { const b = (c?.backgroundColor || '#039be5').toLowerCase(); return MODERN[b] || b; };
  const evColor = e => EVC[e.colorId] || calColor(calOf(e.cal));
  const canWrite = c => ['owner', 'writer'].includes(c?.accessRole);

  /* ---------- textos ---------- */
  const mon = d => d.toLocaleDateString('es-ES', { month: 'long' });
  const monS = d => d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  const wd = d => ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'][d.getDay()];
  const h12 = d => `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`;
  const h12s = d => `${h12(d)} ${d.getHours() < 12 ? 'a. m.' : 'p. m.'}`;
  const first = d => new Date(d.getFullYear(), d.getMonth(), 1);
  const addM = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  const ttl = e => e.summary || '(Sin título)';

  const svg = (p, w = 24) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    menu: svg('<path d="M3 5h18M3 12h18M3 19h18"/>'),
    search: svg('<circle cx="10.5" cy="10.5" r="7.5"/><path d="M16 16l5.5 5.5"/>'),
    plus: svg('<path d="M12 3v18M3 12h18"/>'),
    ok: svg('<path d="M4 12.5l5.5 5.5L20 6.5"/>'),
    back: svg('<path d="M15 4l-8 8 8 8"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5h4"/>', 19),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    chev: svg('<path d="M6 9l6 6 6-6"/>', 17),
    cal: svg('<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 9.500h17M8 2.500V6M16 2.500V6"/>', 19),
    bell: svg('<path d="M6 16.500V11a6 6 0 1112 0v5.500l1.500 1.500h-15zM10 21h4"/>', 19),
    rep: svg('<path d="M4 11V9a3 3 0 013-3h12M16 3l3 3-3 3M20 13v2a3 3 0 01-3 3H5M8 21l-3-3 3-3"/>', 19),
    del: svg('<path d="M4 6.500h16M9 6V3.500h6V6M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6"/>', 19),
    prev: svg('<path d="M15 5l-7 7 7 7"/>', 20),
    next: svg('<path d="M9 5l7 7-7 7"/>', 20),
    sync: svg('<path d="M20 11a8 8 0 00-14.500-4.500L4 8M4 4v4h4M4 13a8 8 0 0014.500 4.500L20 16M20 20v-4h-4"/>', 18),
    keys: svg('<rect x="2.500" y="6" width="19" height="12" rx="3"/><path d="M6.500 10h1M10.500 10h1M14.500 10h1M8 14h8"/>', 18),
    out: svg('<path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4M10 16l-4-4 4-4M6 12h10"/>', 18),
    upd: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 18),
    test: svg('<path d="M6 16.500V11a6 6 0 1112 0v5.500l1.500 1.500h-15zM10 21h4M19 3l2 2M5 3L3 5"/>', 18),
  };
  const calGlyph = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M3 0h1.500v1.500h5V0H11v1.500h.5A2 2 0 0113.500 3.500V4H.5v-.5a2 2 0 012-2H3zM.5 5.300h13V12a2 2 0 01-2 2h-9a2 2 0 01-2-2z"/><path stroke="#04180e" stroke-width="1.200" d="M3.500 8h7M3.500 10.700h4"/></svg>';

  /* ---------- estructura ---------- */
  function build() {
    const el = document.querySelector('#m');
    el.innerHTML = `
    <aside class="side"></aside>
    <header class="mh"><button id="mMenu" aria-label="Menú">${I.menu}</button><h1></h1>
      <button id="mPrev" class="pco" aria-label="Mes anterior" title="Mes anterior (Re Pág)">${I.prev}</button>
      <button id="mNext" class="pco" aria-label="Mes siguiente" title="Mes siguiente (Av Pág)">${I.next}</button>
      <button id="mSearch" aria-label="Buscar" title="Buscar (Ctrl+K)">${I.search}</button>
      <button id="mToday" aria-label="Ir a hoy" title="Hoy (T)"><span></span></button></header>
    <div class="mdow">${['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map(x => `<div>${x}</div>`).join('')}</div>
    <div class="stage"><div class="pager"><div class="page"></div><div class="page"></div><div class="page"></div></div>
      <section class="day"><div class="din"><div class="dh"></div><div class="list"></div></div></section></div>
    <button class="auth" hidden>Toca para volver a conectar con Google</button>
    <form class="pill" autocomplete="off"><input id="mQuick" enterkeyhint="done" aria-label="Añadir evento rápido"><button aria-label="Añadir">${I.plus}</button></form>
    <div id="mDrawer" class="ov drawer" hidden><div class="scrim"></div><nav></nav></div>
    <div id="mFind" class="ov full" hidden><div class="fh"><button type="button" aria-label="Volver">${I.back}</button><input type="search" placeholder="Buscar eventos" enterkeyhint="search"></div><div class="fr"></div></div>
    <div id="mForm" class="ov full" hidden></div>
    <div id="mRem" class="ov ask" hidden><div class="scrim"></div><div class="box rbox">
      <div class="rh"><button type="button" data-undo aria-label="Cancelar cambios">${I.x}</button><b>Recordatorio personalizado</b><button type="button" class="tick" data-done aria-label="Listo">${I.ok}</button></div>
      <div class="wheels"><div class="wheel" data-w="n" aria-label="Cantidad"></div><div class="wheel" data-w="u" aria-label="Unidad"></div></div>
      <button type="button" class="add"></button><div class="added"></div></div></div>
    <div id="mAsk" class="ov ask" hidden><div class="scrim"></div><div class="box"></div></div>
    <div id="mAlert" role="alertdialog" aria-modal="true" aria-labelledby="mAlertT" hidden><div class="a-in">
      <div class="chip"><span class="logo">${I.cal}</span><span data-a="cuando2"></span></div>
      <h2 id="mAlertT"></h2><p data-a="cuando"></p><p data-a="falta"></p><p class="otros" data-a="otros"></p>
      <button type="button" class="dis" data-a="dis">Descartar</button></div>
      <div class="snz"><button type="button" data-a="menos" aria-label="Posponer menos">−</button><button type="button" class="go" data-a="snz"></button><button type="button" data-a="mas" aria-label="Posponer más">+</button></div></div>`;
    bindUI();
  }

  /* ---------- datos ---------- */
  const slim = (e, cal) => ({ id: e.id, cal, summary: e.summary, start: e.start, end: e.end, colorId: e.colorId, location: e.location, description: e.description, recurringEventId: e.recurringEventId, reminders: e.reminders, hangoutLink: e.hangoutLink });
  const key = e => e.cal + '|' + e.id;

  function reindex() {
    const groups = new Map();
    for (const e of m.evs.values()) {
      if (state.hidden.has(e.cal) || !calOf(e.cal)) continue;
      const k = [ttl(e), e.start.date || +new Date(e.start.dateTime), e.end.date || +new Date(e.end.dateTime)].join('|');
      const g = groups.get(k);
      if (g) { g.n++; if (canWrite(calOf(e.cal)) && !canWrite(calOf(g.e.cal))) g.e = e; } else groups.set(k, { e, n: 1 });
    }
    m.idx = new Map();
    for (const g of groups.values()) {
      g.all = isAll(g.e); g.s = evStart(g.e); g.f = evEnd(g.e);
      const end = Math.max(+g.f, +g.s + 1);
      g.days = 0;
      for (let d = sod(g.s); +d < end && g.days < 400; d = addDays(d, 1)) {
        const k = ymd(d); g.days++;
        if (!m.idx.has(k)) m.idx.set(k, []);
        m.idx.get(k).push(g);
      }
    }
    for (const l of m.idx.values()) l.sort(cmp);
  }
  const cmp = (a, b) => (b.days > 1) - (a.days > 1) || b.all - a.all || a.s - b.s || ttl(a.e).localeCompare(ttl(b.e));

  function saveCache() {
    try { localStorage.mcache = JSON.stringify({ from: +m.from, to: +m.to, evs: [...m.evs.values()] }); } catch { localStorage.removeItem('mcache'); }
  }
  function readCache() {
    try {
      const c = JSON.parse(localStorage.mcache || 'null');
      state.cals = JSON.parse(localStorage.calcache || '[]');
      if (c) { m.evs = new Map(c.evs.map(e => [key(e), e])); m.from = new Date(c.from); m.to = new Date(c.to); }
    } catch { /* caché dañada: se vuelve a descargar */ }
  }

  async function fetchCal(c, from, to, extra = '', cap = 2500) {
    const out = []; let page = '';
    do {
      const r = await api(`${calPath(c.id)}?singleEvents=true&orderBy=startTime&maxResults=${cap}&timeMin=${encodeURIComponent(from.toISOString())}&timeMax=${encodeURIComponent(to.toISOString())}${extra}${page}`);
      out.push(...(r.items || []));
      page = r.nextPageToken && cap === 2500 ? '&pageToken=' + encodeURIComponent(r.nextPageToken) : '';
    } while (page);
    return out.filter(e => e.status !== 'cancelled' && e.start).map(e => slim(e, c.id));
  }

  let seq = 0;
  async function sync(force) {
    const a = addM(m.view, -2), b = addM(m.view, 3);
    if (!force && m.last && m.from <= a && m.to >= b) return;
    const id = ++seq, from = addM(m.view, -3), to = addM(m.view, 4);
    try {
      if (force || !m.last) {
        const r = await api('/users/me/calendarList');
        state.cals = r.items.filter(c => !c.deleted);
        if (!state.demo) {
          localStorage.calcache = JSON.stringify(state.cals);
          const pr = state.cals.find(c => c.primary); if (pr) localStorage.hint = pr.id;
        }
        renderSide();
      }
      const got = (await Promise.all(state.cals.map(c => fetchCal(c, from, to)))).flat();
      if (id !== seq) return;
      const joins = m.from && from <= m.to && to >= m.from;
      if (!joins) m.evs.clear();
      for (const [k, e] of m.evs) if (evStart(e) < to && evEnd(e) > from) m.evs.delete(k);
      for (const e of got) m.evs.set(key(e), e);
      m.from = joins ? new Date(Math.min(m.from, from)) : from;
      m.to = joins ? new Date(Math.max(m.to, to)) : to;
      m.last = Date.now();
      q('.auth').hidden = true;
      if (!state.demo) saveCache();
      refresh();
      return true;
    } catch (e) {
      if (id !== seq) return;
      if (e.auth) q('.auth').hidden = false;
      else toast(NATIVE || navigator.onLine ? 'No se pudo sincronizar: ' + e.message : 'Sin conexión: ves los últimos datos guardados');
    }
  }
  // Redibuja sin cortar un gesto o una animación en marcha
  function refresh() {
    reindex(); avPlan();
    if (m.fin || g.mode) { m.dirty = true; return; }
    m.dirty = false; draw();
  }
  // Se llama dentro de un toque del usuario: así Google puede renovar el permiso
  async function ensureAuth() {
    if (state.demo || NATIVE || Date.now() < state.tokenExp) return;
    await refreshToken();
    q('.auth').hidden = true;
  }

  /* ---------- mes ---------- */
  const lead = v => (v.getDay() + 6) % 7;
  const rowsOf = v => Math.ceil((lead(v) + new Date(v.getFullYear(), v.getMonth() + 1, 0).getDate()) / 7);
  const rowOf = (v, d) => Math.floor((lead(v) + Math.round((sod(d) - v) / 864e5)) / 7);

  function gridHTML(v) {
    const s = addDays(v, -lead(v)), rows = rowsOf(v), today = ymd(new Date()), sel = ymd(m.sel);
    let h = '<div class="grid">';
    for (let r = 0; r < rows; r++) {
      const days = [...Array(7)].map((_, i) => addDays(s, r * 7 + i));
      const lists = days.map(d => m.idx.get(ymd(d)) || []);
      const span = new Map();
      lists.forEach((l, i) => l.forEach(x => { const o = span.get(x); if (o) o[1] = i; else span.set(x, [i, i]); }));
      const used = days.map(() => []), join = [], top = [], hid = days.map(() => 0);
      let bars = '';
      for (const [x, [a, b]] of [...span].sort((p, n) => cmp(p[0], n[0]))) {
        let l = 0;
        while (l < m.lanes && used.slice(a, b + 1).some(u => u[l])) l++;
        if (l >= m.lanes) { for (let i = a; i <= b; i++) hid[i]++; continue; }
        const c = evColor(x.e), tm = !x.all && x.days === 1; // con hora y de un solo día: punto + hora en el ordenador
        for (let i = a; i <= b; i++) { used[i][l] = 1; if (l === 0) { top[i] = c; if (i < b) join[i] = 1; } }
        const dim = days[a].getMonth() !== v.getMonth() && days[b].getMonth() !== v.getMonth();
        bars += `<i class="${dim ? 'o' : ''}${tm ? ' tm' : ''}" style="--c:${c};--a:${a};--n:${b - a + 1};--l:${l}"><span>${tm ? `<small>${h12(x.s)}</small> ` : ''}${esc(ttl(x.e))}</span></i>`;
      }
      h += '<div class="row">' + days.map((d, i) => {
        const k = ymd(d);
        return `<div class="c${d.getMonth() !== v.getMonth() ? ' o' : ''}${k === today ? ' t' : ''}${k === sel ? ' s' : ''}${join[i] ? ' jr' : ''}${join[i - 1] ? ' jl' : ''}" data-d="${k}"${top[i] ? ` style="--c:${top[i]}"` : ''}><b>${d.getDate()}</b>${hid[i] ? `<s>+${hid[i]}</s>` : ''}</div>`;
      }).join('') + bars + '</div>';
    }
    return h + '</div>';
  }

  // Páginas laterales: mes anterior/siguiente, o semana anterior/siguiente si está recogido
  function sideView(dir) {
    if (m.p === 1) { const d = addDays(m.sel, 7 * dir); return [first(d), rowOf(first(d), d)]; }
    return [addM(m.view, dir), 0];
  }
  function drawSides() {
    const pg = document.querySelectorAll('#m .page');
    [[0, -1], [2, 1]].forEach(([i, dir]) => {
      const [v, r] = sideView(dir);
      pg[i].innerHTML = gridHTML(v);
      pg[i].firstChild.style.transform = m.p === 1 ? `translate3d(0,${-r * m.H}px,0)` : '';
    });
  }
  function draw() {
    m.rows = rowsOf(m.view);
    if (m.pc) sizePC();
    const y = m.view.getFullYear();
    q('h1').textContent = mon(m.view) + (y === new Date().getFullYear() && !m.pc ? '' : ' ' + y);
    q('#mToday span').textContent = new Date().getDate();
    document.querySelectorAll('#m .page')[1].innerHTML = gridHTML(m.view);
    drawSides(); drawDay(); setP(m.p);
  }
  function drawDay() {
    const d = m.sel, l = m.idx.get(ymd(d)) || [];
    q('.dh').innerHTML = m.pc ? `<b>${d.getDate()}</b><span><strong>${d.toLocaleDateString('es-ES', { weekday: 'long' })}</strong>${mon(d)} ${d.getFullYear()}</span>`
      : `<b>${d.getDate()}</b><span>${wd(d)}</span>`;
    if (m.pc && m.shown !== ymd(d)) { const el = q('.din'); el.classList.remove('fade'); el.offsetWidth; el.classList.add('fade'); }
    m.shown = ymd(d);
    const inDay = x => x.all || (x.days > 2 && ymd(x.s) !== ymd(d) && ymd(x.f) !== ymd(d));
    const cards = l.filter(inDay), timed = l.filter(x => !inDay(x)).sort((a, b) => a.s - b.s);
    const badge = x => x.n > 1 ? `<em>${x.n}</em>` : '';
    const at = x => x.days > 1 ? `${x.s.getDate()} ${monS(x.s)} ${h12s(x.s)} - ${x.f.getDate()} ${monS(x.f)} ${h12s(x.f)}` : `${h12s(x.s)} - ${h12s(x.f)}`;
    const attrs = x => `data-k="${esc(key(x.e))}" style="--c:${evColor(x.e)}"`;
    const main = state.cals.find(c => c.primary), off = main && state.hidden.has(main.id);
    q('.list').innerHTML = (off ? '<button class="off" data-show>Tu calendario está oculto<b>Mostrar</b></button>' : '') + (
      cards.map(x => `<button class="card" ${attrs(x)}><span class="gl">${calGlyph}</span><span class="tx"><strong>${esc(ttl(x.e))}</strong><small>Todo el día</small></span>${badge(x)}</button>`).join('') +
      timed.map(x => `<button class="ev" ${attrs(x)}><time>${ymd(x.s) === ymd(d) ? h12(x.s) : '…'}</time><u></u><span class="tx"><strong>${esc(ttl(x.e))}</strong><small>${at(x)}${x.e.location ? ' · ' + esc(x.e.location) : ''}</small></span>${badge(x)}</button>`).join('') ||
      (off ? '' : '<p class="none">No hay eventos</p>'));
    q('.list').scrollTop = 0;
    q('#mQuick').placeholder = `Añadir el ${d.getDate()} ${monS(d)}`;
    q('.pill').style.setProperty('--c', l[0] ? evColor(l[0].e) : '#039be5');
  }

  // p = 0 mes completo, p = 1 recogido en la semana elegida. Solo usa transform.
  function setP(p, anim) {
    if (m.pc) { m.p = 0; q('.list').classList.add('sc'); return; } // en el ordenador el día está siempre al lado
    m.p = p;
    const st = q('.stage'), grid = document.querySelectorAll('#m .page')[1].firstChild;
    st.classList.toggle('an', !!anim);
    grid.style.transform = `translate3d(0,${-rowOf(m.view, m.sel) * m.H * p}px,0)`;
    q('.day').style.transform = `translate3d(0,${m.H * (m.rows - (m.rows - 1) * p)}px,0)`;
    q('.list').classList.toggle('sc', p === 1);
    if (p === 0) q('.list').scrollTop = 0;
  }
  function select(d) {
    if (m.p === 0 && first(d) - m.view) { slide(d < m.view ? -1 : 1, d); return; }
    m.sel = d;
    if (first(d) - m.view) { m.view = first(d); draw(); sync(); return; }
    const pg = document.querySelectorAll('#m .page')[1];
    pg.querySelector('.s')?.classList.remove('s');
    pg.querySelector(`[data-d="${ymd(d)}"]`)?.classList.add('s');
    drawDay(); setP(m.p);
    if (m.p === 1) drawSides();
  }
  function go(d) { m.fin?.(); m.sel = sod(d); m.view = first(d); draw(); sync(); }

  function after(ms, fn) {
    const t = setTimeout(() => m.fin?.(), ms);
    m.fin = () => { clearTimeout(t); m.fin = null; fn(); if (m.dirty) { m.dirty = false; draw(); } };
  }
  function slide(dir, target) {
    const pager = q('.pager');
    let sel;
    if (m.p === 1) sel = addDays(m.sel, 7 * dir);
    else {
      const v = addM(m.view, dir), now = new Date();
      sel = target || (+first(now) === +v ? sod(now) : v);
      if (!m.pc) {
        q('.stage').classList.add('an');
        q('.day').style.transform = `translate3d(0,${m.H * rowsOf(v)}px,0)`;
      }
    }
    pager.classList.add('an');
    pager.style.transform = `translate3d(${-100 * dir}%,0,0)`;
    after(300, () => {
      pager.classList.remove('an'); pager.style.transform = '';
      m.sel = sel; m.view = first(sel); draw(); sync();
    });
  }
  function slideDay(dir) {
    const el = q('.din');
    el.classList.add('an'); el.style.transform = `translate3d(${-100 * dir}%,0,0)`;
    after(170, () => {
      el.classList.remove('an'); el.style.transform = `translate3d(${60 * dir}%,0,0)`; el.style.opacity = 0;
      select(addDays(m.sel, dir));
      el.offsetWidth;
      el.classList.add('an'); el.style.transform = ''; el.style.opacity = '';
    });
  }

  /* ---------- gestos ---------- */
  const g = { mode: null };
  function bindTouch() {
    const st = q('.stage');
    st.addEventListener('touchstart', e => {
      if (e.touches.length > 1) return;
      m.fin?.();
      const t = e.touches[0];
      Object.assign(g, { mode: null, off: false, x: t.clientX, y: t.clientY, p0: m.p, day: !!e.target.closest('.day'), tr: [[e.timeStamp, t.clientX, t.clientY]] });
    }, { passive: true });
    st.addEventListener('touchmove', e => {
      if (g.off || e.touches.length > 1) return;
      const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.mode) {
        if (Math.hypot(dx, dy) < 6) return;
        if (Math.abs(dx) > Math.abs(dy)) { g.mode = g.day ? 'd' : 'x'; q('.pager').classList.remove('an'); q('.din').classList.remove('an'); }
        else if (g.day && m.p === 1 && !(q('.list').scrollTop <= 0 && dy > 0)) { g.off = true; return; }
        else { g.mode = 'y'; g.y = t.clientY; return e.cancelable && e.preventDefault(); }
      }
      if (e.cancelable) e.preventDefault();
      g.tr.push([e.timeStamp, t.clientX, t.clientY]); if (g.tr.length > 6) g.tr.shift();
      if (g.mode === 'x') q('.pager').style.transform = `translate3d(${dx}px,0,0)`;
      else if (g.mode === 'd') q('.din').style.transform = `translate3d(${dx}px,0,0)`;
      else setP(Math.min(1, Math.max(0, g.p0 - (t.clientY - g.y) / (m.H * (m.rows - 1)))));
    }, { passive: false });
    const end = () => {
      const mode = g.mode; g.mode = null;
      if (!mode) return;
      const a = g.tr[0], b = g.tr[g.tr.length - 1], dt = Math.max(1, b[0] - a[0]);
      const vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt, dx = b[1] - g.x;
      if (mode === 'y') {
        const to = Math.abs(vy) > .25 ? (vy < 0 ? 1 : 0) : (m.p > .5 ? 1 : 0);
        setP(to, true); drawSides();
      } else {
        const go = (Math.abs(vx) > .3 && vx * dx > 0) || Math.abs(dx) > innerWidth * .35;
        if (go) (mode === 'x' ? slide : slideDay)(dx < 0 ? 1 : -1);
        else { const el = q(mode === 'x' ? '.pager' : '.din'); el.classList.add('an'); el.style.transform = ''; }
      }
      if (m.dirty) after(330, () => { m.dirty = false; draw(); });
    };
    st.addEventListener('touchend', end); st.addEventListener('touchcancel', end);
  }

  /* ---------- pantallas superpuestas (el botón Atrás del móvil las cierra) ---------- */
  const stack = [];
  function openOv(el, onClose) {
    stack.push({ el, onClose }); history.pushState({ ov: stack.length }, '');
    clearTimeout(el._t); el.hidden = false; el.offsetWidth; el.classList.add('in');
  }
  function closeOv() {
    if (!stack.length) return Promise.resolve();
    return new Promise(r => { stack[stack.length - 1].done = r; history.back(); });
  }
  function onPop() {
    const o = stack.pop(); if (!o) return;
    document.activeElement?.blur();
    o.el.classList.remove('in'); o.el._t = setTimeout(() => { o.el.hidden = true; }, 260);
    o.onClose?.(); o.done?.();
  }
  function ask(title, opts) {
    return new Promise(res => {
      let v = null;
      q('#mAsk .box').innerHTML = `<p>${esc(title)}</p>` + opts.map(([k, t, red]) => `<button type="button" data-v="${k}" class="${red ? 'red' : ''}">${esc(t)}</button>`).join('') + '<button type="button">Cancelar</button>';
      q('#mAsk').onclick = async e => {
        if (!e.target.closest('button,.scrim')) return;
        v = e.target.dataset.v || null; await closeOv(); res(v);
      };
      openOv(q('#mAsk'), () => setTimeout(() => res(v)));
    });
  }

  /* ---------- menú lateral ---------- */
  const calsHTML = () => `<h2>Calendarios</h2>` + state.cals.map(c => `<label style="--c:${calColor(c)}"><input type="checkbox" data-id="${esc(c.id)}" ${state.hidden.has(c.id) ? '' : 'checked'}><span>${esc(c.summaryOverride || c.summary)}</span></label>`).join('');
  function openDrawer() {
    q('#mDrawer nav').innerHTML = calsHTML() +
      '<hr><button data-a="sync">Sincronizar ahora</button>' + (NATIVE ? '<button data-a="widget">Añadir widget a la pantalla de inicio</button><button data-a="aviso">Probar un aviso</button>' : '<button data-a="aviso">Probar un aviso</button><button data-a="upd">Buscar actualización</button><button data-a="out">Cerrar sesión</button>');
    openOv(q('#mDrawer'));
  }
  // Barra lateral del ordenador
  function renderSide() {
    if (!m.pc) return;
    const sw = (k, t, on, sub) => `<label class="sw2"><span>${t}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" role="switch" data-set="${k}" ${on ? 'checked' : ''}></label>`;
    q('.side').innerHTML = `<div class="brand"><span class="logo">${I.cal}</span><b>Mi Calendario</b></div>
      <button class="new" data-a="new">${I.plus}<span>Nuevo evento</span><kbd>N</kbd></button>
      <div class="cals">${calsHTML()}</div><hr><h2>Avisos</h2>
      ${sw('av', 'Avisos a pantalla completa', avOn(), 'Con esta web abierta')}
      ${sw('sys', 'Notificación de Windows', sysOn(), 'Si estás en otra ventana')}
      <button data-a="aviso">${I.test}<span>Probar un aviso</span></button><hr>
      <button data-a="sync">${I.sync}<span>Sincronizar ahora</span><kbd>S</kbd></button>
      <button data-a="keys">${I.keys}<span>Atajos de teclado</span><kbd>?</kbd></button>
      <button data-a="upd">${I.upd}<span>Buscar actualización</span></button>
      <button data-a="out">${I.out}<span>Cerrar sesión</span></button>
      <p class="next"></p>`;
    avNext();
  }
  function showKeys() {
    const k = [['← →', 'Día anterior / siguiente'], ['↑ ↓', 'Semana anterior / siguiente'], ['Re Pág  Av Pág', 'Mes anterior / siguiente'], ['Rueda', 'Cambiar de mes'],
      ['T', 'Ir a hoy'], ['N', 'Nuevo evento'], ['Doble clic', 'Nuevo evento ese día'], ['Ctrl K  /', 'Buscar'], ['S', 'Sincronizar'], ['Esc', 'Cerrar']];
    q('#mAsk .box').innerHTML = `<p>Atajos de teclado</p><dl class="keys">${k.map(([a, b]) => `<dt>${a.split('  ').map(x => `<kbd>${x}</kbd>`).join(' ')}</dt><dd>${b}</dd>`).join('')}</dl><button type="button">Cerrar</button>`;
    q('#mAsk').onclick = e => { if (e.target.closest('button,.scrim')) closeOv(); };
    openOv(q('#mAsk'));
  }

  /* ---------- búsqueda ---------- */
  let ft, fseq = 0;
  function openSearch() {
    q('#mFind .fr').innerHTML = ''; q('#mFind input').value = '';
    openOv(q('#mFind'), () => { fseq++; }); q('#mFind input').focus();
  }
  async function find(text) {
    const id = ++fseq;
    if (text.length < 2) { q('#mFind .fr').innerHTML = ''; return; }
    try {
      const from = addDays(sod(new Date()), -30), to = addDays(from, 395);
      const r = (await Promise.all(state.cals.filter(c => !state.hidden.has(c.id)).map(c => fetchCal(c, from, to, '&q=' + encodeURIComponent(text), 40)))).flat().sort((a, b) => evStart(a) - evStart(b));
      if (id !== fseq) return;
      q('#mFind .fr').innerHTML = r.map(e => { const s = evStart(e); return `<button class="ev" data-day="${ymd(s)}" style="--c:${evColor(e)}"><time>${s.getDate()} ${monS(s)}</time><u></u><span class="tx"><strong>${esc(ttl(e))}</strong><small>${isAll(e) ? 'Todo el día' : h12s(s)}${s.getFullYear() !== new Date().getFullYear() ? ' · ' + s.getFullYear() : ''}</small></span></button>`; }).join('') || '<p class="none">Sin resultados</p>';
    } catch (e) { if (id === fseq) q('#mFind .fr').innerHTML = `<p class="none">${e.auth ? 'Vuelve a conectar con Google para buscar' : 'No se pudo buscar'}</p>`; }
  }

  /* ---------- formulario ---------- */
  const REP = [['', 'No repetir'], ['DAILY', 'Cada día'], ['WEEKLY', 'Cada semana'], ['MONTHLY', 'Cada mes'], ['YEARLY', 'Cada año']];
  const f = {};
  const PRE = [10, 60, 1440], MAXR = 5; // Google admite 5 avisos por evento
  const UNITS = [['minuto', 1, 0, 59], ['hora', 60, 1, 23], ['día', 1440, 1, 28], ['semana', 10080, 1, 4]];
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function remText(min) {
    if (!min) return 'A la hora del evento';
    const x = [...UNITS].reverse().find(k => min % k[1] === 0);
    return plural(min / x[1], x[0]) + ' antes';
  }
  const fq = s => q('#mForm ' + s);
  const opts = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('');

  function openForm(e, title = '') {
    const defs = calOf(e?.cal)?.defaultReminders || [], r = e?.reminders;
    const ov = !e ? [{ method: 'popup', minutes: 10 }] : !r || r.useDefault ? defs : r.overrides || [];
    f.rem = [...new Set(ov.filter(x => x.method === 'popup').map(x => x.minutes))].sort((a, b) => a - b);
    f.mail = ov.filter(x => x.method !== 'popup'); f.remDirty = !e;
    tp.k = null; f.e = e; f.ro = !!e && !canWrite(calOf(e.cal)); f.color = e?.colorId || '';
    if (e) { f.all = isAll(e); f.s = evStart(e); f.f = f.all ? addDays(evEnd(e), -1) : evEnd(e); }
    else {
      const n = new Date(); f.all = false; f.s = new Date(m.sel);
      f.s.setHours(ymd(n) === ymd(m.sel) ? Math.min(23, n.getHours() + 1) : 8); f.f = new Date(+f.s + 36e5);
    }
    const cals = state.cals.filter(canWrite);
    f.cal = e?.cal || (cals.find(c => c.primary) || cals[0])?.id;
    fq('').innerHTML = `<form autocomplete="off"><fieldset class="sheet" ${f.ro ? 'disabled' : ''}>
      <div class="r tt"><input name="t" placeholder="Título" value="${esc(e?.summary || title)}" enterkeyhint="done"><button type="button" class="dot" aria-label="Color"></button><div class="sug" hidden></div></div>
      <div class="sw" hidden>${Object.entries({ '': '', ...EVC }).map(([k, c]) => `<button type="button" data-c="${k}" style="--c:${c || 'var(--cc)'}" aria-label="Color ${k || 'del calendario'}"></button>`).join('')}</div>
      <label class="r nb">${I.clock}<span>Todo el día</span><input type="checkbox" role="switch" name="all" ${f.all ? 'checked' : ''}></label>
      <div class="when">${['s', 'f'].map(k => `<div><label><span data-l="${k}d"></span><input type="date" name="${k}d" aria-label="Fecha de ${k === 's' ? 'inicio' : 'fin'}"></label><button type="button" class="hr" data-tp="${k}" aria-label="Hora de ${k === 's' ? 'inicio' : 'fin'}"><span data-l="${k}t"></span></button><input type="time" name="${k}t" class="hid" tabindex="-1" aria-hidden="true"></div>`).join('<i>→</i>')}</div>
      <div class="tp"><div><div class="tws"><div class="tw" data-t="h" aria-label="Hora"></div><b>:</b><div class="tw" data-t="m" aria-label="Minutos"></div><div class="tw" data-t="a" aria-label="a. m. o p. m."></div></div></div></div>
      <div class="rem"><button type="button" class="r" data-rem aria-expanded="false">${I.bell}<span></span>${I.chev}</button>
        <div class="fold"><div><div class="chips"></div><button type="button" class="cust" data-cust>${I.plus}<span>Personalizado</span></button></div></div></div>
      ${e ? (e.recurringEventId ? `<div class="r">${I.rep}<span>Evento que se repite</span></div>` : '') : `<label class="r">${I.rep}<select name="rep">${opts(REP, '')}</select></label>`}
      ${!f.ro && cals.length > 1 ? `<label class="r">${I.cal}<select name="cal" ${e ? 'disabled' : ''} aria-label="Calendario">${opts(cals.map(c => [c.id, c.summaryOverride || c.summary]), f.cal)}</select></label>` : ''}
      ${e && !f.ro ? `<button type="button" class="r red" data-del>${I.del}<span>Eliminar</span></button>` : ''}
    </fieldset><div class="bar"><button type="button" data-x>${f.ro ? 'Cerrar' : 'Cancelar'}</button>${f.ro ? '' : '<i></i><button type="submit">Guardar</button>'}</div></form>`;
    paint(); paintRem(); openOv(q('#mForm'));
    if (!e && !title) fq('[name=t]').focus();
  }
  function paint() {
    const v = n => fq(`[name=${n}]`), cc = calColor(calOf(f.cal));
    fq('').style.setProperty('--cc', cc);
    fq('.dot').style.setProperty('--c', EVC[f.color] || cc);
    fq('.when').classList.toggle('all', f.all);
    for (const k of ['s', 'f']) {
      const d = f[k];
      v(k + 'd').value = ymd(d); v(k + 't').value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      fq(`[data-l=${k}d]`).textContent = `${wd(d).toLowerCase()}, ${d.getDate()} ${monS(d)}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
      fq(`[data-l=${k}t]`).textContent = h12s(d);
    }
    fq('.when').classList.toggle('bad', f.all ? f.f < f.s : f.f <= f.s);
  }
  /* ---------- ruedas de la hora ---------- */
  const TR = 51, tp = { k: null, i: {}, mins: [] };
  const tw = t => fq(`.tw[data-t=${t}]`);
  function closeTp() {
    tp.k = null; fq('.tp')?.classList.remove('open'); fq('.hr.on')?.classList.remove('on');
  }
  function openTp(k) {
    const same = tp.k === k;
    document.activeElement?.blur(); fold(false); closeTp();
    if (same) return;
    tp.k = k; fq('.tp').classList.add('open'); fq(`[data-tp=${k}]`).classList.add('on'); fillTp();
  }
  function fillTp() {
    const d = f[tp.k], h = d.getHours(), rep = l => Array(41).fill(l).flat(); // repetidas: giran sin fin
    tp.mins = [...new Set([...Array(12).keys()].map(x => x * 5).concat(d.getMinutes()))].sort((a, b) => a - b);
    tp.i = { h: 240 + h % 12, m: tp.mins.length * 20 + tp.mins.indexOf(d.getMinutes()), a: +(h > 11) };
    const items = { h: rep([12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), m: rep(tp.mins.map(pad)), a: ['a. m.', 'p. m.'] };
    for (const t in items) {
      tw(t).innerHTML = items[t].map(x => `<div>${x}</div>`).join('');
      tw(t).scrollTop = tp.i[t] * TR; tw(t).children[tp.i[t]].classList.add('cur');
    }
  }
  function turn(t, i) {
    tw(t).querySelector('.cur')?.classList.remove('cur'); tw(t).children[i].classList.add('cur'); tp.i[t] = i;
  }
  function spinTp(t) {
    const el = tw(t), i = Math.min(el.children.length - 1, Math.max(0, Math.round(el.scrollTop / TR))), old = tp.i[t];
    if (!tp.k || i === old) return;
    turn(t, i);
    // al pasar de 11 a 12 cambia entre a. m. y p. m.
    if (t === 'h' && (Math.floor(i / 12) - Math.floor(old / 12)) % 2) { turn('a', 1 - tp.i.a); tw('a').scrollTop = tp.i.a * TR; }
    const d = new Date(f[tp.k]);
    d.setHours(tp.i.h % 12 + 12 * tp.i.a, tp.mins[tp.i.m % tp.mins.length], 0, 0);
    setWhen(tp.k, d); paint();
  }
  function setWhen(k, d) {
    if (k === 's') f.f = new Date(+f.f + (d - f.s)); // mantiene la duración
    f[k] = d;
  }
  function formChange(e) {
    const n = e.target.name, val = e.target.value;
    if (n === 'cal') f.cal = val;
    else if (n === 'all') { f.all = e.target.checked; if (!f.all && f.f <= f.s) f.f = new Date(+f.s + 36e5); }
    else if (/^[sf][dt]$/.test(n) && val) {
      const k = n[0], d = new Date(f[k]);
      if (n[1] === 'd') { const [y, mo, da] = val.split('-'); d.setFullYear(+y, mo - 1, +da); }
      else { const [h, mi] = val.split(':'); d.setHours(+h, +mi, 0, 0); }
      setWhen(k, d);
      if (tp.k) fillTp();
    }
    if (f.all) closeTp();
    paint();
  }
  /* ---------- recordatorios ---------- */
  function paintRem(added) {
    const n = f.rem.length + f.mail.length;
    fq('[data-rem] span').textContent = f.rem.length ? f.rem.map(remText).join(', ') : 'Sin recordatorio';
    fq('[data-rem]').classList.toggle('off', !f.rem.length);
    fq('.chips').innerHTML = [...PRE, ...f.rem.filter(x => !PRE.includes(x))].map(x => {
      const on = f.rem.includes(x), own = !PRE.includes(x);
      return `<button type="button" data-min="${x}" class="${on ? 'on' : ''}${x === added && own ? ' new' : ''}" aria-pressed="${on}">${own ? remText(x).replace(' antes', '') + I.x : plural(x / (x < 60 ? 1 : x < 1440 ? 60 : 1440), x < 60 ? 'minuto' : x < 1440 ? 'hora' : 'día')}</button>`;
    }).join('');
    q('.added').innerHTML = f.rem.map(x => `<div class="${x === added ? 'new' : ''}">${I.bell}<span>${remText(x)}</span><button type="button" data-min="${x}" aria-label="Quitar ${remText(x)}">${I.x}</button></div>`).join('') + (n >= MAXR ? '<p>Has llegado al máximo de 5 que permite Google.</p>' : '');
    label();
  }
  function toggleRem(min) {
    const had = f.rem.includes(min);
    if (!had && f.rem.length + f.mail.length >= MAXR) { toast('Google permite 5 recordatorios por evento'); return; }
    f.rem = had ? f.rem.filter(x => x !== min) : [...f.rem, min].sort((a, b) => a - b);
    f.remDirty = true; navigator.vibrate?.(8); paintRem(had ? null : min);
  }
  function fold(open) {
    const b = fq('[data-rem]'); if (!b) return;
    b.setAttribute('aria-expanded', open); fq('.rem').classList.toggle('open', open);
  }
  const ROW = 44, w = { u: 0, n: 15 };
  const wheel = k => q(`.wheel[data-w=${k}]`);
  const picked = () => w.n * UNITS[w.u][1];
  function label() {
    const b = q('#mRem .add'), min = picked(), has = f.rem.includes(min), full = f.rem.length + f.mail.length >= MAXR;
    b.disabled = has || full;
    b.textContent = has ? 'Ya está añadido' : full ? 'Máximo de 5 recordatorios' : `Añadir ${min ? remText(min) : 'a la hora del evento'}`;
  }
  function fill(k) {
    const el = wheel(k), [, , lo, hi] = UNITS[w.u];
    if (k === 'n') w.n = Math.min(hi, Math.max(lo, w.n));
    const items = k === 'u' ? UNITS.map(x => x[0] + 's') : [...Array(hi - lo + 1)].map((_, i) => lo + i);
    el.innerHTML = items.map(x => `<div>${x}</div>`).join('');
    el.scrollTop = (k === 'u' ? w.u : w.n - lo) * ROW; mark(k);
  }
  function mark(k) {
    const i = k === 'u' ? w.u : w.n - UNITS[w.u][2], el = wheel(k);
    el.querySelector('.cur')?.classList.remove('cur'); el.children[i]?.classList.add('cur');
  }
  function spin(k) {
    const el = wheel(k), i = Math.min(el.children.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
    if (k === 'u') { if (i === w.u) return; w.u = i; mark('u'); fill('n'); }
    else { const n = i + UNITS[w.u][2]; if (n === w.n) return; w.n = n; mark('n'); }
    label();
  }
  function openRem() {
    document.activeElement?.blur();
    f.before = { rem: [...f.rem], dirty: f.remDirty };
    openOv(q('#mRem')); w.u = 0; w.n = 15; fill('u'); fill('n'); paintRem();
  }

  /* ---------- sugerencias de eventos anteriores ---------- */
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function suggest() {
    const box = fq('.sug'), t = fq('[name=t]').value.trim(), k = norm(t);
    f.sug = [];
    if (!f.e && k.length > 1) {
      const seen = new Set();
      for (const e of [...m.evs.values()].filter(x => x.summary && canWrite(calOf(x.cal)) && norm(x.summary).split(/\s+/).some((_, i, a) => a.slice(i).join(' ').startsWith(k))).sort((a, b) => evStart(b) - evStart(a))) {
        const s = evStart(e), id = [norm(e.summary), isAll(e) || h12s(s), evEnd(e) - s].join('|');
        if (!seen.has(id)) { seen.add(id); f.sug.push(e); }
        if (f.sug.length === 6) break;
      }
    }
    box.innerHTML = f.sug.map((e, i) => {
      const at = norm(e.summary).indexOf(k), s = e.summary, same = norm(s).length === s.length && at >= 0;
      return `<button type="button" data-sug="${i}" style="--c:${evColor(e)}"><u></u><span><strong>${same ? esc(s.slice(0, at)) + '<mark>' + esc(s.slice(at, at + k.length)) + '</mark>' + esc(s.slice(at + k.length)) : esc(s)}</strong><small>${isAll(e) ? 'Todo el día' : h12s(evStart(e)) + ' - ' + h12s(evEnd(e))}</small></span></button>`;
    }).join('');
    box.hidden = !f.sug.length;
  }
  function useSuggestion(e) {
    const s = evStart(e), n = new Date(f.s);
    f.all = isAll(e);
    if (f.all) { f.s = sod(n); f.f = addDays(f.s, Math.max(0, Math.round((evEnd(e) - s) / 864e5) - 1)); }
    else { n.setHours(s.getHours(), s.getMinutes(), 0, 0); f.s = n; f.f = new Date(+n + (evEnd(e) - s)); }
    f.color = e.colorId || '';
    fq('[name=t]').value = e.summary; fq('[name=all]').checked = f.all;
    if (e.reminders && !e.reminders.useDefault) { f.rem = (e.reminders.overrides || []).filter(x => x.method === 'popup').map(x => x.minutes).sort((a, b) => a - b); paintRem(); }
    fq('.sug').hidden = true; document.activeElement?.blur(); closeTp(); paint();
  }

  const times = (all, s, e, patch) => {
    const x = patch ? { date: null } : {}, y = patch ? { dateTime: null, timeZone: null } : {};
    return all ? { start: { ...y, date: ymd(s) }, end: { ...y, date: ymd(addDays(e, 1)) } }
      : { start: { ...x, dateTime: s.toISOString(), timeZone: TZ }, end: { ...x, dateTime: e.toISOString(), timeZone: TZ } };
  };
  const evUrl = (cal, id) => `${calPath(cal)}/${encodeURIComponent(id)}`;

  async function save(ev) {
    ev.preventDefault();
    if (f.busy) return;
    if (f.all ? f.f < f.s : f.f <= f.s) { toast('El fin debe ser posterior al inicio'); return; }
    f.busy = true; fq('[type=submit]').textContent = 'Guardando…';
    try {
      await ensureAuth();
      const v = n => fq(`[name=${n}]`), e = f.e;
      const body = { summary: v('t').value.trim() }; // lugar y notas ya guardados no se tocan
      if (f.remDirty) body.reminders = { useDefault: false, overrides: [...f.mail, ...f.rem.map(x => ({ method: 'popup', minutes: x }))] };
      if (f.color !== (e?.colorId || '')) body.colorId = f.color || null;
      let out, cal = f.cal, again = false;
      if (!e) {
        Object.assign(body, times(f.all, f.s, f.f));
        if (v('rep').value) { body.recurrence = ['RRULE:FREQ=' + v('rep').value]; again = true; }
        out = await api(calPath(cal), { method: 'POST', body: JSON.stringify(body) });
      } else {
        cal = e.cal;
        let scope = 'one';
        const sameDay = f.all === isAll(e) && ymd(f.s) === ymd(evStart(e));
        if (e.recurringEventId && sameDay) {
          scope = await ask('Este evento se repite', [['one', 'Guardar solo este'], ['all', 'Guardar todos los de la serie']]);
          if (!scope) return;
        }
        if (scope === 'all') {
          const ma = await api(evUrl(cal, e.recurringEventId)), oldEnd = f.all ? addDays(evEnd(e), -1) : evEnd(e);
          const s = new Date(+evStart(ma) + (f.s - evStart(e))), me = f.all ? addDays(evEnd(ma), -1) : evEnd(ma);
          if (+f.s !== +evStart(e) || +f.f !== +oldEnd) Object.assign(body, times(f.all, s, new Date(+me + (f.f - oldEnd)), true));
          await api(evUrl(cal, e.recurringEventId), { method: 'PATCH', body: JSON.stringify(body) }); again = true;
        } else out = await api(evUrl(cal, e.id), { method: 'PATCH', body: JSON.stringify({ ...body, ...times(f.all, f.s, f.f, true) }) });
      }
      const day = sod(f.s);
      await closeOv();
      if (out && !again) put(out, cal);
      if (ymd(day) !== ymd(m.sel)) go(day);
      toast('Guardado'); sync(true);
    } catch (err) { toast('No se pudo guardar: ' + err.message); }
    finally { f.busy = false; const b = fq('[type=submit]'); if (b) b.textContent = 'Guardar'; }
  }
  function put(e, cal) { const s = slim(e, cal); m.evs.set(key(s), s); refresh(); }

  async function del() {
    const e = f.e;
    const c = await ask(`¿Eliminar «${ttl(e)}»?`, e.recurringEventId ? [['one', 'Eliminar solo este', 1], ['all', 'Eliminar toda la serie', 1]] : [['one', 'Eliminar', 1]]);
    if (!c) return;
    try {
      await ensureAuth();
      await api(evUrl(e.cal, c === 'all' ? e.recurringEventId : e.id), { method: 'DELETE' });
      for (const [k, x] of m.evs) if (x.cal === e.cal && (x.id === e.id || (c === 'all' && x.recurringEventId === e.recurringEventId))) m.evs.delete(k);
      await closeOv(); refresh(); toast('Eliminado'); sync(true);
    } catch (err) { toast('No se pudo eliminar: ' + err.message); }
  }

  /* ---------- añadir rápido: "Médico 16:30" ---------- */
  function parseQuick(t) {
    const r = /(?:^|\s)(?:a\s+las?\s+)?(\d{1,2})[:.](\d{2})(?=\s|$)|(?:^|\s)(?:a\s+las?\s+)?(\d{1,2})\s?h(?=\s|$)|(?:^|\s)a\s+las?\s+(\d{1,2})(?=\s|$)/i.exec(t);
    const h = r && +(r[1] ?? r[3] ?? r[4]), mi = r && +(r[2] || 0);
    if (!r || h > 23 || mi > 59) return { title: t };
    return { title: (t.slice(0, r.index) + ' ' + t.slice(r.index + r[0].length)).replace(/\s+/g, ' ').trim() || t, h, mi };
  }
  async function quick(e) {
    e.preventDefault();
    const inp = q('#mQuick'), text = inp.value.trim();
    if (!text) { inp.blur(); openForm(null); return; }
    if (quick.busy) return;
    quick.busy = true;
    const x = parseQuick(text), s = new Date(m.sel), cal = (state.cals.find(c => c.primary) || state.cals.find(canWrite))?.id;
    if (x.h != null) s.setHours(x.h, x.mi);
    try {
      await ensureAuth();
      const body = { summary: x.title, ...times(x.h == null, s, x.h == null ? s : new Date(+s + 36e5)) };
      const out = await api(calPath(cal), { method: 'POST', body: JSON.stringify(body) });
      inp.value = ''; inp.blur(); pillIcon(); put(out, cal);
      toast(x.h == null ? 'Añadido, todo el día' : `Añadido a las ${h12s(s)}`); sync(true);
    } catch (err) { toast('No se pudo añadir: ' + err.message); }
    finally { quick.busy = false; }
  }
  const pillIcon = () => { q('.pill button').innerHTML = q('#mQuick').value.trim() ? I.ok : I.plus; };

  /* ---------- conexión de botones ---------- */
  function bindUI() {
    bindTouch();
    addEventListener('popstate', onPop);
    addEventListener('resize', measure);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !m.on) return;
      if (q('#mToday span').textContent !== String(new Date().getDate())) refresh();
      if (Date.now() - m.last > 60000) sync(true);
    });
    q('.pager').onclick = e => { const c = e.target.closest('[data-d]'); if (c) { m.fin?.(); select(new Date(c.dataset.d + 'T00:00:00')); } };
    q('.list').onclick = e => {
      if (e.target.closest('[data-show]')) {
        state.hidden.delete(state.cals.find(c => c.primary)?.id);
        localStorage.hiddenCals = JSON.stringify([...state.hidden]); return refresh();
      }
      const b = e.target.closest('[data-k]'); const x = b && m.evs.get(b.dataset.k); if (x) openForm(x);
    };
    q('#mToday').onclick = () => go(new Date());
    q('#mMenu').onclick = openDrawer; q('#mSearch').onclick = openSearch;
    q('.pill').onsubmit = quick; q('#mQuick').oninput = pillIcon;
    q('.auth').onclick = () => ensureAuth().then(() => sync(true)).catch(() => toast('No se pudo conectar. Prueba otra vez.'));
    q('#mDrawer .scrim').onclick = closeOv;
    const navChange = async e => {
      const t = e.target, id = t.dataset.id, set = t.dataset.set;
      if (set === 'av') { localStorage.avisosOff = t.checked ? '0' : '1'; avPlan(); return; }
      if (set === 'sys') {
        if (t.checked) {
          const p = 'Notification' in window ? await Notification.requestPermission() : 'denied';
          if (p !== 'granted') { t.checked = false; toast('Chrome tiene bloqueadas las notificaciones de esta web: actívalas en el candado de la barra de direcciones'); return; }
        }
        localStorage.sysOff = t.checked ? '0' : '1'; return;
      }
      if (!id) return;
      t.checked ? state.hidden.delete(id) : state.hidden.add(id);
      localStorage.hiddenCals = JSON.stringify([...state.hidden]); refresh();
    };
    q('#mDrawer').onchange = navChange; q('.side').onchange = navChange;
    const navClick = async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'new') openForm(null);
      else if (a === 'keys') showKeys();
      else if (a === 'widget') { await closeOv(); Native.ponerWidget(); }
      else if (a === 'aviso' && NATIVE) { await closeOv(); Native.probarAviso(); toast('Saldrá en 10 segundos. Prueba a bloquear el móvil.'); }
      else if (a === 'aviso') { await closeOv(); avTest(); }
      else if (a === 'upd') {
        await closeOv(); toast('Buscando…');
        checkUpdate(true).then(n => toast(n ? 'Actualizando…' : 'Ya tienes la última versión')).catch(() => toast('No se pudo comprobar. Revisa la conexión.'));
      } else if (a === 'sync') { const p = ensureAuth(); await closeOv(); p.then(() => sync(true)).then(ok => ok && toast('Calendario actualizado')).catch(() => toast('No se pudo conectar')); }
      else if (a === 'out') {
        if (state.token && window.google?.accounts) google.accounts.oauth2.revoke(state.token, () => { });
        for (const k of ['signedIn', 'tok', 'mcache', 'calcache', 'evcache', 'hint']) localStorage.removeItem(k);
        location.replace(location.pathname);
      }
    };
    q('#mDrawer nav').addEventListener('click', navClick); q('.side').addEventListener('click', navClick);
    bindPC();
    q('#mFind .fh button').onclick = closeOv;
    q('#mFind input').oninput = e => { clearTimeout(ft); ft = setTimeout(() => find(e.target.value.trim()), 300); };
    q('#mFind .fr').onclick = async e => { const b = e.target.closest('[data-day]'); if (b) { await closeOv(); go(new Date(b.dataset.day + 'T00:00:00')); } };
    const fo = q('#mForm');
    fo.addEventListener('submit', save); fo.addEventListener('change', formChange);
    fo.addEventListener('scroll', e => { if (e.target.dataset?.t) spinTp(e.target.dataset.t); }, true);
    fo.addEventListener('input', e => { if (e.target.name === 't') suggest(); });
    const sheet = q('#mRem');
    sheet.onclick = e => {
      const t = e.target, b = t.closest('[data-min]'), row = t.closest('.wheel>div');
      if (t.closest('[data-undo]')) { f.rem = f.before.rem; f.remDirty = f.before.dirty; paintRem(); closeOv(); }
      else if (t.closest('.scrim,[data-done]')) closeOv();
      else if (t.closest('.add')) toggleRem(picked());
      else if (b) toggleRem(+b.dataset.min);
      else if (row) row.parentNode.scrollTo({ top: [...row.parentNode.children].indexOf(row) * ROW, behavior: 'smooth' });
    };
    for (const k of ['n', 'u']) wheel(k).addEventListener('scroll', () => spin(k), { passive: true });
    fo.addEventListener('click', e => {
      const t = e.target;
      if (!t.closest('.tt') && fq('.sug')) fq('.sug').hidden = true;
      if (t.closest('[data-tp]')) { openTp(t.closest('[data-tp]').dataset.tp); return; }
      const cell = t.closest('.tw>div');
      if (cell) { // tocar un número lo elige; tocar el del centro permite escribir la hora exacta
        if (!cell.classList.contains('cur')) cell.parentNode.scrollTo({ top: [...cell.parentNode.children].indexOf(cell) * TR, behavior: 'smooth' });
        else { try { fq(`[name=${tp.k}t]`).showPicker(); } catch { /* navegador sin selector */ } }
        return;
      }
      if (t.closest('[data-rem]')) { closeTp(); document.activeElement?.blur(); fold(!fq('.rem').classList.contains('open')); return; }
      if (!t.closest('.rem')) fold(false);
      const sel = !t.closest('select') && t.closest('label')?.querySelector('select');
      if (t.closest('[data-x]')) closeOv();
      else if (t.closest('[data-sug]')) useSuggestion(f.sug[t.closest('[data-sug]').dataset.sug]);
      else if (t.closest('[data-min]')) toggleRem(+t.closest('[data-min]').dataset.min);
      else if (t.closest('[data-cust]')) openRem();
      else if (sel) { try { sel.showPicker(); } catch { sel.focus(); } }
      else if (t.closest('[data-del]')) del();
      else if (t.closest('.dot')) fq('.sw').hidden = !fq('.sw').hidden;
      else if (t.closest('[data-c]')) { f.color = t.closest('[data-c]').dataset.c; fq('.sw').hidden = true; paint(); }
      else if (t.type === 'date') { try { t.showPicker(); } catch { /* lo abre el sistema */ } }
    });
  }

  function measure() {
    layout();
    const st = q('.stage'), w = st.clientWidth; if (!w) return;
    if (m.pc) {
      const lanes = m.lanes; sizePC();
      if (q('.grid') && !m.fin && !g.mode) lanes === m.lanes ? drawSides() : draw();
      return;
    }
    m.lanes = LANES;
    const ch = Math.round((w - 22 - 6 * GAP) / 7 * 1.02);
    m.H = ch + GAP;
    document.querySelector('#m').style.setProperty('--ch', ch + 'px');
    q('.day').style.height = Math.max(120, st.clientHeight - m.H) + 'px';
    if (q('.grid') && !m.fin && !g.mode) { drawSides(); setP(m.p); }
  }
  // Ordenador: las semanas del mes llenan el alto y caben tantos eventos por día como permita la celda
  function sizePC() {
    const h = q('.stage').clientHeight; if (!h) return;
    const ch = Math.max(60, Math.floor((h - 22) / m.rows) - PGAP);
    m.H = ch + PGAP; m.lanes = Math.max(1, Math.floor((ch - 36) / 22));
    document.querySelector('#m').style.setProperty('--ch', ch + 'px');
  }
  function layout() {
    const pc = !NATIVE && mqPC.matches;
    if (pc === m.pc && m.laid) return;
    m.laid = true; m.pc = pc;
    const el = document.querySelector('#m');
    el.classList.toggle('pc', pc);
    (pc ? el : q('.stage')).append(q('.day'));
    q('.day').style.transform = q('.day').style.height = '';
    q('.auth').textContent = pc ? 'Conectar con Google para ver los cambios' : 'Toca para volver a conectar con Google';
    if (pc) { m.p = 0; renderSide(); }
    if (q('.grid')) draw();
  }

  /* ---------- ordenador: ratón y teclado ---------- */
  function move(n) { m.fin?.(); select(addDays(m.sel, n)); }
  function month(dir) { if (m.fin) return; slide(dir); }
  function bindPC() {
    mqPC.addEventListener('change', measure);
    q('#mPrev').onclick = () => month(-1); q('#mNext').onclick = () => month(1);
    q('.pager').addEventListener('dblclick', e => { const c = e.target.closest('[data-d]'); if (c && m.pc) openForm(null); });
    // Rueda o panel táctil: un mes por gesto (espera a que acabe la inercia)
    let acc = 0, lock = false, lt;
    q('.stage').addEventListener('wheel', e => {
      if (!m.pc || e.ctrlKey) return;
      clearTimeout(lt); lt = setTimeout(() => { lock = false; acc = 0; }, 180);
      if (lock) return;
      acc += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(acc) > 60) { lock = true; month(acc > 0 ? 1 : -1); acc = 0; }
    }, { passive: true });
    document.addEventListener('keydown', e => {
      if (!m.on || NATIVE || !q('#mAlert').hidden) return;
      const typing = e.target.matches?.('input,textarea,select,[contenteditable]');
      if (e.key === 'Escape') { if (stack.length) { e.preventDefault(); closeOv(); } else if (typing) e.target.blur(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!stack.length) openSearch(); return; }
      if (typing || stack.length || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = { ArrowLeft: () => move(-1), ArrowRight: () => move(1), ArrowUp: () => move(-7), ArrowDown: () => move(7), PageUp: () => month(-1), PageDown: () => month(1),
        t: () => go(new Date()), n: () => openForm(null), '/': openSearch, s: () => { toast('Sincronizando…'); sync(true).then(ok => ok && toast('Calendario actualizado')); }, '?': showKeys }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (k) { e.preventDefault(); k(); }
    });
    q('#mAlert').onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'dis') avDone(0);
      else if (a === 'snz') avDone(PASOS[AV.step]);
      else if (a === 'menos' || a === 'mas') { AV.step = Math.max(0, Math.min(PASOS.length - 1, AV.step + (a === 'mas' ? 1 : -1))); avPaint(); }
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && m.on) avPlan(); });
    addEventListener('focus', () => { AV.n?.close(); AV.n = null; });
  }

  /* ---------- avisos en el ordenador: como los del móvil, mientras la web esté abierta ---------- */
  const PASOS = [5, 10, 15, 30, 60];
  const AV = { t: 0, tick: 0, step: 0, cur: null, test: null };
  const avOn = () => !NATIVE && localStorage.avisosOff !== '1';
  const sysOn = () => 'Notification' in window && Notification.permission === 'granted' && localStorage.sysOff !== '1';
  const avData = () => { try { return JSON.parse((state.demo ? AV.demo : localStorage.avisos) || '{}'); } catch { return {}; } };
  const remsOf = e => { const r = e.reminders, l = !r || r.useDefault ? (calOf(e.cal)?.defaultReminders || []) : (r.overrides || []); return l.filter(x => x.method === 'popup').map(x => x.minutes); };
  // Todos los avisos que faltan por descartar: { k, t (cuándo salta), e }
  function avList(now) {
    const d = avData(), out = [];
    for (const e of m.evs.values()) {
      if (state.hidden.has(e.cal) || !calOf(e.cal)) continue;
      const s = +evStart(e);
      if (s < now - 2 * 864e5 || s > now + 29 * 864e5) continue;
      for (const min of remsOf(e)) {
        const k = `${e.cal}|${e.id}|${s}|${min}`;
        if (!d.done?.[k]) out.push({ k, t: d.snz?.[k] || s - min * 6e4, e });
      }
    }
    if (AV.test) out.push(AV.test);
    return out.sort((a, b) => a.t - b.t);
  }
  function avPlan() {
    clearTimeout(AV.t);
    if (!m.on || !avOn()) { if (AV.cur) avHide(false); avNext(); return; }
    const now = Date.now(), l = avList(now);
    const due = l.filter(x => x.t <= now && +evEnd(x.e) > now - 30 * 6e4);
    // Un aviso por evento, aunque tenga varios recordatorios vencidos
    const seen = new Set(), pend = due.filter(x => { const id = x.e.cal + '|' + x.e.id + '|' + evStart(x.e).getTime(); return !seen.has(id) && seen.add(id); });
    if (pend.length) avShow(pend, due); else if (AV.cur) avHide(false); // p. ej. el evento se borró
    const nx = l.find(x => x.t > now);
    if (nx) AV.t = setTimeout(avPlan, Math.min(nx.t - now, 6 * 36e5) + 300);
    avNext(nx);
  }
  function avNext(nx) {
    const p = m.pc && q('.side .next'); if (!p) return;
    if (!avOn()) { p.innerHTML = 'Avisos desactivados'; return; }
    if (nx === undefined) nx = avList(Date.now()).find(x => x.t > Date.now());
    p.innerHTML = nx ? `Próximo aviso<b>${esc(ttl(nx.e))}</b>${avCuando(new Date(nx.t)).toLowerCase()}` : 'Sin avisos próximos';
  }
  function avCuando(d, all) {
    const t = sod(new Date()), k = Math.round((sod(d) - t) / 864e5);
    const dia = k === 0 ? 'Hoy' : k === 1 ? 'Mañana' : k === -1 ? 'Ayer' : `${d.getDate()} ${monS(d)}`;
    return all ? dia + ', todo el día' : dia + ' ' + h12s(d);
  }
  const tiempo = n => { const d = Math.floor(n / 1440), h = Math.floor(n % 1440 / 60), r = n % 60; return d ? `${d} ${d === 1 ? 'día' : 'días'}${h ? ' y ' + h + ' h' : ''}` : h ? `${h} h${r ? ' ' + r + ' min' : ''}` : `${r} min`; };
  function avShow(pend, due) {
    const el = q('#mAlert'), x = pend[0], nuevo = AV.cur?.k !== x.k;
    AV.cur = x; AV.due = due; AV.left = pend.length - 1;
    el.style.setProperty('--c', evColor(x.e));
    avPaint();
    clearInterval(AV.tick); AV.tick = setInterval(avPaint, 20000);
    if (el.hidden) { document.activeElement?.blur(); el.hidden = false; el.offsetWidth; el.classList.add('in'); }
    if (nuevo) {
      AV.step = 0; avPaint(); ring(); document.title = '🔔 ' + ttl(x.e);
      el.querySelector('.dis').focus({ preventScroll: true });
      if (sysOn() && (document.hidden || !document.hasFocus())) {
        try {
          AV.n?.close();
          AV.n = new Notification(ttl(x.e), { body: q('#mAlert [data-a=cuando]').textContent + ' · ' + q('#mAlert [data-a=falta]').textContent, tag: 'aviso', requireInteraction: true, icon: 'icon.svg' });
          AV.n.onclick = () => { focus(); AV.n.close(); };
        } catch { /* sin notificaciones del sistema */ }
      }
    }
  }
  function avPaint() {
    const x = AV.cur; if (!x) return;
    const s = evStart(x.e), all = isAll(x.e), n = Math.round((s - Date.now()) / 6e4), set = (k, t) => { q(`#mAlert [data-a=${k}]`).textContent = t; };
    q('#mAlertT').textContent = ttl(x.e);
    set('cuando', avCuando(s, all)); set('cuando2', ttl(x.e) + ' · ' + avCuando(s, all));
    set('falta', all ? '' : n > 0 ? 'Empieza en ' + tiempo(n) : n === 0 ? 'Empieza ahora' : 'Empezó hace ' + tiempo(-n));
    set('otros', AV.left > 0 ? `y ${AV.left} ${AV.left === 1 ? 'aviso más' : 'avisos más'}` : '');
    set('snz', PASOS[AV.step] === 60 ? 'Posponer 1 hora' : `Posponer ${PASOS[AV.step]} minutos`);
    q('#mAlert [data-a=menos]').disabled = AV.step === 0; q('#mAlert [data-a=mas]').disabled = AV.step === PASOS.length - 1;
  }
  // Descartar (min = 0) o posponer: afecta a todos los recordatorios vencidos de ese evento
  function avDone(min) {
    const x = AV.cur; if (!x) return;
    const id = e => e.cal + '|' + e.id + '|' + evStart(e).getTime(), now = Date.now();
    const d = avData(); d.done ||= {}; d.snz ||= {};
    for (const y of AV.due.filter(y => id(y.e) === id(x.e))) {
      if (y === AV.test) { if (min) AV.test.t = now + min * 6e4; else AV.test = null; continue; }
      if (min) d.snz[y.k] = now + min * 6e4; else { d.done[y.k] = now; delete d.snz[y.k]; }
    }
    for (const k in d.done) if (now - d.done[k] > 40 * 864e5) delete d.done[k]; // limpia lo viejo
    if (state.demo) AV.demo = JSON.stringify(d); else localStorage.avisos = JSON.stringify(d); // la demo no deja rastro
    if (min) toast(`Te lo recuerdo a las ${h12s(new Date(now + min * 6e4))}`);
    avHide(true);
  }
  function avHide(next) {
    AV.cur = null; AV.n?.close(); AV.n = null;
    const el = q('#mAlert'); el.classList.remove('in'); clearInterval(AV.tick);
    document.title = 'Mi Calendario';
    setTimeout(() => { if (!AV.cur) el.hidden = true; if (next) avPlan(); }, 280);
  }
  function avTest() {
    const now = Date.now(), s = new Date(now + 10 * 6e4 + 5000);
    s.setSeconds(0, 0);
    AV.test = { k: 'test', t: now + 5000, e: { id: 'test', cal: (state.cals.find(c => c.primary) || state.cals[0])?.id, summary: 'Prueba de aviso', start: { dateTime: s.toISOString() }, end: { dateTime: new Date(+s + 36e5).toISOString() } } };
    if (!avOn()) { localStorage.avisosOff = '0'; renderSide(); }
    avPlan(); toast('Saldrá en 5 segundos. Prueba a cambiar de ventana.');
  }
  // Sonido corto generado en el momento (sin archivos); se apaga al acabar para no gastar batería
  function ring() {
    try {
      const A = AV.ac ||= new AudioContext();
      A.resume();
      const t0 = A.currentTime + .05;
      for (let r = 0; r < 3; r++) for (const [f, dl] of [[880, 0], [1318.5, .15]]) {
        const o = A.createOscillator(), gn = A.createGain(), t = t0 + r * 1.4 + dl;
        o.type = 'sine'; o.frequency.value = f;
        gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(.22, t + .02); gn.gain.exponentialRampToValueAtTime(.001, t + .9);
        o.connect(gn).connect(A.destination); o.start(t); o.stop(t + 1);
      }
      clearTimeout(AV.mute); AV.mute = setTimeout(() => A.suspend(), 5000);
    } catch { /* sin sonido */ }
  }

  // Evento nuevo para hoy, abierto desde el widget
  async function nuevo() {
    if (stack.some(o => o.el.id === 'mForm')) return; // ya hay uno a medias: no se pierde
    while (stack.length) await closeOv();
    m.fin?.(); m.sel = sod(new Date()); m.view = first(m.sel); refresh();
    openForm(null);
  }

  function start() {
    document.body.classList.add('m');
    document.querySelector('#m').hidden = false;
    document.querySelector('meta[name=theme-color]').content = '#000000';
    if (!m.on) { build(); m.on = true; }
    m.sel = sod(new Date()); m.view = first(m.sel); m.last = 0;
    if (!state.demo) readCache();
    measure(); reindex(); draw(); sync(true);
  }
  return { start, nuevo, sync: () => sync(true), get on() { return m.on; }, get busy() { return m.on && (stack.length > 0 || !!g.mode || !!q('#mQuick').value); }, parseQuick };
})();
