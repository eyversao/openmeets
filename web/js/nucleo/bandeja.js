/* ============================================================
   OPENMEETS — Bandeja de tarjetas para redes: qué tarjetas toca generar solas (lógica pura, se prueba en Node)
   `eventosTarjeta(atletas)` mira el meet y devuelve los hechos que merecen tarjeta, cada uno con una clave estable:
   quien llama guarda las claves ya vistas y genera solo las nuevas. Imagen: `crearTarjeta(tipo, meet, ref)` de vistas/tarjeta-render.js.
   ============================================================ */

import * as C from './competencia.js';
import { recordsConImagen } from './tarjeta-social.js';

export const TIPOS_BANDEJA = [
  { id: 'destacados', texto: 'Intentos válidos destacados' },
  { id: 'records', texto: 'Récords' },
  { id: 'podios', texto: 'Podios finales' },
];
/** Con menos válidos que esto en un levantamiento y sexo, «liderar» no destaca nada (el primero de la tanda siempre lidera). */
export const MIN_COMPARAR = 3;

/**
 * Intentos válidos que lideran el meet en su levantamiento y sexo (con al menos MIN_COMPARAR atletas con válido), sin los récords
 * (esos ya tienen su tarjeta). → [{ aid, lev, n, kg, nombre }]
 */
export function intentosDestacados(atletas = []) {
  const out = [];
  for (const lev of C.ORDEN_LEV) for (const sexo of ['F', 'M']) {
    const del = atletas.filter(a => (a.sexo === 'F' ? 'F' : 'M') === sexo);
    const validos = del.flatMap(a => (a.intentos?.[lev] || []).map((i, n) => ({ a, i, n })).filter(x => x.i?.r === 1 && Number(x.i.kg) > 0));
    if (new Set(validos.map(x => x.a.id)).size < MIN_COMPARAR) continue;
    const max = Math.max(...validos.map(x => Number(x.i.kg)));
    for (const x of validos) if (Number(x.i.kg) === max && !C.recValido(x.i.rec)) out.push({ aid: x.a.id, lev, n: x.n, kg: max, nombre: x.a.nombre });
  }
  return out;
}

/** Categorías con podio cerrado: todos sus atletas terminaron. → [nombre] */
export function podiosCerrados(atletas = []) {
  return C.clasificacion(atletas).filter(g => g.filas.length && g.filas.some(f => f.puesto) && g.filas.every(f => C.atletaTermino(f.a))).map(g => g.nombre);
}

/**
 * Hechos con tarjeta: [{ clave, tipo:'intento'|'record'|'podio', ref, titulo, grupo:'destacados'|'records'|'podios' }].
 * `activos` = qué grupos se piden (por defecto todos).
 */
export function eventosTarjeta(atletas = [], activos = { destacados: true, records: true, podios: true }) {
  const out = [];
  if (activos.destacados) for (const x of intentosDestacados(atletas)) out.push({ clave: `int:${x.aid}:${x.lev}:${x.n}:${x.kg}`, tipo: 'intento', ref: { aid: x.aid, lev: x.lev, n: x.n }, titulo: `${x.nombre} · ${C.LEVANTES[x.lev]} · ${x.kg} kg`, grupo: 'destacados' });
  if (activos.records) for (const r of recordsConImagen(atletas)) out.push({ clave: `rec:${r.aid}:${r.lev}:${r.kg}`, tipo: 'record', ref: { aid: r.aid, lev: r.lev }, titulo: `${r.nombre} · ${r.etiqueta} · ${C.LEVANTES[r.lev]} · ${r.kg} kg`, grupo: 'records', nombreBase: r.nombre });
  if (activos.podios) for (const c of podiosCerrados(atletas)) out.push({ clave: `pod:${c}`, tipo: 'podio', ref: { categoria: c }, titulo: c, grupo: 'podios' });
  return out;
}
