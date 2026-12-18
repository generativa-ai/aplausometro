// Conecta el panel admin con Firebase: sesión, sincronización del evento, votos y links del jurado.
import { init, configured, cloud } from './cloud.js';
import qrcode from './vendor/qrcode.js';

const A = window.__app;
const IS_SCREEN = new URLSearchParams(location.search).get('view') === 'screen';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

if (A && !IS_SCREEN) start();

function start() {
  const pill = $('#cloudPill');
  pill.hidden = false;
  if (!configured()) {
    pill.textContent = 'Modo local · base no configurada';
    pill.title = 'Completa config.js para guardar en la nube y habilitar los links del jurado';
    return;
  }
  init();

  const overlay = $('#loginOverlay'), form = $('#loginForm'), errEl = $('#loginErr');
  let unsubs = [], keys = [], pushTimer = null, email = '';
  let localOnly = sessionStorage.getItem('sg-local') === '1';

  // ---------- Sesión ----------
  cloud.onAuth(user => {
    teardown();
    if (user) { overlay.hidden = true; email = user.email || ''; connect(); }
    else { setPill('off'); overlay.hidden = localOnly; }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault(); errEl.textContent = '';
    try { await cloud.login(form.email.value.trim(), form.password.value); form.password.value = ''; }
    catch (err) { errEl.textContent = authMsg(err); }
  });
  $('#btnForgot').onclick = async () => {
    const em = form.email.value.trim();
    if (!em) { errEl.textContent = 'Escribe tu correo primero.'; return; }
    try { await cloud.resetPassword(em); errEl.textContent = 'Te enviamos un correo para cambiar la contraseña.'; }
    catch (err) { errEl.textContent = authMsg(err); }
  };
  $('#btnLocal').onclick = () => { localOnly = true; sessionStorage.setItem('sg-local', '1'); overlay.hidden = true; setPill('off'); };
  pill.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'login') { localOnly = false; sessionStorage.removeItem('sg-local'); overlay.hidden = false; form.email.focus(); }
    if (b.dataset.a === 'logout' && confirm('¿Cerrar sesión? El panel seguirá funcionando solo en esta laptop y los votos del jurado no llegarán.')) {
      localOnly = true; sessionStorage.setItem('sg-local', '1'); cloud.logout();
    }
  });

  function setPill(st, msg) {
    pill.className = 'cloud-pill' + (st === 'on' ? ' on' : st === 'err' ? ' err' : '');
    pill.innerHTML = st === 'on' ? `☁ Conectado · ${esc(email)} <button data-a="logout">Salir</button>`
      : st === 'err' ? `⚠ ${esc(msg)} <button data-a="login">Entrar de nuevo</button>`
      : `Modo local <button data-a="login">Conectar</button>`;
  }
  function fail(err) {
    console.error(err);
    const code = err && err.code || '';
    setPill('err', code === 'permission-denied' ? 'Sin permiso en la base: revisa las reglas y el correo admin'
      : code === 'unavailable' ? 'Sin conexión a internet: se guardará al volver' : 'Error de la base: ' + (err.message || code));
  }

  // ---------- Conexión ----------
  function teardown() {
    unsubs.forEach(u => u()); unsubs = [];
    A.hooks.push = A.hooks.vote = A.hooks.clearVotes = A.hooks.afterRender = null;
    $('#juryLinksCard').hidden = true;
    A.renderAll();
  }

  function connect() {
    setPill('on');
    let first = true, firstVotes = true;
    unsubs.push(cloud.onEvent(data => {
      const st = A.state;
      if (first) {
        first = false;
        // Al entrar: gana la versión más reciente (la de la nube o la de esta laptop).
        if (data && (data.updatedAt || 0) > (st.updatedAt || 0)) adopt(data); else schedulePush(0);
        A.hooks.push = () => schedulePush(400);
        A.hooks.vote = sendVote;
        A.hooks.clearVotes = () => cloud.clearVotes().catch(fail);
        A.hooks.afterRender = renderLinks;
        A.renderAll();
        return;
      }
      // Cambios hechos desde otro computador con el panel abierto.
      if (data && data.writer !== A.SESSION && (data.updatedAt || 0) > (st.updatedAt || 0) && !A.busy) adopt(data);
    }, fail));

    cloud.getJurorKeys()
      .then(k => k.length >= 3 ? k : cloud.regenJurorKeys(3))
      .then(k => { keys = k; $('#juryLinksCard').hidden = false; renderLinks(); })
      .then(() => unsubs.push(cloud.onVotes(list => { applyVotes(list, firstVotes); firstVotes = false; }, fail)))
      .catch(fail);
  }

  function adopt(data) {
    A.state = data; A.save(); A.sendScreen(); A.renderAll();
  }
  function schedulePush(delay) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      cloud.saveEvent(JSON.parse(JSON.stringify(A.state))).then(() => setPill('on')).catch(fail);
    }, delay);
  }

  // ---------- Votos ----------
  function sendVote(pid, j, v) {
    const k = keys.find(x => x.j === j);
    if (k) cloud.setVote(pid, j, k.key, v).catch(fail);
  }
  function applyVotes(list, isFirst) {
    // Si hay varios votos del mismo jurado para un participante (p. ej. tras generar links nuevos), gana el más reciente.
    const latest = {};
    for (const d of list) {
      const id = d.pid + '_' + d.j;
      const t = d.at && d.at.toMillis ? d.at.toMillis() : Date.now();
      if (!latest[id] || t >= latest[id].t) latest[id] = { v: d.v, t };
    }
    let changed = false;
    for (const p of A.state.participants) {
      p.jury = p.jury || [null, null, null];
      for (let j = 0; j < 3; j++) {
        const rec = latest[p.id + '_' + j];
        if (!rec) {
          // Notas puestas antes de conectarse: se suben a la base en vez de perderse.
          if (isFirst && p.jury[j] != null) sendVote(p.id, j, p.jury[j]);
          else if (!isFirst && p.jury[j] != null) { p.jury[j] = null; changed = true; }
          continue;
        }
        if (p.jury[j] !== rec.v) { p.jury[j] = rec.v; changed = true; }
      }
    }
    if (changed) A.commit();
  }

  // ---------- Links del jurado ----------
  const base = () => location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
  const linkOf = j => { const k = keys.find(x => x.j === j); return k ? `${base()}jurado.html?j=${j}&k=${k.key}` : ''; };

  function renderLinks() {
    if (!keys.length) return;
    const s = A.state.settings;
    $('#juryLinksState').textContent = '☁ conectados a la base';
    $('#juryLinks').innerHTML = [0, 1, 2].map(j => {
      const url = linkOf(j);
      const wa = 'https://wa.me/?text=' + encodeURIComponent(`Hola ${s.juryNames[j]}, este es tu link para calificar en ${s.title}${s.subtitle ? ' · ' + s.subtitle : ''}: ${url}`);
      return `<div class="jlink"><div style="min-width:0"><div class="nm">${esc(s.juryNames[j])}</div><div class="url" title="${esc(url)}">${esc(url)}</div></div>
        <div class="row"><button class="sm" data-copy="${j}">Copiar</button><button class="sm" data-qr="${j}">QR</button>
        <a class="sm-link" href="${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a></div></div>`;
    }).join('');
  }
  $('#juryLinks').addEventListener('click', async e => {
    const c = e.target.closest('[data-copy]'), q = e.target.closest('[data-qr]');
    if (c) {
      const url = linkOf(+c.dataset.copy);
      try { await navigator.clipboard.writeText(url); c.textContent = '¡Copiado!'; setTimeout(() => (c.textContent = 'Copiar'), 1500); }
      catch { prompt('Copia este link:', url); }
    }
    if (q) {
      const j = +q.dataset.qr, url = linkOf(j);
      const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      $('#qrTitle').textContent = 'Link de ' + A.state.settings.juryNames[j];
      $('#qrBox').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      $('#qrUrl').textContent = url;
      $('#dlgQr').showModal();
    }
  });
  $('#btnRegenLinks').onclick = async () => {
    if (!confirm('¿Generar links nuevos para los 3 jurados? Los links actuales dejarán de funcionar. Los votos ya recibidos se conservan.')) return;
    try { keys = await cloud.regenJurorKeys(3); renderLinks(); } catch (err) { fail(err); }
  };
}

function authMsg(err) {
  const c = err && err.code || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return 'Correo o contraseña incorrectos.';
  if (/too-many-requests/.test(c)) return 'Demasiados intentos. Espera un momento y vuelve a intentar.';
  if (/network/.test(c)) return 'Sin conexión a internet.';
  if (/operation-not-allowed/.test(c)) return 'Activa el inicio de sesión con correo y contraseña en Firebase Authentication.';
  return (err && err.message) || 'No se pudo entrar.';
}
