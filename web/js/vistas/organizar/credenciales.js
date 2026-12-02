/* ============================================================
   OPENMEETS — Códigos de coach, credenciales con QR y escáner de pesaje
   Cada atleta tiene un código (token opaco) que abre /meets/:id/coach; un equipo (club) tiene otro.
   El mismo QR de la credencial sirve para el check-in en el pesaje. En la nube no hay códigos (se oculta).
   ============================================================ */

import { el, reemplazar, copiar, hora } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, campo, modal, toast, vacio } from '../../ui.js';
import { qrTrazo } from '../../nucleo/qr.js';
import { urlCoach, codigoDeTexto } from '../../nucleo/declaraciones.js';
import { inactivo } from '../../nucleo/competencia.js';
import { decl } from '../../declaraciones-api.js';
import { basesParaTelefonos, ordenarAtletas } from './logica.js';
import { avisoError } from './comun.js';

const nombreClase = a => (a.clase ? `${a.sexo === 'F' ? t('Mujeres') : t('Hombres')} ${a.clase} kg` : '');

const base = st => { const i = st.ctx.app.info() || {}; return basesParaTelefonos({ origen: location.origin, ips: i.ips || [], puerto: i.puerto })[0] || location.origin; };

function svgQr(texto, etiqueta) {
  const q = qrTrazo(texto);
  return el('svg', { class: 'org-qr-svg', viewBox: `0 0 ${q.tam} ${q.tam}`, role: 'img', 'aria-label': etiqueta, 'shape-rendering': 'crispEdges' }, [el('rect', { width: q.tam, height: q.tam, fill: '#fff' }), el('path', { d: q.d, fill: '#000' })]);
}

/** Hoja imprimible: una credencial por atleta con nombre, categoría, lote y QR (8 por página). */
export function imprimirCredenciales(st, atletas, codigoDe) {
  const raiz = el('div.cred-impresion', {}, atletas.map(a => {
    const c = codigoDe(a.id);
    return el('article.cred-tarjeta', {}, [
      el('div', {}, [
        el('p', { text: st.meet.nombre }), el('h3', { text: a.nombre }),
        el('p', { text: [nombreClase(a), a.division].filter(Boolean).join(' · ') }),
        el('p', { text: [a.lote ? `${t('Lote')} ${a.lote}` : '', [a.plataforma, `${a.sesion}${a.grupo}`].filter(Boolean).join(' · ')].filter(Boolean).join(' · ') }),
        el('p.cred-codigo', { text: c }),
      ]),
      c ? svgQr(urlCoach(base(st), st.id, c), t('Código QR de {nombre}', { nombre: a.nombre })) : null,
    ]);
  }));
  document.body.append(raiz);
  document.body.classList.add('cred-imprimiendo');
  const limpiar = () => { document.body.classList.remove('cred-imprimiendo'); raiz.remove(); };
  window.addEventListener('afterprint', limpiar, { once: true });
  setTimeout(() => window.print(), 50);
}

/** Ventana de códigos: generar, ver el QR, copiar el enlace, códigos de equipo e imprimir credenciales. */
export async function abrirCodigos(st) {
  if (!(await decl.disponible())) { toast(t('Las credenciales con QR necesitan el servidor de la mesa: no están en la versión en la nube.'), { tipo: 'info' }); return; }
  st.ctx.app.estilos('declaraciones');
  let d;
  try { d = await decl.lista(st.id); } catch (e) { avisoError(e); return; }
  const lista = el('div.cred-lista');
  const resumen = el('p.suave.pequeno');
  const porAid = () => new Map(d.codigos.filter(c => c.aid).map(c => [c.aid, c.codigo]));
  const activos = () => ordenarAtletas(st.atletas().filter(a => !inactivo(a)));
  const clubes = () => [...new Set(st.atletas().map(a => String(a.club || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const accion = async cuerpo => { try { d = { ...d, ...(await decl.codigos(st.id, cuerpo)) }; pintar(); } catch (e) { avisoError(e); } };

  const verQr = (titulo, codigo) => {
    const url = urlCoach(base(st), st.id, codigo);
    modal({ titulo, contenido: el('div.org-qr', {}, [svgQr(url, t('Código QR')), el('p.cred-codigo', { text: codigo }), el('p.suave.pequeno', { text: t('Apunta la cámara del teléfono.') })]), acciones: [
      { texto: t('Copiar enlace'), variante: 'secundario', cerrar: false, onclick: async () => { await copiar(url); toast(t('Enlace copiado.'), { tipo: 'ok' }); return false; } },
      { texto: t('Cerrar'), variante: 'primario' },
    ] });
  };
  const filaCodigo = (titulo, sub, codigo, cuerpo) => el('div.cred-fila', {}, [
    el('div.decl-quien', {}, [el('strong.truncar', { text: titulo }), el('span.suave.pequeno', { text: sub })]),
    codigo ? el('span.cred-codigo', { text: codigo }) : null,
    el('div.decl-acciones', {}, [
      codigo ? boton({ texto: 'QR', icono: 'qr', variante: 'secundario', tam: 'chico', onclick: () => verQr(titulo, codigo) }) : null,
      boton({ texto: codigo ? t('Nuevo código') : t('Crear código'), variante: 'fantasma', tam: 'chico', onclick: () => accion({ ...cuerpo, regenerar: true }) }),
    ]),
  ]);

  function pintar() {
    const m = porAid(); const l = activos();
    resumen.textContent = t('{n} de {total} atletas con código.', { n: l.filter(a => m.has(a.id)).length, total: l.length });
    reemplazar(lista, [
      ...clubes().map(c => { const k = d.codigos.find(x => x.club === c); return filaCodigo(`${t('Equipo')}: ${c}`, t('Un código para todos los atletas del club'), k?.codigo, { club: c }); }),
      ...l.map(a => filaCodigo(a.nombre, [nombreClase(a), d.presentes?.[a.id] ? `${t('Presente')} ${hora(d.presentes[a.id])}` : ''].filter(Boolean).join(' · '), m.get(a.id), { aid: a.id })),
    ]);
    if (!l.length) lista.append(vacio({ icono: 'usuarios', titulo: t('Aún no hay atletas'), texto: t('Añade atletas y vuelve aquí para crear sus códigos.') }));
  }
  const imprimir = async () => {
    try { d = { ...d, ...(await decl.codigos(st.id, { todos: true })) }; } catch (e) { avisoError(e); return; }
    pintar(); const m = porAid(); imprimirCredenciales(st, activos(), id => m.get(id) || '');
  };
  modal({ titulo: t('Códigos y credenciales'), contenido: el('div.formulario', {}, [
    el('p.suave.pequeno', { text: t('Cada código abre el teléfono del coach en este meet. El QR de la credencial también sirve para marcar al atleta como presente en el pesaje.') }),
    resumen,
    el('div.fila', {}, [boton({ texto: t('Crear los que faltan'), icono: 'plus', variante: 'secundario', onclick: () => accion({ todos: true }) }), boton({ texto: t('Imprimir credenciales'), icono: 'descargar', variante: 'primario', onclick: imprimir })]),
    lista,
  ]), acciones: [{ texto: t('Cerrar'), variante: 'fantasma' }] });
  pintar();
}

/**
 * Escanea el QR de una credencial (BarcodeDetector con la cámara; si no existe, se teclea o pega el código),
 * marca al atleta como presente y llama a `alAtleta(aid)`.
 */
export async function abrirEscaner(st, alAtleta) {
  if (!(await decl.disponible())) { toast(t('El check-in por QR necesita el servidor de la mesa: no está en la versión en la nube.'), { tipo: 'info' }); return; }
  let d;
  try { d = await decl.lista(st.id); } catch (e) { avisoError(e); return; }
  st.ctx.app.estilos('declaraciones');
  let parar = false, flujo = null, ocupado = false;
  const resultado = el('p.suave.pequeno', { role: 'status', 'aria-live': 'polite' });
  const entrada = campo({ etiqueta: t('Código o enlace de la credencial'), placeholder: 'K7M2QX9P', autocompletar: 'off', autocapitalize: 'characters' });
  const apagar = () => { parar = true; flujo?.getTracks().forEach(x => x.stop()); flujo = null; };
  const video = el('video.cred-video', { playsinline: '', muted: '', hidden: true, 'aria-label': t('Cámara para escanear el QR') });

  async function resolver(texto) {
    const c = codigoDeTexto(texto);
    if (!c) { resultado.textContent = t('Ese código no parece válido.'); return false; }
    if (ocupado) return false;
    ocupado = true;
    try {
      let k = d.codigos.find(x => x.codigo === c);
      if (!k) { d = await decl.lista(st.id); k = d.codigos.find(x => x.codigo === c); }
      if (!k) { resultado.textContent = t('Ese código no es de este meet.'); return false; }
      if (!k.aid) { resultado.textContent = t('Es un código de equipo: escanea la credencial de un atleta.'); return false; }
      const r = await decl.presente(st.id, k.aid);
      const a = st.atletas().find(x => x.id === k.aid);
      if (a && a.estado === 'no_presentado') { delete a.estado; st.avisar(); }
      toast(t('{nombre} presente.', { nombre: r.atleta?.nombre || a?.nombre || '' }), { tipo: 'ok' });
      m.cerrar(); alAtleta?.(k.aid);
      return true;
    } catch (e) { resultado.textContent = e.message; return false; } finally { ocupado = false; }
  }
  const m = modal({ titulo: t('Escanear credencial'), alCerrar: apagar, contenido: el('div.formulario', {}, [video, resultado, entrada]), acciones: [
    { texto: t('Cancelar'), variante: 'fantasma' },
    { texto: t('Buscar'), variante: 'primario', icono: 'check', cerrar: false, onclick: () => { resolver(entrada.valor()); return false; } },
  ] });
  entrada.entrada.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); resolver(entrada.valor()); } });

  if (!('BarcodeDetector' in globalThis) || !navigator.mediaDevices?.getUserMedia) { resultado.textContent = t('Este navegador no lee QR con la cámara: escribe o pega el código.'); setTimeout(() => entrada.entrada.focus(), 60); return; }
  try {
    const det = new globalThis.BarcodeDetector({ formats: ['qr_code'] });
    flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (parar) { apagar(); return; }
    video.srcObject = flujo; video.hidden = false; await video.play().catch(() => {});
    resultado.textContent = t('Apunta la cámara al QR de la credencial.');
    const ciclo = async () => {
      if (parar) return;
      try { const r = await det.detect(video); if (r[0]?.rawValue && await resolver(r[0].rawValue)) return; } catch { /* cuadro sin QR */ }
      setTimeout(ciclo, 300);
    };
    ciclo();
  } catch { resultado.textContent = t('No se pudo usar la cámara (¿permiso denegado o sin HTTPS?). Escribe o pega el código.'); setTimeout(() => entrada.entrada.focus(), 60); }
}
