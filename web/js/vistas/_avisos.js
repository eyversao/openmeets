/* Seguir atletas y «me gusta» (exigen sesión de Google en la versión en línea) y recordatorios con sonido, aviso en pantalla y notificación del sistema.
   Solo funciona con la página abierta (canal en vivo); push con el navegador cerrado necesitaría VAPID y no está hecho. Datos: nube/fans.js. */
import { el } from '../util.js';
import { t } from '../i18n.js';
import { boton, campo, interruptor, toast, modal } from '../ui.js';
import { qrTrazo } from '../nucleo/qr.js';
import { vistaSeguido, avisosSeguido, configAvisos, parseFaltan } from '../nucleo/seguidores.js';
import * as sonidos from '../nucleo/sonidos.js';
import * as fans from '../nube/fans.js';

const { est } = fans;
const CFG = 'openmeets.avisos-cfg', PREF_SONIDO = 'openmeets.avisos-sonido';
const almacen = () => { try { return globalThis.localStorage; } catch { return null; } };
export const leerCfg = () => { try { return configAvisos(JSON.parse(almacen()?.getItem(CFG) || 'null')); } catch { return configAvisos(null); } };
const guardarCfg = c => { try { almacen()?.setItem(CFG, JSON.stringify(configAvisos(c))); } catch { /* sin almacenamiento */ } };
const hayAvisos = () => typeof Notification !== 'undefined';

/* El audio solo suena tras un gesto (política de autoplay): botón del panel, o el clic en «Seguir». Se recuerda la preferencia, no el permiso. */
let sonidoOn = false;
export const sonidoActivo = () => sonidoOn;
export function activarSonido() {
  sonidoOn = sonidos.desbloquear();
  try { almacen()?.setItem(PREF_SONIDO, sonidoOn ? '1' : '0'); } catch { /* sin almacenamiento */ }
  return sonidoOn;
}
if (typeof document !== 'undefined' && almacen()?.getItem(PREF_SONIDO) === '1') document.addEventListener('pointerdown', () => { sonidoOn = sonidos.desbloquear(); }, { once: true });

export const siguiendo = meetId => fans.seguidosDe(meetId);
/** Detecta la nube y carga seguidos, «me gusta» y contadores del meet. Llamar al abrir la vista (no lanza). */
export const prepararFans = meetId => fans.iniciar(meetId);

/** Ventana con el enlace en línea y su QR para escanearlo con el móvil. */
function abrirEnLinea(url) {
  const q = qrTrazo(url);
  const svg = el('svg', { viewBox: `0 0 ${q.tam} ${q.tam}`, role: 'img', 'aria-label': t('Código QR del enlace en línea'), 'shape-rendering': 'crispEdges', style: 'width:220px;max-width:100%;display:block;margin:0 auto' }, [el('rect', { width: q.tam, height: q.tam, fill: '#fff' }), el('path', { d: q.d, fill: '#000' })]);
  modal({ titulo: t('Abrir en línea'), descripcion: t('Escanea el código con el móvil para abrir este meet en línea e iniciar sesión.'), contenido: el('div', {}, [svg, el('p.pequeno.suave', { style: 'text-align:center;word-break:break-all', text: url })]),
    acciones: [{ texto: t('Abrir en línea'), variante: 'primario', onclick: () => { window.open(url, '_blank', 'noopener'); } }] });
}

/** ¿Hay sesión? En local explica por qué hace falta la versión en línea; en la nube abre Google (desde un clic). */
export async function conSesion(meetId) {
  if (est.nube === null) await fans.iniciar(meetId);
  if (est.usuario) return true;
  if (!est.nube) {
    const url = await fans.enlaceEnLinea(meetId);
    toast(t('Seguir a un atleta y dar me gusta requieren iniciar sesión en la versión en línea de este meet.'), { tipo: 'info', ms: 9000, accion: url ? { texto: t('Abrir en línea'), onclick: () => abrirEnLinea(url) } : null });
    return false;
  }
  try { return !!(await fans.entrar(meetId)); } catch (e) { toast(e?.message || t('No se pudo entrar. Vuelve a intentarlo.'), { tipo: 'error' }); return false; }
}

/** Pide el permiso (solo desde un clic). */
export async function pedirPermiso() {
  if (!hayAvisos()) { toast(t('Este navegador no permite avisos. Verás todo en la pantalla.'), { tipo: 'info' }); return false; }
  const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (p !== 'granted') toast(t('Los avisos están bloqueados en el navegador. Actívalos en los ajustes del sitio.'), { tipo: 'info' });
  return p === 'granted';
}

async function mostrar(titulo, cuerpo, url) {
  if (!hayAvisos() || Notification.permission !== 'granted') return;
  const op = { body: cuerpo, tag: `om-${cuerpo}`, data: { url } };
  try { (await navigator.serviceWorker.ready).showNotification(titulo, op); } catch { try { new Notification(titulo, op); } catch { /* sin avisos */ } }
}

/* Con varios avisos a la vez (varios atletas) suena solo el más importante. */
const PRIORIDAD = ['tarima', 'nulo', 'valido', 'faltan'];
let pendiente = null;
function sonar(sonido, n) {
  if (!sonido || !sonidoOn) return;
  if (!pendiente) setTimeout(() => { const p = pendiente; pendiente = null; sonidos.avisar(p.sonido, p.n); }, 150);
  if (!pendiente || PRIORIDAD.indexOf(sonido) < PRIORIDAD.indexOf(pendiente.sonido)) pendiente = { sonido, n };
}

/** Recuerda el estado de cada atleta seguido y avisa de lo que cambia (sonido, aviso en la página y notificación). */
export function vigilante() {
  const previos = new Map();
  /** `vista` es la forma de seguidores.js; `clave` distingue al atleta. */
  const revisar = (clave, vista, titulo, url) => {
    const { estado, avisos } = avisosSeguido(previos.get(clave), vista, leerCfg());
    previos.set(clave, estado);
    for (const a of avisos) {
      const texto = t(a.texto, a.datos);
      toast(texto, { tipo: a.clave === 'resultado' && a.sonido === 'nulo' ? 'info' : 'ok', ms: 9000 });
      mostrar(titulo, texto, url);
      sonar(a.sonido, a.datos.n);
    }
  };
  return {
    revisar,
    /** Atletas seguidos de un meet de OpenMeets. */
    revisarMeet(meet) {
      for (const aid of siguiendo(meet.id)) {
        const a = (meet.atletas || []).find(x => x.id === aid);
        if (a) revisar(aid, vistaSeguido(meet, a), meet.nombre, `/meets/${encodeURIComponent(meet.id)}`);
      }
    },
  };
}

/** Botón «Seguir a este atleta» / «Dejar de seguir». Exige sesión. */
export function botonSeguir(meetId, aid, { alCambiar, tam = 'chico' } = {}) {
  const ya = siguiendo(meetId).has(aid);
  return boton({
    texto: ya ? t('Siguiendo · dejar de seguir') : t('Seguir a este atleta'), icono: ya ? 'check' : 'en-vivo', variante: ya ? 'primario' : 'secundario', tam,
    onclick: async e => {
      const b = e.currentTarget; b.cargando(true);
      try {
        sonidos.desbloquear(); // el clic es el gesto que el navegador exige para el audio
        if (!(await conSesion(meetId))) { alCambiar?.(false); return; }
        const ahora = await fans.alternarSeguir(meetId, aid);
        if (ahora && almacen()?.getItem(PREF_SONIDO) !== '0') activarSonido();
        alCambiar?.(ahora);
        if (ahora) { await pedirPermiso(); toast(t('Te avisaremos mientras esta página esté abierta. Elige cuándo en «Avisos de tus atletas».'), { tipo: 'ok' }); }
      } catch (err) { toast(err?.message || t('No se pudo guardar. Vuelve a intentarlo.'), { tipo: 'error' }); } finally { b.cargando(false); }
    },
  });
}

/** Corazón con contador. Dar me gusta exige sesión. */
export function botonMeGusta(meetId, aid, { alCambiar, tam = 'chico' } = {}) {
  const ya = fans.likesDe(meetId).has(aid), n = fans.conteoDe(meetId, aid);
  return boton({
    texto: `${ya ? '♥' : '♡'} ${n}`, variante: ya ? 'primario' : 'secundario', tam, etiqueta: `${ya ? t('Quitar me gusta') : t('Me gusta')} (${n})`, 'aria-pressed': ya ? 'true' : 'false',
    onclick: async e => {
      const b = e.currentTarget; b.cargando(true);
      try {
        if (!(await conSesion(meetId))) { alCambiar?.(false); return; }
        alCambiar?.(await fans.alternarLike(meetId, aid));
      } catch (err) { toast(err?.code === 'permission-denied' ? t('No se pudo registrar tu me gusta. Vuelve a intentarlo.') : err?.message || t('No se pudo guardar. Vuelve a intentarlo.'), { tipo: 'error' }); } finally { b.cargando(false); }
    },
  });
}

/** Panel «Avisos de tus atletas»: cuándo avisar y sonido. Solo con sesión (null si no la hay). */
export function panelAvisos({ alCambiar } = {}) {
  if (!est.usuario) return null;
  const cfg = leerCfg();
  const sonido = boton({ texto: t('Activar avisos con sonido'), icono: 'en-vivo', tam: 'chico', onclick: () => {
    if (!activarSonido()) { toast(t('Este navegador no permite audio. Verás los avisos en la pantalla.'), { tipo: 'info' }); return; }
    sonidos.avisar('tarima'); pintarSonido();
  } });
  const pintarSonido = () => { sonido.querySelector('.boton-texto').textContent = sonidoOn ? t('Avisos con sonido activados') : t('Activar avisos con sonido'); sonido.className = `boton boton-${sonidoOn ? 'primario' : 'secundario'} boton-chico`; };
  pintarSonido();

  const grabarFaltan = () => {
    const l = swF.valor() ? parseFaltan(nums.valor()) : [];
    nums.ponerError(swF.valor() && !l.length ? t('Escribe al menos un número entre 1 y 20, por ejemplo 3, 1.') : '');
    if (l.length) nums.poner(l.join(', '));
    guardarCfg({ ...leerCfg(), faltan: l });
  };
  const swF = interruptor({ etiqueta: t('Faltan N intentos'), ayuda: t('Un aviso al acercarse su turno.'), valor: cfg.faltan.length > 0, onChange: grabarFaltan });
  const nums = campo({ etiqueta: t('Avisar cuando falten (intentos)'), valor: (cfg.faltan.length ? cfg.faltan : [3, 1]).join(', '), ayuda: t('Números separados por comas.'), onChange: grabarFaltan });
  const swT = interruptor({ etiqueta: t('Está en tarima'), ayuda: t('Cuando la mesa lo llama: es el momento de mirarlo.'), valor: cfg.tarima, onChange: v => guardarCfg({ ...leerCfg(), tarima: v }) });
  const swR = interruptor({ etiqueta: t('Resultado'), ayuda: t('Válido, nulo y récord de cada intento.'), valor: cfg.resultado, onChange: v => guardarCfg({ ...leerCfg(), resultado: v }) });
  const probar = (texto, tipo) => boton({ texto, variante: 'fantasma', tam: 'chico', onclick: () => { if (!sonidoOn && !activarSonido()) return; sonidos.avisar(tipo, tipo === 'faltan' ? 1 : 3); pintarSonido(); } });
  const notif = boton({ texto: t('Activar avisos del sistema'), variante: 'secundario', tam: 'chico', onclick: async () => { await pedirPermiso(); pintarNotif(); } });
  const pintarNotif = () => { notif.querySelector('.boton-texto').textContent = hayAvisos() && Notification.permission === 'granted' ? t('Avisos del sistema activados') : t('Activar avisos del sistema'); };
  pintarNotif();
  const salirBtn = boton({ texto: t('Cerrar sesión'), variante: 'fantasma', tam: 'chico', onclick: async () => { await fans.salir(); alCambiar?.(); } });

  return el('section.panel.apilar', { 'aria-label': t('Avisos de tus atletas') }, [
    el('h2.pub-seccion-titulo', {}, [el('span', { text: t('Avisos de tus atletas') })]),
    el('p.pequeno.suave', { text: t('Suenan y se muestran en la pantalla mientras esta página esté abierta, aunque esté en segundo plano. Con el navegador cerrado no hay avisos.') }),
    el('div.fila', {}, [sonido, notif]),
    swF, nums, swT, swR,
    el('div.fila', {}, [el('span.pequeno.suave', { text: t('Probar:') }), probar(t('Faltan pocos'), 'faltan'), probar(t('En tarima'), 'tarima'), probar(t('Válido'), 'valido'), probar(t('Nulo'), 'nulo')]),
    el('div.fila', {}, [el('span.pequeno.suave', { text: `${t('Sesión')}: ${est.usuario.nombre || est.usuario.email}` }), salirBtn]),
  ]);
}
