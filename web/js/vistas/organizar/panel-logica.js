/* ============================================================
   OPENMEETS — Lógica pura del Panel del organizador (sin DOM ni red; se prueba en Node)
   Resumen global, filas de la tabla maestra, filtros, navegación de celdas, edición con las mismas
   reglas que Atletas, Pesaje y la rejilla de la Mesa, contexto rápido de tarima, podios y eventos.
   Los textos de error van como plantilla en español: la vista los pasa por t().
   ============================================================ */

import * as C from '../../nucleo/competencia.js';
import * as R from '../../nucleo/reloj.js';
import { clasesDe } from '../../nucleo/federaciones.js';
import { horarios } from '../../nucleo/horarios.js';
import { estaPesado } from '../../nucleo/inscripcion.js';
import { estadoPlataforma } from '../../nucleo/federacion.js';
import { estadoLuces } from '../../nucleo/luces-estado.js';
import { ordenarAtletas } from './logica.js';

const POS = ['izq', 'cen', 'der'];
const activosDe = meet => (meet?.atletas || []).filter(a => a && !C.inactivo(a));
const levsDe = a => a.levantes || C.ORDEN_LEV;

/** Texto a número: vacío → null, no numérico → NaN (acepta coma decimal). */
export function num(txt) {
  const s = String(txt ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** 'ok' válido · 'mal' nulo · 'pend' con peso y sin juzgar · 'pase' (0 kg) · 'vacio' sin declarar. */
export function estadoIntento(i) {
  if (!i) return 'vacio';
  if (i.r === 1) return 'ok';
  if (i.r === -1) return 'mal';
  if (Number(i.kg) > 0) return 'pend';
  return i.kg === 0 ? 'pase' : 'vacio';
}

/* ---------- Columnas ---------- */

const INTENTOS = C.ORDEN_LEV.flatMap(lev => [0, 1, 2].map(n => ({ id: `${lev}${n + 1}`, tipo: 'intento', lev, n, texto: `${lev}${n + 1}`, ancho: 52, grupo: lev, apertura: n === 0 })));
/** `fija`: no se puede ocultar. `soloLectura`: se calcula. `ocultaMovil`: no sale en pantallas estrechas. */
export const COLUMNAS = [
  { id: 'lote', texto: 'Lote', tipo: 'entero', ancho: 38, ocultaMovil: true },
  { id: 'nombre', texto: 'Atleta', tipo: 'texto', ancho: 142, fija: true },
  { id: 'categoria', texto: 'Cat.', tipo: 'clase', ancho: 58 },
  { id: 'flight', texto: 'Flight', tipo: 'flight', ancho: 50 },
  { id: 'peso', texto: 'Peso', tipo: 'kg', ancho: 56 },
  { id: 'rackS', texto: 'Rack S', tipo: 'rack', lev: 'S', ancho: 46 },
  { id: 'rackB', texto: 'Rack B', tipo: 'rack', lev: 'B', ancho: 46 },
  ...INTENTOS,
  { id: 'total', texto: 'Total', tipo: 'total', soloLectura: true, ancho: 58 },
  { id: 'puesto', texto: 'Pto.', tipo: 'puesto', soloLectura: true, ancho: 42 },
];
export const columnaPor = id => COLUMNAS.find(c => c.id === id);
/** Columnas visibles dado el conjunto de ocultas (la fija nunca se oculta). */
export const columnasVisibles = (ocultas = []) => COLUMNAS.filter(c => c.fija || !ocultas.includes(c.id));

/* ---------- Resumen global ---------- */

/** Intentos hechos (juzgados o pasados) sobre los totales posibles (3 por levantamiento de cada atleta activo). */
export function progresoMeet(meet) {
  let hechos = 0, total = 0;
  for (const a of activosDe(meet)) for (const l of levsDe(a)) for (let n = 0; n < 3; n++) {
    total++;
    const e = estadoIntento(a.intentos?.[l]?.[n]);
    if (e === 'ok' || e === 'mal' || e === 'pase') hechos++;
  }
  return { hechos, total, pendientes: total - hechos, pct: total ? Math.round((hechos / total) * 100) : 0 };
}

/** Hora estimada de fin (ms) o null si no queda nada por levantar. */
export function finEstimado(meet, ahora = Date.now()) {
  const h = horarios(meet, { ahora });
  const fines = h.flights.filter(f => f.pend > 0 && f.fin).map(f => f.fin);
  return fines.length ? Math.max(...fines) : null;
}

export function resumenGlobal(meet, ahora = Date.now()) {
  const act = activosDe(meet);
  const p = progresoMeet(meet);
  const pesados = act.filter(estaPesado).length;
  return { ...p, atletas: act.length, pesados, sinPesar: act.length - pesados, fin: finEstimado(meet, ahora) };
}

/* ---------- Filas de la tabla maestra ---------- */

export const ESTADOS_FILTRO = [['todos', 'Todos'], ['en-juego', 'En juego'], ['sin-pesar', 'Sin pesar'], ['sin-declarar', 'Sin intento'], ['terminado', 'Terminados'], ['inactivo', 'Retirados']];

/** 'retirado' | 'no_presentado' | 'terminado' | 'en-juego' (tiene un intento por levantar) | 'sin-declarar'. */
export function estadoFila(a) {
  if (C.inactivo(a)) return a.estado;
  if (C.atletaTermino(a)) return 'terminado';
  for (const l of levsDe(a)) for (const i of a.intentos?.[l]?.slice(0, 3) || []) if (estadoIntento(i) === 'pend') return 'en-juego';
  return 'sin-declarar';
}

/** Una fila por atleta, en el orden de la mesa (plataforma, sesión, flight, lote), con puesto y total. */
export function construirFilas(meet, { vivos = {} } = {}) {
  const fed = meet.federacion || 'IPF';
  const puesto = new Map(), cat = new Map(), enCat = new Map();
  for (const g of C.clasificacion(meet.atletas || [], fed)) for (const f of g.filas) { puesto.set(f.a.id, f.puesto); cat.set(f.a.id, g.nombre); enCat.set(f.a.id, g.filas.length); }
  const tarima = new Set(Object.values(vivos).map(v => v?.actual?.aid).filter(Boolean));
  return ordenarAtletas(meet.atletas || []).map(a => ({
    id: a.id, a, categoria: cat.get(a.id) || '', puesto: puesto.get(a.id) ?? null, de: enCat.get(a.id) || 0, total: C.total(a),
    flight: `${a.sesion ?? ''}${a.grupo ?? ''}`, enTarima: tarima.has(a.id), inactivo: C.inactivo(a), pesado: estaPesado(a), estado: estadoFila(a),
  }));
}

/** Filtros: texto (nombre/club/lote), flight, categoría (nombre de la clasificación), estado y plataforma. */
export function filtrar(filas, { texto = '', flight = '', categoria = '', estado = 'todos', plataforma = '' } = {}) {
  const q = C.normalizarNombre(texto);
  return filas.filter(f => {
    if (flight && f.flight !== flight) return false;
    if (categoria && f.categoria !== categoria) return false;
    if (plataforma && f.a.plataforma !== plataforma) return false;
    if (estado === 'sin-pesar' && (f.pesado || f.inactivo)) return false;
    if (estado === 'inactivo' && !f.inactivo) return false;
    if (['en-juego', 'sin-declarar', 'terminado'].includes(estado) && f.estado !== estado) return false;
    if (q && !C.normalizarNombre(`${f.a.nombre} ${f.a.club || ''} ${f.a.lote || ''}`).includes(q)) return false;
    return true;
  });
}

/** Valores posibles de los filtros según las filas. */
export function opcionesFiltro(filas) {
  const flights = [...new Set(filas.map(f => f.flight).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es', { numeric: true }));
  const categorias = [...new Set(filas.map(f => f.categoria).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es', { numeric: true }));
  return { flights, categorias };
}

/* ---------- Celdas ---------- */

/** Lo que muestra y lo que se edita en una celda: { texto, edicion, estado, editable, nota }. */
export function celdaDe(fila, col) {
  const a = fila.a;
  const kg = n => (n === null || n === undefined || n === '' ? '' : String(Number.isFinite(Number(n)) ? Math.round(Number(n) * 100) / 100 : n).replace('.', ','));
  switch (col.tipo) {
    case 'texto': return { texto: a.nombre || '', edicion: a.nombre || '', editable: true };
    case 'entero': return { texto: a.lote ? `${a.lote}` : '', edicion: kg(a.lote), editable: true };
    case 'clase': return { texto: a.clase ? C.textoClase(a.clase).replace(' kg', '') : '', edicion: a.clase || '', editable: true, nota: a.sexo === 'F' ? 'F' : 'M' };
    case 'flight': return { texto: fila.flight, edicion: fila.flight, editable: true };
    case 'kg': return { texto: kg(a.peso), edicion: kg(a.peso), editable: true, estado: C.pesoDe(a) ? (fila.pesado ? 'ok' : '') : 'vacio' };
    case 'rack': { const v = a.rack?.[col.lev]; return { texto: kg(v), edicion: kg(v), editable: levsDe(a).includes(col.lev) }; }
    case 'intento': {
      const compite = levsDe(a).includes(col.lev);
      const i = a.intentos?.[col.lev]?.[col.n];
      const e = estadoIntento(i);
      return { texto: !compite ? '' : i && Number(i.kg) === 0 && i.kg !== null ? 'pase' : kg(i?.kg), edicion: kg(i?.kg), estado: compite ? e : 'nulo-lev', editable: compite && e !== 'ok' && e !== 'mal', juzgado: e === 'ok' || e === 'mal', rec: !!i?.rec, cambiado: C.fueCambiado(i || {}) };
    }
    case 'total': return { texto: fila.total > 0 ? kg(fila.total) : '', editable: false };
    case 'puesto': return { texto: fila.puesto ? `${fila.puesto}` : '', editable: false, estado: fila.puesto && fila.puesto <= 3 ? `medalla-${fila.puesto}` : '' };
    default: return { texto: '', editable: false };
  }
}

/**
 * Siguiente celda según la tecla: 'izq' 'der' 'arriba' 'abajo' · 'tab' / 'mtab' (con mayúsculas, salta de fila) ·
 * 'enter' / 'menter' (baja / sube, como una hoja de cálculo) · 'inicio' 'fin'.
 * `filas` y `cols` son cuántas hay (visibles). Siempre devuelve una celda dentro de la tabla.
 */
export function moverCelda(pos, accion, { filas, cols }) {
  if (!filas || !cols) return { r: 0, c: 0 };
  let { r, c } = pos;
  switch (accion) {
    case 'izq': c--; break;
    case 'der': c++; break;
    case 'arriba': case 'menter': r--; break;
    case 'abajo': case 'enter': r++; break;
    case 'tab': c++; if (c >= cols) { if (r >= filas - 1) c = cols - 1; else { c = 0; r++; } } break;
    case 'mtab': c--; if (c < 0) { if (r <= 0) c = 0; else { c = cols - 1; r--; } } break;
    case 'inicio': c = 0; break;
    case 'fin': c = cols - 1; break;
    default: break;
  }
  return { r: Math.max(0, Math.min(filas - 1, r)), c: Math.max(0, Math.min(cols - 1, c)) };
}

/* ---------- Edición ---------- */

const fallo = (error, datos = {}) => ({ ok: false, error, datos });
const bien = (cambio = true) => ({ ok: true, cambio });

/**
 * Aplica un texto a una celda editable con las mismas reglas que el resto de la app y modifica el atleta en su sitio
 * (quien llama lo guarda con st.ponerAtleta y puede deshacer con una copia previa).
 * → { ok: true, cambio } | { ok: false, error, datos }.
 */
export function aplicarEdicion(meet, a, col, texto) {
  const fed = meet.federacion || 'IPF';
  const v = String(texto ?? '').trim();
  switch (col.tipo) {
    case 'texto':
      if (!v) return fallo('Escribe el nombre.');
      if (v.length > 80) return fallo('El nombre es demasiado largo.');
      if (v === a.nombre) return bien(false);
      a.nombre = v; return bien();
    case 'entero': {
      const n = num(v);
      if (Number.isNaN(n) || (n !== null && !(Number.isInteger(n) && n >= 0 && n <= 9999))) return fallo('El lote es un número entero.');
      if (n === (a.lote ?? null)) return bien(false);
      a.lote = n; return bien();
    }
    case 'clase': {
      const c = C.normalizarClase(v);
      if (c && !clasesDe(fed, a.sexo, a.division).includes(c)) return fallo('Categoría no válida. Usa una de la federación (por ejemplo −83 o +120).');
      if (c === (a.clase || '')) return bien(false);
      a.clase = c; return bien();
    }
    case 'flight': {
      const m = /^(\d+)\s*([A-Za-z]+)$/.exec(v);
      if (!m) return fallo('Escribe el flight como sesión y letra: 1A, 2B…');
      const grupo = m[2].toUpperCase();
      if (String(a.sesion) === m[1] && a.grupo === grupo) return bien(false);
      a.sesion = m[1]; a.grupo = grupo; return bien();
    }
    case 'kg': {
      const p = num(v);
      if (Number.isNaN(p) || (p !== null && !(p > 0 && p <= 300))) return fallo('Escribe un peso entre 1 y 300 kg.');
      if (p === (a.peso ?? null)) return bien(false);
      const antes = a.peso, auto = !a.clase || a.clase === C.claseDe(a.sexo, antes, a.division, fed);
      a.peso = p;
      if (auto) a.clase = p > 0 ? C.claseDe(a.sexo, p, a.division, fed) : '';
      return bien();
    }
    case 'rack': {
      if (!levsDe(a).includes(col.lev)) return fallo('No compite en este levantamiento.');
      const n = num(v);
      if (Number.isNaN(n) || (n !== null && !(n >= 0 && n <= 1000))) return fallo('Escribe un número válido.');
      if (n === (a.rack?.[col.lev] ?? null)) return bien(false);
      a.rack = { ...(a.rack || {}), [col.lev]: n }; return bien();
    }
    case 'intento': {
      const { lev, n } = col;
      if (!levsDe(a).includes(lev)) return fallo('No compite en este levantamiento.');
      const lista = (a.intentos ||= {})[lev] ||= [C.intentoVacio(), C.intentoVacio(), C.intentoVacio()];
      const i = lista[n] ||= C.intentoVacio();
      if (i.r === 1 || i.r === -1) return fallo('Intento ya juzgado: cambia la decisión, no el peso.');
      const x = num(v);
      if (Number.isNaN(x) || (x !== null && !(x >= 0 && x <= 1000))) return fallo('Escribe un peso entre 0 y 1000 kg.');
      if (x === (i.kg ?? null)) return bien(false);
      const bloqueo = x === null ? '' : C.bloqueoCambioPeso(i, x, C.pesoMinimo(a, lev, n));
      if (bloqueo) return fallo(bloqueo);
      const sinJuzgar = !lista.some(z => z?.r === 1 || z?.r === -1);   // antes de empezar el levantamiento (aperturas) el peso se escribe sin contar cambios
      if (sinJuzgar) i.kg = x; else C.cambiarPeso(i, x);
      return bien();
    }
    default: return fallo('Esta celda se calcula sola.');
  }
}

/**
 * Pone válido o nulo a un intento. Sin juzgar: directo (con peso declarado). Ya juzgado: cambia la decisión y exige motivo (queda en el historial).
 */
export function marcarResultado(a, lev, n, r, motivo = '') {
  const i = a.intentos?.[lev]?.[n];
  if (!i || !(r === 1 || r === -1)) return fallo('No hay intento que marcar.');
  if (i.r === r) return bien(false);
  if (i.r === 1 || i.r === -1) {
    if (!String(motivo).trim()) return fallo('Escribe el motivo.');
    C.cambiarDecision(i, r, String(motivo).trim(), 'panel');
    return bien();
  }
  if (!(Number(i.kg) > 0)) return fallo('Declara primero el peso del intento.');
  i.r = r; return bien();
}

/* ---------- Tarimas ---------- */

/** Contexto (sesión, flight, levantamiento) de una tarima: el del vivo; sin vivo, el primer flight con intentos por levantar. */
export function contextoDe(meet, plataforma, vivo, ahora = Date.now()) {
  if (vivo?.sesion) return { sesion: String(vivo.sesion), grupo: vivo.grupo || '', lev: C.ORDEN_LEV.includes(vivo.lev) ? vivo.lev : 'S' };
  const h = horarios(meet, { ahora });
  const f = h.flights.find(x => x.plataforma === plataforma && x.pend > 0) || h.flights.find(x => x.plataforma === plataforma);
  const lev = f?.bloques.find(b => b.pend > 0)?.lev || 'S';
  if (f) return { sesion: f.sesion, grupo: f.flight, lev };
  const a = ordenarAtletas((meet.atletas || []).filter(x => x.plataforma === plataforma))[0];
  return a ? { sesion: String(a.sesion || '1'), grupo: a.grupo || 'A', lev } : { sesion: '1', grupo: 'A', lev };
}

const delContexto = (meet, plataforma, ctx) => C.delGrupo(meet.atletas || [], { plataforma, sesion: ctx.sesion, grupo: ctx.grupo });

/** Los próximos `n` de la cola de un contexto, sin contar `saltar` (el que ya está en tarima). */
export function siguientesDe(meet, plataforma, ctx, { n = 3, saltar = 0 } = {}) {
  return C.cola(delContexto(meet, plataforma, ctx), ctx.lev).orden.slice(saltar, saltar + n).map(x => ({ aid: x.a.id, nombre: x.a.nombre, kg: x.kg, n: x.n, lev: ctx.lev }));
}

/** Opciones de contexto de una tarima: sesiones, flights de cada una y levantamientos que compiten. */
export function opcionesContexto(meet, plataforma) {
  const l = (meet.atletas || []).filter(a => a.plataforma === plataforma && !C.inactivo(a));
  const sesiones = [...new Set(l.map(a => String(a.sesion || '1')))].sort((x, y) => x.localeCompare(y, 'es', { numeric: true }));
  const flights = Object.fromEntries(sesiones.map(s => [s, [...new Set(l.filter(a => String(a.sesion || '1') === s).map(a => a.grupo || 'A'))].sort()]));
  const levs = C.ORDEN_LEV.filter(x => l.some(a => levsDe(a).includes(x)));
  return { sesiones, flights, levs: levs.length ? levs : [...C.ORDEN_LEV] };
}

/**
 * Vivo nuevo de una tarima. Con `cambiar: true` el contexto es otro: se para el reloj, se limpian luces y votos
 * y se firma el contexto (otra mesa abierta lo sigue sola). Con `cambiar: false` solo se recalculan atleta y siguientes
 * (tras cambiar un peso) y el resto se conserva.
 */
export function vivoDeContexto(meet, plataforma, prev = {}, ctx, { cambiar = true, miId = 'panel', ahora = Date.now() } = {}) {
  const c = C.cola(delContexto(meet, plataforma, ctx), ctx.lev);
  const p = c.orden[0];
  const actual = p ? { aid: p.a.id, nombre: p.a.nombre, club: p.a.club, kg: p.kg, n: p.n, rack: p.a.rack?.[ctx.lev] ?? '', rec: C.recValido(p.a.intentos[ctx.lev][p.n].rec) } : null;
  const base = {
    ...prev, plataforma, sesion: ctx.sesion, grupo: ctx.grupo, lev: ctx.lev, ronda: c.ronda, actual,
    siguientes: c.orden.slice(1, 7).map(x => ({ aid: x.a.id, lev: ctx.lev, nombre: x.a.nombre, kg: x.kg, n: x.n })),
    turno: C.turnoDe(actual, ctx.lev), ts: ahora,
  };
  if (!cambiar) return base;
  const dur = prev.reloj?.duracion > 0 ? prev.reloj.duracion / 1000 : 60;
  return {
    ...base, reloj: R.relojNuevo(dur), relojHasta: null, votados: { izq: false, cen: false, der: false },
    luces: null, lucesTs: null, resultadoRec: null, sonido: null, siguienteHasta: null, siguienteDe: null, juzgado: null,
    ctx: { mesa: miId, ts: Math.max(ahora, (Number(prev.ctx?.ts) || 0) + 1) },
  };
}

/** Todo lo que enseña la tarjeta de una tarima: atleta, peso, reloj, veredicto, siguientes, contexto y estado de los puestos. */
export function resumenTarima(meet, plataforma, vivo, regie = null, ahora = Date.now()) {
  const e = estadoPlataforma(meet, plataforma, vivo || null, ahora);
  const ctx = contextoDe(meet, plataforma, vivo, ahora);
  const luces = estadoLuces(vivo, ahora);
  const act = e.actual ? { ...e.actual, kg: Number(meet.atletas?.find(a => a.id === e.actual.aid)?.intentos?.[e.lev || ctx.lev]?.[e.actual.n]?.kg ?? e.actual.kg) || e.actual.kg } : null;
  const enTarima = !!act;
  const act0 = (meet.atletas || []).filter(a => a.plataforma === plataforma && !C.inactivo(a));
  const pesados = act0.filter(estaPesado).length;
  const jueces = e.jueces.filter(j => j.conectado).length;
  return {
    plataforma, estado: e.estado, alertas: e.alertas, actual: act, lev: e.lev || ctx.lev, ctx, reloj: e.reloj, progreso: e.progreso,
    veredicto: luces.revelado ? luces.resultado : null, votados: POS.filter(p => luces.votados[p]).length,
    siguientes: siguientesDe(meet, plataforma, { ...ctx, lev: e.lev || ctx.lev }, { n: 3, saltar: enTarima ? 1 : 0 }),
    jueces: { conectados: jueces, total: 3, lista: e.jueces },
    pesados: { n: pesados, total: act0.length },
    transmision: { modo: regie?.modo === 'manual' ? 'manual' : 'auto', escena: regie?.escena || '' },
    ultimo: e.ultimo,
  };
}

/* ---------- Podios y eventos ---------- */

/** Mini podio por categoría: solo las que ya tienen algún total válido. [{ nombre, filas: [{ puesto, nombre, total, id }] }] */
export function podiosPorCategoria(meet, n = 3) {
  return C.clasificacion(meet.atletas || [], meet.federacion || '')
    .map(g => ({ nombre: g.nombre, filas: g.filas.filter(f => f.puesto && f.puesto <= n).map(f => ({ puesto: f.puesto, nombre: f.a.nombre, total: f.total, id: f.a.id })), de: g.filas.length }))
    .filter(g => g.filas.length);
}

/** Últimos eventos del meet, el más reciente primero. tono: 'ok' | 'mal' | ''. */
export function eventosRecientes(meet, n = 14) {
  return (meet.actividad || []).slice(-n).reverse().map(x => ({ ts: x.ts || 0, texto: String(x.texto || ''), tono: /· válido$/.test(x.texto || '') ? 'ok' : /· nulo$/.test(x.texto || '') ? 'mal' : '' }));
}
