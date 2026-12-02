/* ============================================================
   OPENMEETS — Cámara de repetición  (/meets/:id/camara?t=<plataforma>)
   Un teléfono (o PC) apuntando a la tarima. Graba con un búfer circular (dos grabadoras escalonadas que se renuevan solas) y,
   cuando llega la decisión de los jueces por el canal en vivo, guarda el clip del intento (desde «Barra cargada» o los últimos
   ~20 s) y lo sube al servidor. El HUD lo reproduce tras la decisión y la ficha pública del atleta enlaza «Ver repetición».
   Sin audio. Hace falta https o localhost para que el navegador deje usar la cámara.
   ============================================================ */

import { el } from '../util.js';
import { t } from '../i18n.js';
import { boton, campo, segmentado, errorEstado } from '../ui.js';
import { api } from '../api.js';
import { detectarNube } from '../nube/modo.js';
import { conectarTarima } from './pantalla.js';
import { vistaTarima } from './pantalla-datos.js';
import { VIDA_MS, DESFASE_MS, elegirGrabadora, claveRepeticion, subirRepeticion } from '../nucleo/repeticion.js';

const TIPOS = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
const ESPERAS = [0, 3000, 8000, 20000]; // reintentos de subida
const pausa = ms => new Promise(r => setTimeout(r, ms));
const clave = id => `openmeets.camara.${id}`;
const leerCodigo = id => { try { return sessionStorage.getItem(clave(id)) || ''; } catch { return ''; } };
const guardarCodigo = (id, v) => { try { sessionStorage.setItem(clave(id), v); } catch { /* sin almacenamiento */ } };

export default async function (ctx) {
  const { id } = ctx.params;
  const q = new URLSearchParams(ctx.consulta || '');
  ctx.app.titulo(t('Cámara de repetición'));
  ctx.app.estilos('camara');
  const raiz = ctx.raiz;
  raiz.classList.add('cam');

  if (await detectarNube()) { raiz.replaceChildren(errorEstado({ titulo: t('La repetición necesita el servidor local'), texto: t('Los clips se guardan en el equipo de la mesa. En la versión en la nube no están disponibles.') })); return; }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { raiz.replaceChildren(errorEstado({ titulo: t('Este navegador no puede grabar'), texto: t('Abre este enlace en Chrome o Safari actualizados. Para usar la cámara hace falta https o abrir desde el mismo equipo (localhost).') })); return; }
  const info = await api.info().catch(() => ({}));

  let stream = null, mime = '', facing = 'environment', slots = [], tarima = null, tic = 0, escalon = 0, wake = null, activa = false;
  let inicio = { turno: '', t: NaN }, guardado = '';
  const clips = []; // { texto, estado }

  const video = el('video.cam-video', { muted: true, playsinline: true, autoplay: true, 'aria-label': t('Vista previa de la cámara') });
  const estado = el('p.cam-estado', { role: 'status', 'aria-live': 'polite', text: t('La cámara está apagada.') });
  const lista = el('ul.cam-clips', { 'aria-label': t('Últimos clips') });
  const cCodigo = campo({ etiqueta: t('Código de jueces'), valor: q.get('c') || leerCodigo(id), placeholder: '123456', modo: 'numeric', maxlength: 20, ayuda: t('Hace falta si este equipo no es el del organizador. Es el mismo de los teléfonos de los jueces.'), onChange: v => guardarCodigo(id, v.trim()) });
  if (q.get('c')) guardarCodigo(id, q.get('c'));
  const segCam = segmentado({ etiqueta: t('Cámara'), valor: facing, opciones: [{ valor: 'environment', texto: t('Trasera') }, { valor: 'user', texto: t('Frontal') }], onChange: v => { facing = v; if (activa) { apagar(); encender(); } } });
  const bEncender = boton({ texto: t('Encender la cámara'), variante: 'primario', ancho: true, onclick: () => encender() });
  const bApagar = boton({ texto: t('Apagar'), variante: 'secundario', hidden: true, onclick: () => apagar() });

  const pintarClips = () => lista.replaceChildren(...(clips.length ? clips.slice(0, 6).map(c => el('li', { class: c.estado }, [el('span', { text: c.texto }), el('b', { text: c.estado === 'ok' ? t('Subido') : c.estado === 'mal' ? t('No se pudo subir') : t('Subiendo…') })])) : [el('li.suave', { text: t('Aún no hay clips. Aparecen aquí al llegar la decisión de cada intento.') })]));
  const aviso = texto => { estado.textContent = texto; };

  /* ---------- búfer circular: dos grabadoras escalonadas ---------- */
  function abrir(i) {
    const previa = slots[i];
    if (previa) { previa.rec.ondataavailable = null; try { if (previa.rec.state !== 'inactive') previa.rec.stop(); } catch { /* ya parada */ } }
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 1_500_000 });
    const s = { rec, t0: Date.now(), trozos: [], pedido: null };
    rec.ondataavailable = e => { if (e.data?.size) s.trozos.push(e.data); s.pedido?.(); };
    rec.start(); // sin timeslice: la primera entrega (requestData) trae el archivo completo desde el principio de esta grabadora
    slots[i] = s;
  }
  const capturar = s => new Promise(ok => {
    s.pedido = () => ok(new Blob(s.trozos, { type: (mime || 'video/webm').split(';')[0] }));
    try { s.rec.requestData(); } catch { ok(null); }
    setTimeout(() => ok(null), 4000);
  });

  async function encender() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: false });
    } catch { aviso(t('No se pudo abrir la cámara. Concede el permiso en el navegador y vuelve a intentarlo.')); return; }
    mime = TIPOS.find(x => MediaRecorder.isTypeSupported?.(x)) || '';
    video.srcObject = stream; video.play?.().catch(() => {});
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (activa) { apagar(); aviso(t('La cámara se cortó. Vuelve a encenderla.')); } });
    activa = true; bEncender.hidden = true; bApagar.hidden = false;
    slots = []; abrir(0);
    escalon = setTimeout(() => { if (activa) abrir(1); }, DESFASE_MS);
    clearInterval(tic);
    tic = setInterval(() => { slots.forEach((s, i) => { if (s && Date.now() - s.t0 >= VIDA_MS) abrir(i); }); revisar(); }, 1000);
    try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; }
    aviso(t('Grabando. Deja esta pantalla abierta: el clip de cada intento se guarda solo cuando los jueces deciden.'));
    revisar();
  }
  function apagar() {
    activa = false; clearInterval(tic); clearTimeout(escalon);
    slots.forEach(s => { if (s) { s.rec.ondataavailable = null; try { if (s.rec.state !== 'inactive') s.rec.stop(); } catch { /* ya parada */ } } });
    slots = [];
    stream?.getTracks().forEach(p => p.stop()); stream = null; video.srcObject = null;
    wake?.release?.().catch(() => {}); wake = null;
    bEncender.hidden = false; bApagar.hidden = true;
    aviso(t('La cámara está apagada.'));
  }

  /* ---------- decisión → clip → subida ---------- */
  function revisar() {
    if (!activa || !tarima?.s.meet) return;
    const vt = vistaTarima(tarima.s.meet, tarima.vivo());
    if (!vt.hayAtleta || !vt.turno) return;
    if (vt.estado !== 'decision' && vt.turno !== inicio.turno) inicio = { turno: vt.turno, t: Date.now() }; // «Barra cargada»: el atleta pasa a tarima
    if (vt.estado === 'decision' && vt.turno !== guardado) {
      guardado = vt.turno;
      const desde = inicio.turno === vt.turno ? inicio.t : NaN;
      setTimeout(() => guardarClip(vt, desde), 1500); // un momento más: que entren las luces en el clip
    }
  }
  async function guardarClip(vt, desde) {
    const [aid, lev, n] = String(vt.turno).split('_');
    const k = claveRepeticion(aid, lev, n);
    const i = elegirGrabadora(slots.map(s => s?.t0 ?? Infinity), desde, Date.now());
    if (!k || i < 0 || !slots[i]) return;
    const item = { texto: `${vt.nombre} · ${vt.levNombre} ${vt.intento}`, estado: 'sube' };
    clips.unshift(item); pintarClips();
    const blob = await capturar(slots[i]);
    abrir(i); // la usada se renueva: el próximo clip sale de una grabadora limpia
    if (!blob || blob.size < 1000) { item.estado = 'mal'; pintarClips(); return; }
    for (const espera of ESPERAS) {
      await pausa(espera);
      const r = await subirRepeticion(id, k, blob, { codigo: cCodigo.valor().trim() });
      if (r.ok) { item.estado = 'ok'; pintarClips(); return; }
      if (r.estado === 403) { aviso(t('El servidor no aceptó el clip: escribe el código de jueces o entra como organizador.')); break; }
      if (r.estado === 413 || r.estado === 415 || r.estado === 400) break; // reintentar no lo arregla
    }
    item.estado = 'mal'; pintarClips();
  }

  tarima = conectarTarima(id, { plataforma: q.get('t') || '', alCambio: revisar });
  const visible = () => { if (document.visibilityState === 'visible' && activa && !wake) navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {}); };
  document.addEventListener('visibilitychange', visible);

  raiz.replaceChildren(el('main.cam-pagina', {}, [
    el('header', {}, [el('h1', { text: t('Cámara de repetición') }), el('p.suave', { text: t('Apunta a la tarima y deja el teléfono quieto, con la pantalla encendida. Graba solo, sin audio.') })]),
    video, estado,
    el('div.apilar', {}, [segCam, info.organizador ? null : cCodigo, el('div.fila', {}, [bEncender, bApagar])]),
    el('h2', { text: t('Últimos clips') }), lista,
  ]));
  pintarClips();
  ctx.alSalir(() => { apagar(); tarima.cerrar(); document.removeEventListener('visibilitychange', visible); });
}
