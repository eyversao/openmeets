/* ============================================================
   OPENMEETS — Nube opcional (cliente): bloque de Ajustes, enlace del meet con su dirección en línea y píldora de estado.
   La «nube» es otra instancia de OpenMeets en modo hub. El token nunca vuelve del servidor.
   ============================================================ */

import { el, copiar, hora } from '../util.js';
import { t } from '../i18n.js';
import { pedir } from '../api.js';
import { boton, campo, pildora, toast, icono } from '../ui.js';
import { leerEnlaceNube } from '../nucleo/enlace-nube.js';

// Hoja de estilos propia, una sola vez (la usan Ajustes, la pestaña Datos y la cabecera del organizador).
if (typeof document !== 'undefined' && !document.querySelector('link[href="/css/nube.css"]')) document.head.append(el('link', { rel: 'stylesheet', href: '/css/nube.css' }));

const sinReintentos = { reintentos: 0 };
export const estadoNube = () => pedir('GET', '/api/nube/estado', undefined, sinReintentos);
const avisarCambio = () => window.dispatchEvent(new Event('om-nube'));
const HTTP_INSEGURO = /^http:\/\/(?!localhost\b|127\.|\[?::1\])/i;

/** Texto y tono de la píldora según el estado que reporta el servidor local. */
export function textoEstado(e) {
  if (e.estado === 'sin-conexion') return { texto: t('Nube: sin conexión desde {h}', { h: hora(e.desde) }), tono: 'mal' };
  if (e.estado === 'enviando') return { texto: t('Nube: enviando {n}', { n: e.pendientes }), tono: 'aviso' };
  return { texto: t('Nube: al día'), tono: 'ok' };
}

/** Píldora del organizador: solo se ve si este meet está publicado en la nube. */
export function pildoraNube(meetId) {
  const nodo = el('span.nube-pildora', { hidden: true, role: 'status' });
  let vivo = true;
  async function sondear() {
    try {
      const e = await estadoNube();
      if (!vivo) return;
      nodo.hidden = !e.meets.includes(meetId);
      const { texto, tono } = textoEstado(e);
      nodo.replaceChildren(pildora({ texto, tono, punto: true }));
      nodo.title = e.error ? `${t('Se sigue intentando solo.')} ${e.error}` : '';
    } catch { if (vivo) nodo.hidden = true; }
  }
  sondear();
  const h = setInterval(sondear, 2000);
  window.addEventListener('om-nube', sondear);
  return { nodo, parar() { vivo = false; clearInterval(h); window.removeEventListener('om-nube', sondear); } };
}

/** Datos → «El meet»: enlaza este meet local con su dirección en línea (PUT /api/nube/meets/:id; la usa GET /api/nube/estado). `st.meet` lleva el meet. */
export function campoEnlaceNube(st) {
  const caja = el('div.nube-meet');
  const entrada = campo({ etiqueta: t('Dirección del meet en línea'), placeholder: 'https://openmeets.web.app/meets/…', autocompletar: 'off', ayuda: t('Pega la dirección del meet en la nube (o solo su id) para enlazar este meet con su copia en línea. Opcional.') });
  const enlace = el('div.fila.nube-enlace', { hidden: true });
  const bGuardar = boton({ texto: t('Guardar enlace'), icono: 'check', variante: 'secundario', tam: 'chico' });
  const bQuitar = boton({ texto: t('Quitar enlace'), icono: 'x', variante: 'fantasma', tam: 'chico' });
  bQuitar.hidden = true;
  const ruta = `/api/nube/meets/${encodeURIComponent(st.id)}`;
  let actual = null; // { publicado, id, url }

  function pintar() {
    bQuitar.hidden = !actual?.publicado;
    enlace.hidden = !actual?.publicado;
    enlace.replaceChildren(actual?.publicado ? el('a.datos', { href: actual.url, target: '_blank', rel: 'noopener noreferrer', 'data-externo': '', text: actual.url }) : '',
      actual?.publicado ? boton({ icono: 'copiar', variante: 'fantasma', tam: 'chico', etiqueta: t('Copiar enlace público'), onclick: async () => toast((await copiar(actual.url)) ? t('Enlace copiado.') : t('No se pudo copiar.'), { tipo: 'info' }) }) : '');
    if (actual?.publicado) entrada.poner(actual.url);
  }
  async function guardar() {
    const x = leerEnlaceNube(entrada.valor());
    if (!x) { entrada.ponerError(t('Pega una dirección como https://openmeets.web.app/meets/mi-meet, o solo el id del meet.')); entrada.entrada.focus(); return; }
    bGuardar.cargando(true);
    try {
      await pedir('PUT', ruta, x.base ? { id: x.id, url: x.base } : { id: x.id }, sinReintentos);
      await refrescar();
      toast(t('Enlace guardado.'), { tipo: 'ok' });
    } catch (e) { entrada.ponerError(e.message); } finally { bGuardar.cargando(false); }
  }
  async function quitar() {
    try { await pedir('PUT', ruta, { id: null }, sinReintentos); entrada.poner(''); await refrescar(); toast(t('Enlace quitado.'), { tipo: 'ok' }); } catch (e) { toast(e.message, { tipo: 'error' }); }
  }
  bGuardar.addEventListener('click', guardar);
  bQuitar.addEventListener('click', quitar);
  entrada.entrada.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } });
  caja.append(entrada, el('div.fila', {}, [bGuardar, bQuitar]), enlace);
  const refrescar = () => pedir('GET', `/api/nube/estado?meet=${encodeURIComponent(st.id)}`, undefined, sinReintentos).then(e => { actual = e; pintar(); }).catch(() => { caja.hidden = true; }); // sin servidor local (versión en la nube) no aplica
  refrescar();
  return { nodo: caja, alMeet: pintar, refrescar };
}

/** Bloque de Ajustes: dirección del hub + token, probar conexión y estado. `bloque` es el helper de ajustes.js. */
export async function bloqueNube(bloque) {
  let e;
  try { e = await estadoNube(); } catch { return null; }
  const url = campo({ etiqueta: t('Dirección de la nube'), tipo: 'url', valor: e.url, placeholder: 'https://openmeets.ejemplo.com', autocompletar: 'off', ayuda: t('La dirección de tu OpenMeets en modo nube. Solo https salvo en pruebas.') });
  const token = campo({ etiqueta: t('Token de sincronización'), tipo: 'password', valor: '', placeholder: e.tieneToken ? t('Guardado (déjalo vacío para conservarlo)') : t('Pégalo desde la consola de la nube'), autocompletar: 'off' });
  const aviso = el('p.pub-aviso.nube-aviso', { role: 'status', hidden: true }, [icono('alerta', { tam: 18 }), el('span', { text: t('Esa dirección usa http: el token viajaría sin cifrar. Usa https en cuanto puedas.') })]);
  const resultado = el('div.nube-resultado', { 'aria-live': 'polite' });
  const estado = el('div.fila.nube-estado');
  const mirarHttp = () => { aviso.hidden = !HTTP_INSEGURO.test(url.valor().trim()); };
  url.entrada.addEventListener('input', mirarHttp); mirarHttp();

  const pintarEstado = est => {
    const { texto, tono } = textoEstado(est);
    estado.replaceChildren(...(est.configurado ? [pildora({ texto, tono, punto: true }), el('span.suave.pequeno', { text: est.meets.length ? t('{n} meets publicados', { n: est.meets.length }) : t('Ningún meet publicado todavía. Actívalo en la pestaña Datos de cada meet.') })] : [el('span.suave.pequeno', { text: t('Sin configurar: la mesa funciona igual, solo en tu red local.') })]));
  };
  pintarEstado(e);

  const bProbar = boton({ texto: t('Probar conexión'), icono: 'wifi', variante: 'secundario', onclick: async () => {
    resultado.replaceChildren(); bProbar.cargando(true);
    try {
      const r = await pedir('POST', '/api/nube/probar', { url: url.valor().trim(), token: token.valor().trim() }, sinReintentos);
      resultado.replaceChildren(pildora({ texto: t('Conexión correcta · {n} meets en la nube', { n: r.meets }), tono: 'ok', icono: 'check' }));
    } catch (err) { resultado.replaceChildren(el('p.nube-error', { role: 'alert', text: err.message })); } finally { bProbar.cargando(false); }
  } });
  const guardar = async () => {
    try {
      const est = await pedir('PUT', '/api/nube/config', { url: url.valor().trim(), token: token.valor().trim() }, sinReintentos);
      token.poner(''); token.entrada.placeholder = est.tieneToken ? t('Guardado (déjalo vacío para conservarlo)') : t('Pégalo desde la consola de la nube');
      pintarEstado(est); avisarCambio();
      toast(est.configurado ? t('Nube guardada.') : t('Nube desconectada.'), { tipo: 'ok' });
    } catch (err) { url.ponerError(err.message); }
  };
  const bGuardar = boton({ texto: t('Guardar'), icono: 'check', variante: 'primario', tipo: 'submit' });
  const bQuitar = boton({ texto: t('Desconectar'), icono: 'x', variante: 'fantasma', onclick: () => { url.poner(''); token.poner(''); mirarHttp(); guardar(); } });
  const reciente = setInterval(async () => { if (!estado.isConnected) return clearInterval(reciente); try { pintarEstado(await estadoNube()); } catch { /* sin servidor local */ } }, 3000);

  return bloque(t('Publicar en la nube'), t('Opcional. La nube es otra copia de OpenMeets en modo nube (en un servidor tuyo) que muestra tus meets al público desde internet. No hace falta cuenta en ningún servicio.'),
    el('form.formulario', { novalidate: true, onsubmit: ev => { ev.preventDefault(); guardar(); } }, [url, token, aviso, el('div.fila', {}, [bGuardar, bProbar, bQuitar]), resultado, estado]),
    el('p.pequeno.suave', {}, [t('Nunca se envían códigos de jueces, votos ni meets privados. Cómo desplegarla: '), el('code.datos', { text: 'docs/nube.html' }), '.']));
}
