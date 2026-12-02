/* ============================================================
   OPENMEETS — HUD para transmisión  (/meets/:id/hud?t=<plataforma>&pos=abajo|arriba&escala=1&sonido=1&quieto=1&v=2)
   Fondo transparente para una fuente de navegador de OBS: franja con atleta, intento, peso,
   luces y reloj, y las escenas que manda la regie (siguientes, clasificación, podio, récord, pausa, patrocinadores).
   En AUTO sigue el vivo solo; sin atleta ni escena no dibuja nada.
   ============================================================ */

import { el } from '../util.js';
import { t } from '../i18n.js';
import { conectarTarima } from './pantalla.js';
import { vistaTarima, parametrosHud } from './pantalla-datos.js';
import { crearFranjaAtleta, construirEscena, construirPodioPelea, construirResumenFlight, cifras } from './hud-escenas.js';
import { peleaPodio } from '../nucleo/pelea-podio.js';
import { resumenFlight } from '../nucleo/resumen-flight.js';
import { VENTANA_REVELADO } from '../nucleo/luces-estado.js';
import { REGIE_INICIAL, escenaEfectiva, datosEscena, logoActual, cuentaRestante, relojCuenta } from '../nucleo/regie.js';
import * as son from '../nucleo/sonidos.js';
import { listarRepeticiones, urlRepeticion } from '../nucleo/repeticion.js';
import { detectarNube } from '../nube/modo.js';

const ES_VIDEO = /\.(mp4|webm|ogv)(\?|#|$)/i;
/** Ms que la ficha del atleta se queda sobre la franja al llamarlo (primer intento de cada levantamiento). */
const FICHA_MS = 7000, FICHA_CORTA_MS = 5000;
/** Repetición: cuánto se espera a que la cámara suba el clip tras la decisión y lo máximo que se enseña. */
const REP_BUSCA_MS = 40000, REP_MAX_MS = 32000;
/** «Pelea por el podio»: espera tras revelar las luces, lo que tarda el panel en reordenarse y cuánto se queda. */
const PODIO_ESPERA_MS = 1200, PODIO_MUEVE_MS = 900, PODIO_MS = 7000;
/** Resumen del flight: cuánto se queda y cuándo ruedan sus cifras tras entrar. */
const RESUMEN_MS = 10000, RESUMEN_RUEDA_MS = 700;

export default async function (ctx) {
  const { id } = ctx.params;
  const par = parametrosHud(ctx.consulta);
  ctx.app.titulo(t('HUD'));
  const html = document.documentElement;
  html.classList.add('sin-scroll', 'hud-transparente');
  const raiz = ctx.raiz;
  raiz.classList.add('hud-raiz');
  raiz.style.setProperty('--hud-escala', String(par.escala));
  // El movimiento es para el público, no para quien opera el PC: «reducir animaciones» de Windows no lo apaga, solo &quieto=1.
  raiz.classList.toggle('hud-quieto', par.quieto);
  raiz.classList.toggle('hud-v2', par.v2); // &v=2: segunda versión «Noche TV» (hud-v2.css)

  const fa = crearFranjaAtleta(par.pos);
  const cuentaMeet = el('p.om-cuenta-meet'), cuentaNum = el('b.hud-cuenta-num'), cuentaTxt = el('span.lg.cap.om-cuenta-txt', { hidden: true });
  const fondo = el('div.hud-fondo'), capa = el('div.hud-capa'), cuenta = el('div.hud-cuenta', { hidden: true }, [cuentaMeet, el('div.lg.om-placa', {}, [el('span.eti', { text: t('Volvemos en') }), cuentaNum]), cuentaTxt]), trans = el('div.hud-trans'), repeticion = el('div.hud-rep', { hidden: true });
  const sinRed = el('span.hud-sinred', { hidden: true, text: t('Sin conexión') });
  // Lienzo de 1920×1080 (el tamaño de OBS) escalado a la ventana: el CSS del HUD mide en px, igual que las miniaturas de la regie.
  const lienzo = el('div.om-lienzo', {}, [fondo, fa.franja, capa, cuenta, trans, repeticion, sinRed]);
  raiz.replaceChildren(lienzo);
  const escalar = () => {
    const k = Math.min(innerWidth / 1920, innerHeight / 1080);
    lienzo.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px, ${(innerHeight - 1080 * k) / 2}px) scale(${k})`;
  };
  escalar();
  addEventListener('resize', escalar);

  let regie = REGIE_INICIAL, desde = Date.now(), panel = null, firma = '';
  /** Cambia el panel con entrada y salida suaves (CSS); la franja del atleta se oculta aparte. */
  function ponerPanel(escena, d) {
    const f = d ? escena + (escena === 'patro' ? d.logos.indexOf(logoActual(d.logos, d.seg)) : JSON.stringify(d)) : '';
    if (f === firma) return;
    firma = f;
    const viejo = panel; panel = null;
    if (viejo) { viejo.classList.add('sale'); setTimeout(() => viejo.remove(), 600); }
    const nuevo = d && construirEscena(escena, d, par.pos);
    if (nuevo) { panel = nuevo; capa.append(nuevo); requestAnimationFrame(() => requestAnimationFrame(() => nuevo.classList.add('entra'))); }
  }

  /** Fondo de la escena (imagen o vídeo en bucle por URL); con chroma key no hay fondo. */
  let fondoUrl = '';
  function ponerFondo(url) {
    if (url === fondoUrl) return;
    fondoUrl = url;
    fondo.replaceChildren(...(url ? [ES_VIDEO.test(url) ? el('video', { src: url, autoplay: true, muted: true, loop: true, playsinline: true }) : el('img', { src: url, alt: '' })] : []));
    fondo.querySelector('video')?.play?.().catch(() => {});
  }
  /** Clip corto sobre todo al cambiar de escena; se quita al acabar (o a los 5 s). */
  function clip(url) {
    const v = el('video', { src: url, autoplay: true, muted: true, playsinline: true });
    const fin = () => v.remove();
    v.addEventListener('ended', fin); v.addEventListener('error', fin); setTimeout(fin, 5000);
    trans.replaceChildren(v); v.play?.().catch(fin);
  }
  /** Cuenta regresiva a pantalla completa; los últimos 10 s suenan (si se pidió) y al llegar a cero suena el final. */
  let ultimo = -1;
  function pintarCuenta() {
    const rest = cuentaRestante(regie);
    cuenta.hidden = rest === null;
    if (rest === null) { ultimo = -1; return; }
    cuenta.classList.toggle('urge', rest <= 10);
    cuentaMeet.textContent = tarima.s.meet?.nombre || '';
    cifras(cuentaNum, relojCuenta(rest));
    cuentaTxt.textContent = regie.cuenta.texto || ''; cuentaTxt.hidden = !regie.cuenta.texto;
    if (rest !== ultimo && ultimo !== -1 && regie.cuenta.sonido) { if (rest === 0) son.final(); else if (rest <= 10) son.pitido(); }
    ultimo = rest;
  }
  const reloj = setInterval(() => { pintarCuenta(); fa.tic(); }, 250);

  /** Ficha con foto: en cada intento, mientras cargan la barra, unos segundos (la completa en el primero de cada levantamiento); se va al arrancar el reloj. */
  let turnoFicha = null, finFicha = 0, pendiente = 0;
  function revisarFicha(vt, esc) {
    if (esc !== 'atleta' || !vt.hayAtleta) { finFicha = 0; fa.ficha(false); return; }
    if (vt.turno && vt.turno !== turnoFicha) { turnoFicha = vt.turno; finFicha = vt.estado === 'listo' ? Date.now() + (vt.intento === 1 ? FICHA_MS : FICHA_CORTA_MS) : 0; }
    const si = finFicha > Date.now() && vt.estado === 'listo';
    fa.ficha(si);
    clearTimeout(pendiente);
    if (si) pendiente = setTimeout(pintar, finFicha - Date.now() + 50);
  }

  /** Repetición instantánea (interruptor de la regie): tras la decisión busca el clip que subió la cámara y lo enseña como capa del HUD. */
  let repClave = '', repNube = null, repBusca = 0, repFin = 0;
  detectarNube().then(n => { repNube = !!n; });
  function quitarRepeticion() {
    clearTimeout(repBusca); clearTimeout(repFin);
    repeticion.classList.remove('entra');
    setTimeout(() => { if (!repeticion.classList.contains('entra')) { repeticion.hidden = true; repeticion.replaceChildren(); } }, 500);
  }
  function mostrarClip(c, rotulo) {
    const v = el('video', { src: `${urlRepeticion(id, c.clave)}?v=${c.ts}`, autoplay: true, muted: true, playsinline: true });
    v.addEventListener('ended', quitarRepeticion); v.addEventListener('error', quitarRepeticion);
    repeticion.replaceChildren(el('span.hud-rep-eti', { text: t('Repetición') }), v, el('span.hud-rep-quien', { text: rotulo }));
    repeticion.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => repeticion.classList.add('entra')));
    v.play?.().catch(quitarRepeticion);
    clearTimeout(repFin); repFin = setTimeout(quitarRepeticion, REP_MAX_MS);
  }
  async function buscarClip(k, rotulo, hasta) {
    const l = await listarRepeticiones(id);
    if (k !== repClave || !regie.repeticion) return; // llegó otra decisión o se apagó
    const c = l.find(x => x.clave === k);
    if (c) mostrarClip(c, rotulo);
    else if (Date.now() < hasta) repBusca = setTimeout(() => buscarClip(k, rotulo, hasta), 2000);
  }
  function revisarRepeticion(vt) {
    if (!regie.repeticion) { if (!repeticion.hidden) quitarRepeticion(); return; }
    if (repNube !== false || vt.estado !== 'decision' || !vt.turno || vt.turno === repClave) return;
    repClave = vt.turno;
    clearTimeout(repBusca);
    buscarClip(vt.turno, `${vt.nombre} · ${t(vt.levNombre)} ${vt.intento}`, Date.now() + REP_BUSCA_MS);
  }

  /** Pelea por el podio: tras un intento válido que cambia el top 3, panel a la derecha con las filas reordenándose. Otra decisión lo cancela. */
  let podioClave = '', podioNodo = null, podioT = [];
  function quitarPodio() {
    podioT.forEach(clearTimeout); podioT = [];
    const n = podioNodo; podioNodo = null;
    if (n) { n.classList.add('sale'); setTimeout(() => n.remove(), 600); }
  }
  function revisarPodio(vt, esc, meet, ficha) {
    if (esc !== 'atleta' || ficha) { if (podioNodo || podioT.length) quitarPodio(); if (esc !== 'atleta') podioClave = vt.turno || podioClave; return; }
    if (vt.estado !== 'decision' || !vt.turno || vt.turno === podioClave) return;
    podioClave = vt.turno;
    quitarPodio();
    const d = vt.resultado?.clase === 'valido' && peleaPodio(meet?.atletas, vt.aid, vt.lev, vt.intento - 1, vt.kg);
    if (!d) return;
    podioT.push(setTimeout(() => {
      const { nodo, anima } = construirPodioPelea(d, par.pos);
      podioNodo = nodo; capa.append(nodo);
      requestAnimationFrame(() => requestAnimationFrame(() => nodo.classList.add('entra')));
      podioT = [setTimeout(anima, PODIO_MUEVE_MS), setTimeout(quitarPodio, PODIO_MS + PODIO_MUEVE_MS)];
    }, PODIO_ESPERA_MS));
  }

  /** Resumen al terminar un levantamiento de un flight: una vez por flight+levantamiento, tras revelar el último intento. Lo cancela una escena manual o la ficha/llamada del siguiente atleta. */
  const resumenVistos = new Set();
  let resumenNodo = null, resumenT = [], resumenTurno = '';
  function quitarResumen() {
    resumenT.forEach(clearTimeout); resumenT = []; resumenTurno = '';
    const n = resumenNodo; resumenNodo = null;
    lienzo.classList.remove('con-resumen');
    if (n) { n.classList.add('sale'); setTimeout(() => n.remove(), 600); }
  }
  function revisarResumen(vt, esc, meet, vivo, ficha) {
    const manual = esc !== 'atleta' && (regie.modo === 'manual' || (regie.escena && esc === regie.escena));
    // Cancela con escena manual, con la ficha o con otro atleta llamado a tarima.
    if (manual || ficha || (vt.hayAtleta && vt.estado !== 'decision' && vt.turno !== resumenTurno)) { if (resumenNodo || resumenT.length) quitarResumen(); return; }
    const f = { plataforma: tarima.plataforma(), sesion: vt.sesion, grupo: vt.grupo, lev: vt.lev };
    // Si el flight vuelve a tener intentos pendientes (meet reiniciado, intento deshecho o reabierto), su resumen puede volver a salir.
    if (vt.lev && vt.estado !== 'decision' && !resumenFlight(meet?.atletas, f)) resumenVistos.delete([f.plataforma, f.sesion, f.grupo, f.lev].join('|'));
    if (esc !== 'atleta' || vt.estado !== 'decision' || !vt.turno || !vt.resultado) return;
    const n = vt.intento - 1;
    const d = n >= 0 && n <= 2 && resumenFlight(meet?.atletas, { ...f, juzgado: { aid: vt.aid, n, kg: vt.kg, r: vt.resultado.clase === 'valido' ? 1 : -1 } });
    if (!d || resumenVistos.has(d.clave)) return;
    resumenVistos.add(d.clave);
    resumenTurno = vt.turno;
    const espera = Math.max(0, (vivo?.lucesTs || Date.now()) + VENTANA_REVELADO - Date.now()) + 400;
    resumenT.push(setTimeout(() => {
      resumenT = [];
      const { nodo, anima } = construirResumenFlight(d, par.pos);
      resumenNodo = nodo; capa.append(nodo); lienzo.classList.add('con-resumen'); pintar();
      requestAnimationFrame(() => requestAnimationFrame(() => nodo.classList.add('entra')));
      resumenT = [setTimeout(anima, RESUMEN_RUEDA_MS), setTimeout(() => { quitarResumen(); pintar(); }, RESUMEN_MS)];
    }, espera));
  }

  let anterior = '';
  function pintar() {
    const T = tarima;
    const vivo = T.vivo(), vt = vistaTarima(T.s.meet, vivo), esc = escenaEfectiva(regie, vt, vivo, Date.now(), desde, T.s.meet);
    sinRed.hidden = T.canal.estado() === 'conectado';
    for (const e of ['claro', 'oscuro', 'minimo']) raiz.classList.toggle(`hud-estilo-${e}`, regie.estilo === e);
    html.classList.toggle('hud-croma-verde', regie.croma === 'verde'); html.classList.toggle('hud-croma-magenta', regie.croma === 'magenta');
    ponerFondo(regie.croma ? '' : regie.fondos[esc] || '');
    if (anterior && anterior !== esc && regie.trans) clip(regie.trans);
    anterior = esc;
    pintarCuenta();
    fa.visible(esc === 'atleta' && vt.hayAtleta);
    if (esc === 'atleta') fa.pintar(vt, T.s.meet);
    revisarFicha(vt, esc);
    revisarPodio(vt, esc, T.s.meet, finFicha > Date.now() && vt.estado === 'listo');
    revisarRepeticion(vt);
    revisarResumen(vt, esc, T.s.meet, vivo, finFicha > Date.now() && vt.estado === 'listo');
    // Mientras se ve el resumen, el panel de la rotación automática se aparta para no taparlo.
    ponerPanel(esc, esc === 'atleta' || esc === 'oculto' || resumenNodo || resumenT.length ? null : datosEscena(esc, T.s.meet, vt, vivo, regie));
  }

  const tarima = conectarTarima(id, { plataforma: par.plataforma, alCambio: pintar });
  const quitarRegie = tarima.canal.escucharRegie(m => {
    const r = m[tarima.plataforma()] || (par.plataforma ? null : Object.values(m)[0]);
    if (r && r.v !== regie.v) { regie = r; desde = Date.now(); pintar(); }
  });
  if (par.sonido) tarima.sonido(true);
  pintar();
  ctx.alSalir(() => { quitarRegie(); clearInterval(reloj); clearTimeout(pendiente); clearTimeout(repBusca); clearTimeout(repFin); podioT.forEach(clearTimeout); resumenT.forEach(clearTimeout); removeEventListener('resize', escalar); tarima.cerrar(); html.classList.remove('sin-scroll', 'hud-transparente', 'hud-croma-verde', 'hud-croma-magenta'); });
}
