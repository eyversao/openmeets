/* ============================================================
   OPENMEETS — Ventana flotante de transmisión (mini reproductor): arrastrable, redimensionable, acoplable, minimizable.
   ventanaEnvivo({ clave, anfitrion }) → { poner(enlaceDelMeet), destruir() }. Posición, tamaño y modo se guardan por dispositivo.
   ============================================================ */

import { el } from '../util.js';
import { t } from '../i18n.js';
import { icono } from '../ui.js';
import { resolverEnvivo } from '../nucleo/envivo.js';

const M = 16, BARRA = 40, MIN_W = 260, RATIO = 16 / 9;
const svg = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SVGS = {
  sonido: svg('<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/>'),
  mudo: svg('<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M17 9.5l4 5"/><path d="M21 9.5l-4 5"/>'),
  maximizar: svg('<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/>'),
  restaurar: svg('<path d="M9 4v5H4"/><path d="M15 4v5h5"/><path d="M9 20v-5H4"/><path d="M15 20v-5h5"/>'),
  acoplar: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/>'),
  flotar: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" rx="1"/>'),
  minimizar: svg('<path d="M5 18h14"/>'),
};
const glifo = k => el('span', { class: 'ev-ico', html: SVGS[k] });

const GUARDADO = { modo: '', antes: 'flotante', x: null, y: null, w: 0, h: 0, libre: false, mudo: true, fuente: 'meet', url: '', camId: '' };
const leer = clave => { try { return { ...GUARDADO, ...JSON.parse(localStorage.getItem(`openmeets.envivo.${clave}`) || '{}') }; } catch { return { ...GUARDADO }; } };
const escribir = (clave, est) => { try { localStorage.setItem(`openmeets.envivo.${clave}`, JSON.stringify(est)); } catch { /* sin almacenamiento: no se recuerda */ } };
const entre = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b));

export function ventanaEnvivo({ clave = 'general', anfitrion = document.body } = {}) {
  const est = leer(clave);
  let enlaceMeet = '', panelAbierto = false, firmaMedia = '', flujo = null, camaras = [], aviso = '', destruida = false;

  /* ---------- Piezas ---------- */
  const btn = (k, etiqueta, fn, clase = '') => el(`button.ev-btn${clase ? '.' + clase : ''}`, { type: 'button', 'aria-label': etiqueta, title: etiqueta, onclick: fn }, typeof k === 'string' ? glifo(k) : k);
  const bSonido = btn('mudo', '', () => { est.mudo = !est.mudo; firmaMedia = ''; guardar(); pintar(); }, 'ev-ok-min');
  const bFlotar = btn('acoplar', '', () => poner_modo(est.modo === 'dock' ? 'flotante' : 'dock'), 'ev-solo-ventana');
  const bMax = btn('maximizar', '', () => poner_modo(est.modo === 'max' ? 'flotante' : 'max'));
  const bMin = btn(icono('menos', { tam: 18 }), t('Minimizar a una pastilla'), () => poner_modo(est.modo === 'min' ? est.antes || 'flotante' : 'min'), 'ev-ok-min');
  const bSenal = btn(icono('enlace', { tam: 18 }), t('Cambiar señal'), () => { panelAbierto = !panelAbierto; pintar(); }, 'ev-solo-ventana');
  const bCerrar = btn(icono('x', { tam: 18 }), t('Cerrar la transmisión'), () => poner_modo('cerrada'), 'ev-ok-min');
  const titulo = el('span.ev-titulo');
  const asa = el('div.ev-asa', { tabindex: 0, role: 'group', 'aria-label': t('Mover la ventana de la transmisión (flechas del teclado)'), onpointerdown: arrastrar, onkeydown: tecladoMover, ondblclick: e => { if (!e.target.closest('button')) poner_modo(est.modo === 'max' ? 'flotante' : 'max'); } },
    [el('span.ev-punto', { 'aria-hidden': 'true' }), titulo]);
  const barra = el('div.ev-barra', {}, [asa, el('div.ev-botones', {}, [bSonido, bSenal, bFlotar, bMin, bMax, bCerrar])]);
  const medio = el('div.ev-medio');
  const panel = el('div.ev-panel', { hidden: true });
  const grip = el('div.ev-grip', { tabindex: 0, role: 'separator', 'aria-label': t('Cambiar el tamaño de la ventana (flechas del teclado)'), onpointerdown: redimensionar, onkeydown: tecladoTamano });
  const nodo = el('section.ev-win', { 'aria-label': t('Transmisión en vivo') }, [barra, el('div.ev-cuerpo', {}, [medio, panel]), grip]);
  const abrir = el('button.ev-abrir', { type: 'button', onclick: () => { poner_modo(est.antes && est.antes !== 'cerrada' && est.antes !== 'min' ? est.antes : 'flotante'); if (!fuente()) { panelAbierto = true; pintar(); } } }, [icono('en-vivo', { tam: 20 }), el('span', { text: t('Transmisión') })]);
  const resp = () => { reajustar(); aplicar(); };
  addEventListener('resize', resp);
  anfitrion.append(nodo, abrir);

  /* ---------- Geometría ---------- */
  const vw = () => document.documentElement.clientWidth || innerWidth, vh = () => innerHeight;
  function porDefecto() {
    est.w = Math.round(entre(vw() * (vw() < vh() ? .6 : .3), MIN_W, 560)); est.h = Math.round(est.w / RATIO) + BARRA;
    est.x = vw() - est.w - M; est.y = vh() - est.h - M;
  }
  function reajustar() { // dentro de la pantalla siempre
    if (est.x === null || !est.w) porDefecto();
    est.w = entre(est.w, MIN_W, vw() - 2 * M);
    est.h = est.libre ? entre(est.h, MIN_W / RATIO + BARRA, vh() - 2 * M) : Math.round(est.w / RATIO) + BARRA;
    if (est.h > vh() - 2 * M) { est.h = vh() - 2 * M; est.w = Math.round((est.h - BARRA) * RATIO); }
    est.x = entre(est.x, 0, vw() - est.w); est.y = entre(est.y, 0, vh() - est.h);
  }
  function aplicar() {
    const s = nodo.style;
    nodo.dataset.modo = est.modo;
    if (est.modo === 'flotante') { s.left = `${est.x}px`; s.top = `${est.y}px`; s.width = `${est.w}px`; s.height = `${est.h}px`; } else { s.left = s.top = s.width = s.height = ''; }
    const dock = est.modo === 'dock';
    anfitrion.classList.toggle('ev-con-dock', dock);
    nodo.classList.toggle('ev-izq', est.x !== null && est.x + est.w / 2 < vw() / 2);
    abrir.hidden = est.modo !== 'cerrada';
    nodo.hidden = est.modo === 'cerrada';
  }
  const guardar = () => escribir(clave, est);

  function poner_modo(m) {
    if (m === 'min' && est.modo !== 'min') est.antes = est.modo;
    else if (m !== 'min' && m !== 'cerrada') est.antes = m;
    est.modo = m; if (m === 'cerrada') panelAbierto = false;
    firmaMedia = m === 'cerrada' ? '' : firmaMedia;
    guardar(); pintar();
  }

  /* ---------- Arrastrar (ratón, lápiz y táctil) con imán a las esquinas ---------- */
  function arrastrar(e) {
    if (e.button > 0 || e.target.closest('button') || est.modo !== 'flotante') return;
    e.preventDefault(); asa.setPointerCapture(e.pointerId);
    const dx = e.clientX - est.x, dy = e.clientY - est.y;
    nodo.classList.remove('ev-iman'); nodo.classList.add('ev-mov');
    const mover = ev => { est.x = entre(ev.clientX - dx, 0, vw() - est.w); est.y = entre(ev.clientY - dy, 0, vh() - est.h); aplicar(); };
    const fin = () => { asa.removeEventListener('pointermove', mover); asa.removeEventListener('pointerup', fin); asa.removeEventListener('pointercancel', fin); nodo.classList.remove('ev-mov'); imantar(); };
    asa.addEventListener('pointermove', mover); asa.addEventListener('pointerup', fin); asa.addEventListener('pointercancel', fin);
  }
  function imantar() {
    nodo.classList.add('ev-iman');
    est.x = est.x + est.w / 2 < vw() / 2 ? M : vw() - est.w - M;
    est.y = est.y + est.h / 2 < vh() / 2 ? M : vh() - est.h - M;
    reajustar(); aplicar(); guardar();
  }
  function tecladoMover(e) {
    const paso = e.shiftKey ? 64 : 16, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || est.modo !== 'flotante') return;
    e.preventDefault(); nodo.classList.remove('ev-iman');
    est.x = entre(est.x + d[0] * paso, 0, vw() - est.w); est.y = entre(est.y + d[1] * paso, 0, vh() - est.h); aplicar(); guardar();
  }

  /* ---------- Redimensionar (asa de la esquina inferior derecha) ---------- */
  function redimensionar(e) {
    if (e.button > 0 || est.modo !== 'flotante') return;
    e.preventDefault(); e.stopPropagation(); grip.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY, w0 = est.w, h0 = est.h;
    nodo.classList.remove('ev-iman'); nodo.classList.add('ev-mov');
    const mover = ev => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (est.libre) { est.w = entre(w0 + dx, MIN_W, vw() - est.x); est.h = entre(h0 + dy, MIN_W / RATIO + BARRA, vh() - est.y); }
      else { const w = Math.max(w0 + dx, w0 + dy * RATIO); est.w = entre(w, MIN_W, Math.min(vw() - est.x, (vh() - est.y - BARRA) * RATIO)); est.h = Math.round(est.w / RATIO) + BARRA; }
      aplicar();
    };
    const fin = () => { grip.removeEventListener('pointermove', mover); grip.removeEventListener('pointerup', fin); grip.removeEventListener('pointercancel', fin); nodo.classList.remove('ev-mov'); reajustar(); aplicar(); guardar(); };
    grip.addEventListener('pointermove', mover); grip.addEventListener('pointerup', fin); grip.addEventListener('pointercancel', fin);
  }
  function tecladoTamano(e) {
    const paso = e.shiftKey ? 64 : 16, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || est.modo !== 'flotante') return;
    e.preventDefault(); nodo.classList.remove('ev-iman');
    if (est.libre) { est.w = entre(est.w + d[0] * paso, MIN_W, vw() - est.x); est.h = entre(est.h + d[1] * paso, MIN_W / RATIO + BARRA, vh() - est.y); }
    else { est.w = entre(est.w + (d[0] + d[1]) * paso, MIN_W, Math.min(vw() - est.x, (vh() - est.y - BARRA) * RATIO)); est.h = Math.round(est.w / RATIO) + BARRA; }
    aplicar(); guardar();
  }

  /* ---------- Señal ---------- */
  const fuente = () => (est.fuente === 'camara' ? { tipo: 'camara' } : est.fuente === 'url' && est.url ? { tipo: 'url', enlace: est.url } : enlaceMeet ? { tipo: 'meet', enlace: enlaceMeet } : null);
  const hls = () => !!document.createElement('video').canPlayType('application/vnd.apple.mpegurl');
  const apagarCamara = () => { flujo?.getTracks().forEach(p => p.stop()); flujo = null; };

  async function abrirCamara(id = est.camId) {
    apagarCamara();
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id } } : true, audio: false });
      camaras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      est.camId = flujo.getVideoTracks()[0]?.getSettings?.().deviceId || id || ''; aviso = '';
    } catch (e) { aviso = t('No se pudo abrir la cámara: {motivo}', { motivo: e?.name === 'NotAllowedError' ? t('permiso denegado') : e?.message || e?.name || '' }); flujo = null; }
    if (destruida) { apagarCamara(); return; }
    firmaMedia = flujo ? '' : 'cam-fallo'; guardar(); pintar(); // en fallo no reintenta solo (evita un bucle de permisos)
  }

  function mensaje(txt) { return el('p.ev-msg', { role: 'status', text: txt }); }
  /** Describe el medio sin crearlo: `crear()` solo se llama si la firma cambió (evita recargar el vídeo cada segundo). */
  function construirMedio() {
    const f = fuente();
    if (!f) return { firma: 'nada', crear: () => mensaje(t('Sin señal. Pega un enlace en «Cambiar señal».')), texto: '' };
    if (f.tipo === 'camara') {
      if (!flujo) { if (!firmaMedia.startsWith('cam')) abrirCamara(); return { firma: 'cam-espera', crear: () => mensaje(aviso || t('Abriendo la cámara…')), texto: t('Cámara de este equipo') }; }
      return { firma: `cam|${est.camId}`, texto: t('Cámara de este equipo'), crear: () => { const v = el('video.ev-media', { autoplay: true, muted: true, playsinline: true, 'aria-label': t('Cámara de este equipo') }); v.muted = true; v.srcObject = flujo; v.play?.().catch(() => {}); return v; } };
    }
    const r = resolverEnvivo(f.enlace, { host: location.hostname, mudo: est.mudo, hls: hls() });
    if (!r.ok) return { firma: `err|${f.enlace}`, crear: () => mensaje(t(r.motivo)), texto: '' };
    aviso = r.aviso ? t(r.aviso) : '';
    if (r.tipo === 'video') return { firma: `v|${r.src}`, texto: r.proveedor, crear: () => { const v = el('video.ev-media', { src: r.src, autoplay: true, playsinline: true, controls: true, 'aria-label': t('Transmisión en vivo') }); v.muted = est.mudo; v.play?.().catch(() => {}); return v; } };
    return { firma: `i|${r.src}`, texto: r.proveedor, crear: () => el('iframe.ev-media', { src: r.src, title: t('Transmisión en vivo'), allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox' }) };
  }

  function pintarPanel() {
    panel.hidden = !panelAbierto;
    if (!panelAbierto) { panel.replaceChildren(); return; }
    const f = fuente(), campo = el('input', { type: 'url', inputmode: 'url', placeholder: 'https://www.youtube.com/watch?v=…', value: est.fuente === 'url' ? est.url : '', 'aria-label': t('Enlace de la transmisión') });
    const usar = () => {
      const r = resolverEnvivo(campo.value, { host: location.hostname, hls: hls() });
      if (!r.ok) { err.textContent = t(r.motivo); return; }
      Object.assign(est, { fuente: 'url', url: campo.value.trim() }); apagarCamara(); panelAbierto = false; firmaMedia = ''; guardar(); pintar();
    };
    const err = el('p.ev-error', { role: 'alert' });
    campo.addEventListener('keydown', e => { if (e.key === 'Enter') usar(); });
    panel.replaceChildren(
      el('label.ev-etiqueta', {}, [t('Cambiar señal (solo en este dispositivo)'), campo]), err,
      el('div.ev-fila', {}, [
        el('button.ev-accion.primaria', { type: 'button', text: t('Usar este enlace'), onclick: usar }),
        el('button.ev-accion', { type: 'button', text: t('Cámara de este equipo'), onclick: () => { est.fuente = 'camara'; panelAbierto = false; firmaMedia = ''; guardar(); pintar(); } }),
        enlaceMeet && est.fuente !== 'meet' ? el('button.ev-accion', { type: 'button', text: t('Volver al enlace del meet'), onclick: () => { est.fuente = 'meet'; apagarCamara(); panelAbierto = false; firmaMedia = ''; guardar(); pintar(); } }) : null,
      ]),
      est.fuente === 'camara' && camaras.length > 1 ? el('select', { 'aria-label': t('Cámara'), onchange: e => { est.camId = e.target.value; abrirCamara(est.camId); } }, camaras.map((c, i) => el('option', { value: c.deviceId, text: c.label || `${t('Cámara')} ${i + 1}`, selected: c.deviceId === est.camId }))) : null,
      el('label.ev-check', {}, [el('input', { type: 'checkbox', checked: est.libre || null, onchange: e => { est.libre = e.target.checked; reajustar(); aplicar(); guardar(); } }), t('Proporción libre al redimensionar')]),
      aviso ? el('p.ev-aviso', { text: aviso }) : null,
      f?.enlace ? el('a.ev-externo', { href: f.enlace, target: '_blank', rel: 'noopener noreferrer', text: t('Abrir en otra pestaña') }) : null,
    );
    campo.focus({ preventScroll: true });
  }

  function pintar() {
    if (destruida) return;
    reajustar(); aplicar();
    if (est.modo === 'cerrada') { medio.replaceChildren(); firmaMedia = ''; apagarCamara(); return; }
    const m = construirMedio();
    if (m.firma !== firmaMedia) { firmaMedia = m.firma; medio.replaceChildren(m.crear()); }
    else if (medio.firstChild?.tagName === 'VIDEO' && est.fuente !== 'camara') medio.firstChild.muted = est.mudo; // un vídeo directo solo cambia de volumen
    titulo.textContent = m.texto ? `${t('En vivo')} · ${m.texto}` : t('Transmisión en vivo');
    const sonido = est.fuente === 'camara' ? null : est.mudo;
    bSonido.hidden = sonido === null;
    const set = (b, k, et) => { b.replaceChildren(glifo(k)); b.setAttribute('aria-label', et); b.title = et; };
    set(bSonido, est.mudo ? 'mudo' : 'sonido', est.mudo ? t('Activar el sonido') : t('Silenciar'));
    set(bFlotar, est.modo === 'dock' ? 'flotar' : 'acoplar', est.modo === 'dock' ? t('Volver a flotante') : t('Acoplar abajo'));
    set(bMax, est.modo === 'max' ? 'restaurar' : 'maximizar', est.modo === 'max' ? t('Restaurar tamaño') : t('Pantalla completa de la zona'));
    const ariaMin = est.modo === 'min' ? t('Restaurar la ventana') : t('Minimizar a una pastilla');
    bMin.setAttribute('aria-label', ariaMin); bMin.title = ariaMin;
    pintarPanel();
  }

  /* ---------- API ---------- */
  if (!est.modo) est.modo = 'cerrada'; // sin enlace guardado ni del meet: pastilla discreta hasta que haya señal
  const api = {
    /** Enlace del meet (puede cambiar en vivo). La primera vez que hay enlace y no hay modo guardado, la ventana se abre. */
    poner(enlace) {
      const nuevo = typeof enlace === 'string' ? enlace.trim() : '';
      if (nuevo === enlaceMeet && firmaMedia) return;
      const primera = !enlaceMeet && !!nuevo; enlaceMeet = nuevo;
      if (primera && !leerModoGuardado(clave)) { est.modo = 'flotante'; est.antes = 'flotante'; }
      pintar();
    },
    destruir() { destruida = true; removeEventListener('resize', resp); apagarCamara(); anfitrion.classList.remove('ev-con-dock'); nodo.remove(); abrir.remove(); },
  };
  pintar();
  return api;
}

const leerModoGuardado = clave => { try { return !!JSON.parse(localStorage.getItem(`openmeets.envivo.${clave}`) || '{}').modo; } catch { return false; } };
