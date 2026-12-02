/* ============================================================
   OPENMEETS — Programa del día (puro): sesiones, flights y su reparto.
   Una sesión es un bloque con fecha, hora y plataforma; el atleta apunta a ella con `sesion` (id) y a su flight con `grupo`.
   ============================================================ */

import { inactivo, pesoDe } from './competencia.js';
import { EQUIPOS, equipoCat } from './federaciones.js';

export const MAX_FLIGHT = 14;
const letra = i => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(65 + (i % 26)) + Math.floor(i / 26));
const claseNum = c => { const s = String(c || ''), v = parseFloat(s.replace(/[^0-9.]/g, '')); return Number.isNaN(v) ? 9999 : s[0] === '+' ? 1000 + v : v; };

/** Atletas de una sesión (por id), activos o no. */
export const deSesion = (atletas, sesionId) => atletas.filter(a => String(a.sesion) === String(sesionId));

/** Sesiones del meet; un id que usan los atletas y no está definido aparece como sesión implícita. */
export function sesionesDe(meet) {
  const def = meet?.sesiones || [];
  const ids = new Set(def.map(s => String(s.id)));
  const extra = [...new Set((meet?.atletas || []).map(a => String(a.sesion || '')).filter(s => s && !ids.has(s)))].sort();
  return [...def, ...extra.map(id => ({ id, nombre: `Sesión ${id}`, fecha: '', hora: '', plataforma: '', implicita: true }))];
}

/**
 * Reparte los atletas activos en flights de hasta `max`, parejos y sin mezclar categorías más de lo necesario:
 * mujeres primero, raw antes que equipado, de la clase más liviana a la más pesada y por peso corporal.
 * @returns {{ flights: string[], asignacion: Record<string,string> }}
 */
export function sugerirFlights(atletas, { max = MAX_FLIGHT, usadas = [] } = {}) {
  const lista = atletas.filter(a => !inactivo(a)).sort((x, y) => (x.sexo === 'F' ? 0 : 1) - (y.sexo === 'F' ? 0 : 1)
    || EQUIPOS.indexOf(equipoCat(x.equipamiento)) - EQUIPOS.indexOf(equipoCat(y.equipamiento))
    || claseNum(x.clase) - claseNum(y.clase) || pesoDe(x) - pesoDe(y) || String(x.nombre).localeCompare(String(y.nombre), 'es'));
  if (!lista.length) return { flights: [], asignacion: {} };
  const n = Math.ceil(lista.length / Math.max(1, Math.floor(max) || MAX_FLIGHT));
  const libres = [];
  for (let i = 0; libres.length < n; i++) if (!usadas.includes(letra(i))) libres.push(letra(i));
  const base = Math.floor(lista.length / n), extra = lista.length % n, asignacion = {};
  let k = 0;
  libres.forEach((l, i) => { for (let j = 0; j < base + (i < extra ? 1 : 0); j++) asignacion[lista[k++].id] = l; });
  return { flights: libres, asignacion };
}

/** Flights de una sesión: [{ flight, atletas (activos, por lote), total (con retirados), llenos }]. `llenos` = pasa del máximo. */
export function flightsDeSesion(atletas, sesionId, max = MAX_FLIGHT) {
  const por = new Map();
  for (const a of deSesion(atletas, sesionId)) { const k = a.grupo || ''; if (!por.has(k)) por.set(k, []); por.get(k).push(a); }
  return [...por.entries()].sort((x, y) => (x[0] === '') - (y[0] === '') || x[0].localeCompare(y[0])).map(([flight, l]) => {
    const activos = l.filter(a => !inactivo(a)).sort((x, y) => (Number(x.lote) || 9999) - (Number(y.lote) || 9999));
    return { flight, atletas: activos, total: l.length, llenos: activos.length > max };
  });
}

/** Categoría que corresponde al peso pesado si no es la inscrita: { clase, antes } o null. `clasePara(sexo, peso, division)` la da la federación. */
export function categoriaCorrecta(a, peso, clasePara) {
  const clase = clasePara(a.sexo, peso, a.division);
  return clase && a.clase && clase !== a.clase ? { clase, antes: a.clase } : null;
}
