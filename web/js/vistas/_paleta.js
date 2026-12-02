/* ============================================================
   OPENMEETS — Paleta de comandos (Ctrl/⌘ K, «/» fuera de campos, botón de búsqueda en la cabecera) y atajos globales.
   Se monta una sola vez desde app.js. Los comandos viven en nucleo/comandos.js (`registro`): cada vista registra los suyos
   al montarse y los quita al salir. Aquí: la ventana de búsqueda, la hoja «?» con todos los atajos de la vista y los comandos globales
   (ir a, tema, idioma, meets). Las modificaciones rápidas («peso lucía 62,5») las ejecuta la vista del meet (organizar/ordenes.js).
   ============================================================ */

import { el, reemplazar } from '../util.js';
import { t, idioma, fijarIdioma } from '../i18n.js';
import { api } from '../api.js';
import { registro, segmentos, partesAtajo, ETIQUETA_GRUPO, DESTINOS } from '../nucleo/comandos.js';
import { icono, hoja, toast, fijarTema } from '../ui.js';

const CLAVE_REC = 'openmeets.paleta.recientes';
const leerRec = () => { try { const l = JSON.parse(localStorage.getItem(CLAVE_REC) || '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; } catch { return []; } };
const guardarRec = id => { try { localStorage.setItem(CLAVE_REC, JSON.stringify([id, ...leerRec().filter(x => x !== id)].slice(0, 8))); } catch { /* sin almacenamiento */ } };

export const esMac = () => /Mac|iPhone|iPad/i.test(globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || globalThis.navigator?.userAgent || '');

/** Teclas de un atajo como <kbd>: «G» «P», «Ctrl» «K»; con alternativas separadas por «/». */
export function teclas(atajo) {
  const alts = (Array.isArray(atajo) ? atajo : [atajo]).filter(Boolean);
  return el('span.pal-teclas', {}, alts.flatMap((a, i) => [i ? el('span.pal-o', { text: '/' }) : null, ...partesAtajo(a, { mac: esMac() }).map(p => el('kbd', { text: p.join(esMac() ? '' : '+') }))]));
}

/** Hoja «?»: todos los atajos activos ahora, agrupados por vista. */
export function abrirAyuda(app) {
  app?.estilos('paleta');
  const por = new Map();
  for (const c of registro.atajos()) { const v = c.vista || 'Global'; (por.get(v) || por.set(v, []).get(v)).push(c); }
  const orden = ['Global', ...[...por.keys()].filter(k => k !== 'Global')];
  const cedidos = registro.prefijosCedidos();
  const bloques = orden.filter(v => por.has(v)).map(v => el('section.pal-ayuda-bloque', {}, [
    el('h3.pal-ayuda-titulo', { text: v === 'Global' ? t('En toda la app') : v }),
    el('ul.pal-ayuda-lista', {}, por.get(v).map(c => el('li', {}, [el('span', { text: c.titulo }), teclas(c.atajo)]))),
  ]));
  hoja({
    titulo: t('Atajos de teclado'),
    contenido: el('div.pal-ayuda', {}, [
      el('p.suave.pequeno', { text: t('Lo que ves es lo que vale en esta pantalla. «G» seguido de una letra es una secuencia: pulsa una tecla y luego la otra.') }),
      ...bloques,
      cedidos.length ? el('p.suave.pequeno', { text: t('En esta pantalla la tecla {k} tiene otro uso, así que ir a otra sección con «{k}» + letra no está disponible: usa {paleta}.', { k: cedidos[0].toUpperCase(), paleta: esMac() ? '⌘K' : 'Ctrl+K' }) }) : null,
    ]),
    acciones: [{ texto: t('Cerrar'), variante: 'primario' }],
  });
}

let abierta = null;                 // { poner(texto), cerrar() }
let meetsCache = null, meetsPedidos = false;

/** Abre la paleta (o, si ya está abierta, le pone el texto). */
export function abrirPaleta(app, inicial = '') {
  if (abierta) { abierta.poner(inicial); return abierta; }
  app?.estilos('paleta');
  cargarMeets();
  const previo = document.activeElement;
  const id = `pal-${Math.random().toString(36).slice(2, 7)}`;
  const entrada = el('input.pal-entrada', { type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': `${id}-l`, 'aria-autocomplete': 'list', 'aria-label': t('Buscar o escribir una orden'),
    placeholder: t('Busca o escribe una orden: «peso lucía 62,5»'), autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', value: inicial });
  const lista = el('div.pal-lista', { id: `${id}-l`, role: 'listbox', 'aria-label': t('Resultados') });
  const estado = el('p.pal-estado', { role: 'status', 'aria-live': 'polite' });
  const caja = el('div.pal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Paleta de comandos') }, [
    el('div.pal-campo', {}, [icono('buscar', { tam: 20 }), entrada, el('button.pal-cerrar', { type: 'button', 'aria-label': t('Cerrar'), onclick: () => cerrar() }, [el('kbd', { text: 'Esc' })])]),
    lista, estado,
    el('div.pal-pie', {}, [el('span', {}, [el('kbd', { text: '↑' }), el('kbd', { text: '↓' }), ' ', t('moverse')]), el('span', {}, [el('kbd', { text: 'Enter' }), ' ', t('elegir')]), el('span', {}, [el('kbd', { text: '?' }), ' ', t('atajos')])]),
  ]);
  const fondo = el('div.pal-fondo', { onmousedown: e => { if (e.target === fondo) cerrar(); } }, caja);
  document.body.append(fondo);
  document.documentElement.classList.add('sin-scroll');
  requestAnimationFrame(() => fondo.classList.add('visible'));

  let filas = [], sel = 0;
  const ejecutable = f => !!f.cmd.ejecutar && !f.cmd.error;

  function calcular() {
    const q = entrada.value;
    const rapidas = q.trim() ? registro.interpretar(q).map(cmd => ({ cmd, idx: [], grupo: 'rapida' })) : [];
    filas = [...rapidas, ...registro.buscar(q, { recientes: leerRec() })];
    const i = filas.findIndex(ejecutable);
    sel = Math.max(0, i);
  }
  function pintar() {
    let grupoAnterior = null;
    const nodos = [];
    filas.forEach((f, i) => {
      if (f.grupo !== grupoAnterior) { grupoAnterior = f.grupo; nodos.push(el('div.pal-grupo', { role: 'presentation', text: t(ETIQUETA_GRUPO[f.grupo] || f.grupo) })); }
      const c = f.cmd;
      nodos.push(el('div.pal-fila', {
        id: `${id}-${i}`, role: 'option', 'aria-selected': i === sel ? 'true' : 'false', 'aria-disabled': ejecutable(f) ? null : 'true', class: `${ejecutable(f) ? '' : 'sin '}${f.grupo === 'rapida' ? 'rapida' : ''}`.trim() || null,
        onmousemove: () => { if (sel !== i) { sel = i; marcarSeleccion(false); } }, onclick: () => elegir(i),
      }, [
        el('span.pal-ico', {}, icono(c.icono || (f.grupo === 'ir' ? 'flecha-der' : f.grupo === 'atletas' ? 'usuario' : f.grupo === 'meets' ? 'calendario' : 'rayo'), { tam: 18 })),
        el('span.pal-txt', {}, [
          el('span.pal-titulo', {}, segmentos(c.titulo, f.idx).map(s => (s.m ? el('mark', { text: s.t }) : s.t))),
          c.sub ? el('span.pal-sub', { class: c.error ? 'error' : null, text: c.sub }) : null,
        ]),
        f.grupo === 'rapida' && ejecutable(f) ? el('span.pal-enter', {}, [el('kbd', { text: 'Enter' }), ' ', t('aplicar')]) : c.atajo ? teclas(c.atajo) : null,
      ]));
    });
    reemplazar(lista, nodos.length ? nodos : [el('p.pal-vacio', { text: t('Nada coincide. Prueba con otra palabra o escribe una orden como «rack andrés 13».') })]);
    estado.textContent = filas.length ? '' : t('Sin resultados');
    marcarSeleccion(true);
  }
  function marcarSeleccion(desplazar) {
    lista.querySelectorAll('.pal-fila').forEach(n => { const on = n.id === `${id}-${sel}`; n.setAttribute('aria-selected', on ? 'true' : 'false'); if (on && desplazar) n.scrollIntoView({ block: 'nearest' }); });
    if (filas.length) entrada.setAttribute('aria-activedescendant', `${id}-${sel}`); else entrada.removeAttribute('aria-activedescendant');
  }
  const refrescar = () => { calcular(); pintar(); };

  async function elegir(i) {
    const f = filas[i]; if (!f) return;
    const c = f.cmd;
    if (!ejecutable(f)) { if (c.error) { estado.textContent = c.error; toast(c.error, { tipo: 'info' }); } return; }
    if (f.grupo === 'rapida' && c.intencion?.accion === 'buscar') { entrada.value = c.intencion.valor; refrescar(); return; }
    if (f.grupo !== 'rapida') guardarRec(c.id);
    cerrar({ foco: false });
    try { await c.ejecutar(); } catch (e) { toast(e?.message || t('No se pudo completar la acción.'), { tipo: 'error' }); }
    if (previo && document.contains(previo) && (!document.activeElement || document.activeElement === document.body)) previo.focus?.({ preventScroll: true });
  }
  function cerrar({ foco = true } = {}) {
    if (!abierta) return;
    abierta = null;
    document.removeEventListener('keydown', teclasPaleta, true);
    fondo.remove();
    document.documentElement.classList.remove('sin-scroll');
    if (foco && previo && document.contains(previo)) previo.focus?.({ preventScroll: true });
  }
  function teclasPaleta(e) {
    if (!fondo.isConnected) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); cerrar(); return; }
    if (e.key === 'Tab') { e.preventDefault(); return; }       // el foco se queda en el campo; las flechas mueven la selección
    if (!caja.contains(e.target) && e.target !== document.body) return;
    const n = filas.length;
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) { e.preventDefault(); if (n) { sel = (sel + 1) % n; marcarSeleccion(true); } }
    else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) { e.preventDefault(); if (n) { sel = (sel - 1 + n) % n; marcarSeleccion(true); } }
    else if (e.key === 'Home' && e.target !== entrada) { sel = 0; marcarSeleccion(true); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); elegir(sel); }
    else if (e.key === '?' && !entrada.value) { e.preventDefault(); cerrar({ foco: false }); abrirAyuda(app); }
  }
  document.addEventListener('keydown', teclasPaleta, true);
  entrada.addEventListener('input', refrescar);
  abierta = { cerrar, poner: texto => { if (texto !== undefined && texto !== '') { entrada.value = texto; refrescar(); } entrada.focus(); entrada.select(); } };
  // los meets llegan con la red: al llegar se repinta (si se está escribiendo, se conserva la selección)
  abierta.alMeets = () => { if (abierta) { const i = sel; refrescar(); sel = Math.min(i, Math.max(0, filas.length - 1)); marcarSeleccion(false); } };
  refrescar();
  entrada.focus(); entrada.select();
  return abierta;
}
export const paletaAbierta = () => !!abierta;

async function cargarMeets() {
  if (meetsPedidos) return;
  meetsPedidos = true;
  try { meetsCache = await api.meets({ todas: true }); } catch { try { meetsCache = await api.meets(); } catch { meetsCache = []; } }
  abierta?.alMeets?.();
  setTimeout(() => { meetsPedidos = false; }, 30000);   // se vuelve a pedir si la abres más tarde
}

/**
 * Registra los comandos y atajos globales y escucha el teclado. `app` = servicios de app.js (navegar, estilos, info, ruta…).
 * Devuelve la función que lo desmonta.
 */
export function montarPaleta(app) {
  const enMeet = () => app.ruta?.nombre === 'organizar-meet';
  const ir = ruta => () => app.navegar(ruta);
  const global = c => ({ grupo: 'acciones', ...c });
  const nube = () => app.info()?.modo === 'nube';
  const quitar = [registro.registrar([
    global({ id: 'abrir-paleta', titulo: t('Abrir la paleta de comandos'), atajo: ['mod+k'], icono: 'buscar', palabras: ['buscar', 'comandos', 'search', 'command'], ejecutar: () => abrirPaleta(app) }),
    global({ id: 'abrir-paleta-barra', titulo: t('Buscar (fuera de un campo de texto)'), atajo: '/', icono: 'buscar', ejecutar: () => abrirPaleta(app), soloAyuda: false, palabras: [] }),
    global({ id: 'ayuda-atajos', titulo: t('Ver los atajos de teclado'), atajo: '?', icono: 'info', palabras: ['ayuda', 'atajos', 'teclas', 'help', 'shortcuts', 'keyboard'], ejecutar: () => abrirAyuda(app) }),
    { id: 'ir:inicio', grupo: 'ir', titulo: t('Ir a Inicio'), atajo: 'g i', icono: 'inicio', palabras: ['home', 'portada', 'meets'], ejecutar: ir('/') },
    { id: 'ir:organizar', grupo: 'ir', titulo: t('Ir a Organizar (mis meets)'), atajo: 'g o', icono: 'barra', palabras: ['organize', 'meets', 'competencias'], ejecutar: ir('/organizar'), activo: () => !nube() },
    { id: 'ir:seguir', grupo: 'ir', titulo: t('Ir a Seguir en LiftingCast'), atajo: 'g s', icono: 'en-vivo', palabras: ['follow', 'liftingcast', 'seguir'], ejecutar: ir('/seguir') },
    { id: 'ir:ajustes', grupo: 'ir', titulo: t('Ir a Ajustes'), atajo: 'g ,', icono: 'ajustes', palabras: ['settings', 'preferencias', 'configuracion', 'pin', 'red'], ejecutar: ir('/ajustes') },
    { id: 'ir:atletas-global', grupo: 'ir', titulo: t('Ir a Atletas (todos los meets)'), atajo: 'g a', icono: 'usuarios', palabras: ['athletes', 'fichas', 'lifters'], ejecutar: ir('/atletas'), activo: () => !enMeet() },
    { id: 'ir:records', grupo: 'ir', titulo: t('Ir a Récords'), atajo: 'g r', icono: 'trofeo', palabras: ['records', 'marcas'], ejecutar: ir('/records'), activo: () => !enMeet() },
    { id: 'tema:claro', grupo: 'ajustes', titulo: t('Tema claro'), icono: 'sol', palabras: ['light', 'theme', 'dia', 'apariencia'], ejecutar: () => fijarTema('claro') },
    { id: 'tema:oscuro', grupo: 'ajustes', titulo: t('Tema oscuro'), icono: 'luna', palabras: ['dark', 'theme', 'noche', 'apariencia'], ejecutar: () => fijarTema('oscuro') },
    { id: 'tema:auto', grupo: 'ajustes', titulo: t('Tema automático (según el sistema)'), icono: 'ajustes', palabras: ['auto', 'system', 'theme', 'sistema'], ejecutar: () => fijarTema('auto') },
    { id: 'idioma:es', grupo: 'ajustes', titulo: 'Español', sub: t('Cambiar el idioma'), icono: 'globo', palabras: ['idioma', 'language', 'spanish', 'espanol'], ejecutar: () => fijarIdioma('es'), activo: () => idioma() !== 'es' },
    { id: 'idioma:en', grupo: 'ajustes', titulo: 'English', sub: t('Cambiar el idioma'), icono: 'globo', palabras: ['idioma', 'language', 'ingles', 'english'], ejecutar: () => fijarIdioma('en'), activo: () => idioma() !== 'en' },
  ])];
  quitar.push(registro.registrarFuente(() => (meetsCache || []).map(m => ({
    id: `meet:${m.id}`, grupo: 'meets', icono: 'calendario', titulo: m.nombre || t('Meet sin nombre'),
    sub: [m.fecha, m.lugar].filter(Boolean).join(' · ') || t('Abrir el meet'), palabras: ['meet', 'competencia', m.federacion || ''],
    ejecutar: () => app.navegar(app.esOrganizador() ? `/organizar/${encodeURIComponent(m.id)}` : `/meets/${encodeURIComponent(m.id)}`),
  }))));
  // Órdenes globales del lenguaje corto (las del meet abierto las añade organizar/ordenes.js y mandan sobre estas)
  const destino = id => DESTINOS.find(d => d.id === id);
  quitar.push(registro.registrarOrdenes({
    ejecutores: {
      ir: i => { const d = destino(i.valor); app.navegar(d.ruta); },
      tema: i => fijarTema(i.valor),
      idioma: i => fijarIdioma(i.valor),
      buscar: () => {},
    },
    disponible: i => (i.accion === 'ir' && !destino(i.valor)?.ruta ? t('Abre un meet para ir a {d}.', { d: t(destino(i.valor)?.texto || '') }) : ''),
  }));

  const alTecla = e => {
    if (e.defaultPrevented || e.isComposing) return;
    const tg = e.target;
    const tipo = tg?.type;
    const caja = tg?.matches?.('input') && !['checkbox', 'radio', 'button', 'submit', 'range', 'file', 'color'].includes(tipo);
    const escribiendo = tg?.isContentEditable || tg?.matches?.('textarea, select') ? 'otro' : caja ? 'input' : false;
    const boton = !!tg?.matches?.('button, a[href], summary, input[type=checkbox], input[type=radio], [role=button], [role=tab], [role=switch]');
    const bloqueado = !!document.querySelector('.modal-fondo, .pal-fondo');
    const r = registro.tecla(e, { escribiendo, bloqueado, boton });
    if (r.comando) {
      e.preventDefault(); e.stopImmediatePropagation();
      try { const x = r.comando.ejecutar(e); if (x?.catch) x.catch(err => toast(err?.message || t('No se pudo completar la acción.'), { tipo: 'error' })); } catch (err) { toast(err?.message || t('No se pudo completar la acción.'), { tipo: 'error' }); }
    } else if (r.consumido) e.preventDefault();
  };
  window.addEventListener('keydown', alTecla);
  return () => { window.removeEventListener('keydown', alTecla); quitar.forEach(f => f()); abierta?.cerrar(); };
}
