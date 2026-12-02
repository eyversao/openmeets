/* ============================================================
   OPENMEETS — /organizar/:id/:pestaña
   Marco del meet: carga el meet, abre el canal en vivo, guarda atletas sin perder nada
   y reparte el trabajo entre las pestañas (datos, atletas, mesa, jueces, resultados).
   Las pestañas ya abiertas quedan montadas: la mesa sigue contando votos aunque mires otra.
   ============================================================ */

import { el, reemplazar, clonar, ponerLibras } from '../../util.js';
import { t } from '../../i18n.js';
import { api } from '../../api.js';
import { abrirCanal } from '../../canal.js';
import { crearDriver } from '../../nucleo/jueces-mandos.js';
import { estadoMeet } from '../../nucleo/calculo.js';
import { crearRegistro } from '../../nucleo/jueces-acceso.js';
import { boton, pestanas, segmentado, pildoraEstadoMeet, vacio, errorEstado, esqueletoLista, toast, icono } from '../../ui.js';
import { cargarCss, cabecera, pantallaPin, enlaceExterno, avisoError } from './comun.js';
import { pildoraNube } from '../nube-ui.js';
import { vigilarTerminada } from './informe.js';
import { ordenesDe } from './ordenes.js';
import { cargarRol, esRolDeEquipo, TABS_DE_ROL } from '../federacion/rol.js';

const TABS = [
  { id: 'panel', texto: 'Panel', carga: () => import('./panel.js') },
  { id: 'datos', texto: 'Datos', carga: () => import('./datos.js') },
  { id: 'atletas', texto: 'Atletas', carga: () => import('./atletas.js') },
  { id: 'divisiones', texto: 'Divisiones', carga: () => import('./divisiones.js') },
  { id: 'inscripciones', texto: 'Inscripciones', carga: () => import('./inscripciones.js') },
  { id: 'flights', texto: 'Flights', carga: () => import('./flights.js') },
  { id: 'puestos', texto: 'Puestos', carga: () => import('./puestos.js') },
  { id: 'pesaje', texto: 'Pesaje', carga: () => import('./pesaje.js') },
  { id: 'racks', texto: 'Calentamiento', carga: () => import('./racks.js') },
  { id: 'mesa', texto: 'Mesa', carga: () => import('./mesa.js') },
  { id: 'jueces', texto: 'Jueces', carga: () => import('./jueces.js') },
  { id: 'regie', texto: 'Transmisión', carga: () => import('./regie.js') },
  { id: 'central', texto: 'Central', carga: () => import('./central.js') },
  { id: 'resultados', texto: 'Resultados', carga: () => import('./resultados.js') },
  { id: 'herramientas', texto: 'Herramientas', carga: () => import('./herramientas.js') },
];
/** Las 4 fases del meet; cada una agrupa sus pestañas (las URLs /organizar/:id/<pestaña> no cambian). */
const FASES = [
  { id: 'panel', texto: 'Panel', tabs: ['panel'] },
  { id: 'preparar', texto: 'Preparar', tabs: ['datos', 'atletas', 'divisiones', 'inscripciones', 'flights'] },
  { id: 'puestos', texto: 'Puestos', tabs: ['puestos', 'pesaje', 'racks', 'mesa', 'jueces', 'regie'] },
  { id: 'supervisar', texto: 'Supervisar', tabs: ['central'] },
  { id: 'cerrar', texto: 'Cerrar', tabs: ['resultados', 'herramientas'] },
];
/** Nombres antiguos o alternativos de una pestaña. */
const ALIAS = { transmision: 'regie', equipo: 'puestos' };
let TABS_VISIBLES = TABS; // con un rol de equipo, solo las pestañas de su rol (modo federación)
const REINTENTO_MS = 3000;
const PROTEGIDO_MS = 4000;

/** 'en-vivo' | 'programada' | 'terminada' con lo que sabe la mesa ahora mismo. */
const estadoLocal = (meet, vivos) => estadoMeet({ ...meet, vivo: vivos });

function crearEstado(ctx, meet) {
  const id = meet.id;
  const st = {
    ctx, id, meet, vivos: { ...(meet.vivo || {}) }, presencias: {}, tab: null,
    tocados: new Map(),            // aid → Infinity (guardando) o ms del último guardado: protege lo local de ecos viejos
    cadenas: new Map(),            // aid → promesa: los guardados de un atleta salen en orden
    fallidos: new Set(), reintento: 0, avisoRed: 0,
    oyentes: new Set(), presOyentes: new Set(), panes: {}, driver: null, registro: null, canal: null,
  };
  ponerLibras(meet.libras);
  st.atletas = () => st.meet.atletas || (st.meet.atletas = []);
  st.escuchar = fn => { st.oyentes.add(fn); return () => st.oyentes.delete(fn); };
  st.avisar = () => { ponerLibras(st.meet.libras); st.oyentes.forEach(fn => { try { fn(st.meet); } catch (e) { console.warn('[openmeets] escucha', e); } }); };

  /** Guarda un atleta en el servidor. Si no hay red, lo reintenta solo hasta lograrlo (la mesa no pierde resultados). */
  st.guardarAtleta = a => {
    st.tocados.set(a.id, Infinity);
    const previa = st.cadenas.get(a.id) || Promise.resolve();
    const p = previa.then(async () => {
      const actual = st.atletas().find(x => x.id === a.id) || a;
      try { await api.guardarAtleta(id, actual); st.fallidos.delete(a.id); st.tocados.set(a.id, Date.now()); } catch (e) {
        if (e.estado >= 400 && e.estado < 500 && e.estado !== 429) { st.tocados.delete(a.id); avisoError(e); return; }
        st.fallidos.add(a.id);
        if (Date.now() - st.avisoRed > 20000) { st.avisoRed = Date.now(); toast(t('Sin conexión: tus cambios están guardados aquí y se enviarán solos al volver la red.'), { tipo: 'error' }); }
        programarReintento();
      }
    });
    st.cadenas.set(a.id, p);
    return p;
  };
  function programarReintento() {
    if (st.reintento || !st.fallidos.size) return;
    st.reintento = setTimeout(async () => {
      st.reintento = 0;
      for (const aid of [...st.fallidos]) { const a = st.atletas().find(x => x.id === aid); if (!a) { st.fallidos.delete(aid); continue; } await st.guardarAtleta(a); }
      programarReintento();
    }, REINTENTO_MS);
  }
  /** Ppone o cambia un atleta en la lista local y lo guarda. */
  st.ponerAtleta = a => {
    const l = st.atletas(); const i = l.findIndex(x => x.id === a.id);
    if (i < 0) l.push(a); else l[i] = a;
    st.avisar();
    return st.guardarAtleta(a);
  };
  /** Guarda (o quita, con null) el documento de identidad de un atleta y lo refleja en st.meet.privado.documentos. Espera a que el atleta exista en el servidor. */
  st.ponerDocumento = async (aid, d) => {
    await st.cadenas.get(aid);
    if (d) await api.ponerDocumento(id, aid, d); else await api.quitarDocumento(id, aid);
    const docs = { ...(st.meet.privado?.documentos || {}) };
    if (d) docs[aid] = d; else delete docs[aid];
    st.meet.privado = { ...(st.meet.privado || {}), documentos: docs };
  };
  st.documentoDe = aid => st.meet.privado?.documentos?.[aid];
  st.quitarAtleta = async aid => {
    const l = st.atletas(); const i = l.findIndex(x => x.id === aid);
    if (i < 0) return;
    l.splice(i, 1); st.tocados.delete(aid); st.fallidos.delete(aid);
    st.avisar();
    await api.borrarAtleta(id, aid);
  };
  /** PATCH de campos del meet; actualiza lo local con lo que aceptó el servidor. */
  st.cambiarMeet = async campos => {
    const r = await api.cambiarMeet(id, campos);
    const { privado, ...publicos } = campos;
    Object.assign(st.meet, publicos);
    if (privado) st.meet.privado = { ...(st.meet.privado || {}), ...privado };
    if (r && typeof r === 'object' && r.estado) st.meet.estado = r.estado;
    st.avisar();
    return st.meet;
  };
  st.plataformas = () => (st.meet.plataformas?.length ? st.meet.plataformas : ['Tarima 1']);
  st.irA = tab => st.mostrar?.(tab);
  st.tabsVisibles = () => TABS_VISIBLES.map(x => x.id);   // lo que ve este rol: la paleta de comandos solo ofrece eso
  return st;
}

/** Une el meet que llega por el canal con lo local: lo recién tocado aquí manda sobre un eco viejo. */
function fundirMeet(st, entrante) {
  const ahora = Date.now();
  const locales = new Map(st.atletas().map(a => [a.id, a]));
  const protegido = aid => { const ts = st.tocados.get(aid); return ts === Infinity || (ts && ahora - ts < PROTEGIDO_MS); };
  const lista = (entrante.atletas || []).filter(a => a && !a.eliminado && a.intentos).map(a => (protegido(a.id) && locales.has(a.id) ? locales.get(a.id) : a));
  for (const [aid, a] of locales) if (protegido(aid) && !lista.some(x => x.id === aid)) lista.push(a);   // creado aquí y aún sin eco
  const { vivo, ...resto } = entrante;
  st.meet = { ...st.meet, ...resto, atletas: lista, privado: entrante.privado || st.meet.privado };
}

function montarMarco(ctx, meet, { sinRoles = false } = {}) {
  const st = crearEstado(ctx, meet);
  st.sinRoles = sinRoles;
  st.driver = crearDriver({ escribiendo: e => !!e.target?.matches?.('input, textarea, select'), alVotar: (pos, boton, senal, via) => (st.tab === 'jueces' ? st.alPrueba?.(pos, boton, senal, via) : st.tab === 'mesa' ? st.alVoto?.(pos, boton, senal, via) : undefined) });
  st.driver.iniciar();
  st.registro = crearRegistro(meet.id);              // aprobaciones de jueces: se guardan en este navegador, no en el servidor
  st.canal = abrirCanal(meet.id, { rol: 'mesa' });
  const baja = ctx.app.vincularCanal(st.canal);
  const nube = pildoraNube(meet.id);
  const quitar = [
    st.canal.escucharMeet(m => { if (m && m.id === st.id) { fundirMeet(st, m); st.avisar(); pintarCabecera(); } }),
    st.canal.escucharVivo(v => { st.vivos = v; pintarCabecera(); }),
    st.canal.escucharPresencia(p => { st.presencias = p; st.presOyentes.forEach(fn => fn(p)); }),
    ...(TABS_VISIBLES.some(x => x.id === 'resultados') ? [vigilarTerminada(st)] : []), // al terminar el meet se genera el informe oficial (PDF)
  ];

  /* ---- marco visual ---- */
  const cab = el('div.org-cab-meet');
  const cuerpo = el('div.org-pestanas-cuerpo');
  const nav = el('div.org-nav');
  const raiz = el('div.contenedor.org-meet-vista', {}, [cab, nav, cuerpo]);

  function pintarCabecera() {
    const m = st.meet;
    const estado = estadoLocal(m, st.vivos);
    const plat = m.plataformas?.[0] || 'Tarima 1';
    reemplazar(cab, [
      cabecera({
        titulo: m.nombre || t('Meet sin nombre'), atras: { href: '/organizar', texto: t('Todos los meets') },
        sub: undefined,
        acciones: [pildoraEstadoMeet(estado), nube.nodo, enlaceExterno(`/meets/${encodeURIComponent(m.id)}/pantalla?t=${encodeURIComponent(st.filtroPlataforma || plat)}`, t('Pantalla'), 'pantalla'), enlaceExterno(`/meets/${encodeURIComponent(m.id)}`, t('Página pública'), 'ojo')],
      }),
    ]);
  }

  async function mostrar(id, { urlReemplazar = true } = {}) {
    const def = TABS_VISIBLES.find(x => x.id === id) || TABS_VISIBLES[1] || TABS_VISIBLES[0];
    const tabId = def.id;
    st.tab = tabId;
    if (urlReemplazar) history.replaceState({}, '', `/organizar/${encodeURIComponent(st.id)}/${tabId}`);
    pintarNav(tabId);
    document.title = `${t(def.texto)} · ${st.meet.nombre} · OpenMeets`;
    for (const [k, p] of Object.entries(st.panes)) { const visible = k === tabId; p.caja.hidden = !visible; if (!visible && p.vista?.alDesactivar) p.vista.alDesactivar(); }
    let p = st.panes[tabId];
    if (!p) {
      const caja = el('section.org-pane', { id: `pane-${tabId}`, 'aria-label': t(def.texto) }, esqueletoLista(2));
      p = st.panes[tabId] = { caja, vista: null };
      cuerpo.append(caja);
      try {
        const mod = await def.carga();
        p.vista = await mod.montar(st);
        reemplazar(caja, p.vista.nodo);
      } catch (e) {
        console.error('[openmeets] pestaña', tabId, e);
        delete st.panes[tabId]; caja.remove();
        const c = el('section.org-pane', {}, errorEstado({ titulo: t('No se pudo abrir esta pestaña'), texto: e.message, reintentar: () => { c.remove(); mostrar(tabId, { urlReemplazar: false }); } }));
        cuerpo.append(c);
        return;
      }
    }
    p.caja.hidden = st.tab !== tabId;
    if (st.tab === tabId) p.vista?.alActivar?.();
  }
  st.mostrar = mostrar;

  /* Navegación en dos niveles: fase (segmentado) y, debajo, las pestañas de esa fase. */
  const fases = FASES.map(f => ({ ...f, tabs: f.tabs.filter(id => TABS_VISIBLES.some(x => x.id === id)) })).filter(f => f.tabs.length);
  const recuerda = {};                                        // fase → última pestaña vista en ella
  let faseActual = null, subbarra = null;
  const selFase = segmentado({ etiqueta: t('Fases del meet'), opciones: fases.map(f => ({ valor: f.id, texto: t(f.texto) })), valor: fases[0]?.id, onChange: id => mostrar(recuerda[id] || fases.find(f => f.id === id).tabs[0]) });
  const sub = el('div.org-subnav');
  nav.append(...(fases.length > 1 ? [selFase] : []), sub);
  function pintarNav(tabId) {
    const f = fases.find(x => x.tabs.includes(tabId));
    if (!f) return;
    if (f.id !== faseActual) {
      faseActual = f.id;
      subbarra = f.tabs.length > 1 ? pestanas({ items: f.tabs.map(id => ({ id, texto: t(TABS_VISIBLES.find(x => x.id === id).texto) })), activa: tabId, etiqueta: t('Secciones de {fase}', { fase: t(f.texto) }), onChange: id => mostrar(id) }) : null;
      reemplazar(sub, subbarra ? [subbarra] : []);
    }
    subbarra?.poner(tabId); selFase.poner(f.id); recuerda[f.id] = tabId;
  }
  pintarCabecera();
  reemplazar(ctx.raiz, raiz);

  const quitarOrdenes = ordenesDe(st);   // paleta de comandos: ir a pestañas, atletas y órdenes rápidas de este meet
  const limpiar = () => {
    quitarOrdenes();
    clearTimeout(st.reintento);
    quitar.forEach(f => f());
    for (const p of Object.values(st.panes)) { try { p.vista?.salir?.(); } catch (e) { console.warn('[openmeets] salir', e); } }
    try { st.driver.detener(); } catch { /* ya detenido */ }
    baja?.();
    nube.parar();
    st.canal.cerrar();
  };
  return { st, limpiar, mostrar };
}

export default async function (ctx) {
  await cargarCss(ctx);
  const id = ctx.params.id;
  let limpieza = null;
  ctx.app.titulo(t('Organizar'));

  const cargar = async () => {
    reemplazar(ctx.raiz, el('div.contenedor', {}, esqueletoLista(3)));
    const info = ctx.app.info() || (await ctx.app.recargarInfo().catch(() => null));
    const rolEq = await cargarRol();
    if (info && !info.organizador && !esRolDeEquipo(rolEq)) { reemplazar(ctx.raiz, pantallaPin(ctx, cargar)); return; }
    if (esRolDeEquipo(rolEq) && rolEq.meetId !== id) { location.href = '/'; return; }
    TABS_VISIBLES = esRolDeEquipo(rolEq) ? TABS.filter(x => (TABS_DE_ROL[rolEq.rol] || []).includes(x.id)) : TABS;
    let meet;
    try { meet = await api.meet(id); } catch (e) {
      if (e.sinPermiso) { reemplazar(ctx.raiz, pantallaPin(ctx, cargar)); return; }
      reemplazar(ctx.raiz, el('div.contenedor', {}, e.estado === 404
        ? vacio({ icono: 'calendario', titulo: t('No encuentro este meet'), texto: t('Puede que lo hayas borrado o que el enlace esté mal escrito.'), accion: { texto: t('Ver todos mis meets'), icono: 'flecha-izq', href: '/organizar' } })
        : errorEstado({ titulo: t('No se pudo abrir el meet'), texto: e.message, pasos: [t('Comprueba que OpenMeets sigue abierto en el equipo de la mesa.')], reintentar: cargar })));
      return;
    }
    if (info?.cuentas && !meet.mio) {
      reemplazar(ctx.raiz, el('div.contenedor', {}, vacio({ icono: 'candado', titulo: t('Esta competencia es de otra cuenta'), texto: t('Solo la cuenta que la creó puede dirigirla. Puedes seguirla desde su página pública.'), accion: { texto: t('Ver la página pública'), icono: 'flecha-der', href: `/meets/${encodeURIComponent(id)}` } })));
      return;
    }
    meet.atletas = (meet.atletas || []).filter(a => a && a.intentos);
    const m = montarMarco(ctx, meet, { sinRoles: !!info?.cuentas });   // en la nube no hay roles de equipo
    limpieza = m.limpiar;
    const pedida = ALIAS[ctx.params.pestana] || ctx.params.pestana;
    await m.mostrar(TABS_VISIBLES.some(x => x.id === pedida) ? pedida : (meet.atletas.length ? (TABS_VISIBLES.some(x => x.id === 'panel') ? 'panel' : 'mesa') : 'atletas'), { urlReemplazar: !TABS_VISIBLES.some(x => x.id === pedida) });
  };
  await cargar();
  return () => { limpieza?.(); limpieza = null; };
}
