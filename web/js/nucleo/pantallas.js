/* ============================================================
   OPENMEETS — Datos de las pantallas públicas (puro, sin DOM): cargadores, calentamiento,
   board, roster y ficha del atleta. Retirados y no presentados no salen en el orden; en roster y board salen marcados.
   ============================================================ */

import * as C from './competencia.js';
import { comboDe } from './comborack.js';
import { sesionesDe, flightsDeSesion, deSesion } from './programa.js';

const porLote = (x, y) => (Number(x.lote) || 9999) - (Number(y.lote) || 9999) || String(x.nombre).localeCompare(String(y.nombre), 'es');
const categoria = a => C.etiquetaCategoria(a.division, a.sexo === 'F' ? 'F' : 'M', a.clase, C.sufijoCategoria(a));
const fichaCorta = a => ({ id: a.id, nombre: a.nombre, club: a.club || '', categoria: categoria(a), peso: C.pesoDe(a) || null, lote: a.lote ?? null, plataforma: a.plataforma || '', estado: a.estado || 'activo' });

/** Intentos del levantamiento que aún faltan (sin decidir y no pasados). */
export const barrasFaltan = (a, lev) => (a.intentos?.[lev] || []).slice(0, 3).filter(i => i && i.r === null && !(i.kg !== null && Number(i.kg) === 0)).length;

/** Flight en curso: el del vivo; si no hay, el primero con atletas sin terminar. { sesion, grupo } */
export function flightActual(meet, vivo, plataforma = '') {
  const atletas = (meet?.atletas || []).filter(a => !plataforma || a.plataforma === plataforma);
  if (vivo?.sesion && vivo?.grupo) return { sesion: String(vivo.sesion), grupo: vivo.grupo };
  for (const s of sesionesDe(meet)) for (const f of flightsDeSesion(atletas, s.id)) if (f.atletas.some(a => !C.atletaTermino(a))) return { sesion: String(s.id), grupo: f.flight };
  return { sesion: '', grupo: '' };
}

/** Flight que sigue al actual (misma sesión, o la primera de la siguiente). { sesion, grupo, atletas } o null. */
export function siguienteFlight(meet, actual, plataforma = '') {
  const atletas = (meet?.atletas || []).filter(a => !plataforma || a.plataforma === plataforma);
  const lista = sesionesDe(meet).flatMap(s => flightsDeSesion(atletas, s.id).filter(f => f.atletas.length).map(f => ({ sesion: String(s.id), grupo: f.flight, atletas: f.atletas.length })));
  const i = lista.findIndex(f => f.sesion === actual.sesion && f.grupo === actual.grupo);
  return (i >= 0 ? lista[i + 1] : lista[0]) || null;
}

/** Calentamiento: el flight en orden de salida con las barras que faltan a cada uno, y el flight que sigue. */
export function calentamiento(meet, vivo, plataforma = '') {
  const lev = vivo?.lev || 'S';
  const f = flightActual(meet, vivo, plataforma);
  const lista = C.delGrupo(meet?.atletas || [], { plataforma, sesion: f.sesion, grupo: f.grupo });
  const c = C.cola(lista, lev);
  const fila = (a, kg, n) => ({ id: a.id, nombre: a.nombre, kg, n, rack: a.rack?.[lev] || '', combo: comboDe(a, lev), barras: barrasFaltan(a, lev) });
  const orden = c.orden.map(x => fila(x.a, x.kg, x.n));
  const sinPeso = c.sinPeso.map(a => fila(a, null, c.ronda));
  const vistos = new Set([...orden, ...sinPeso].map(x => x.id));
  const despues = lista.filter(a => !C.inactivo(a) && !vistos.has(a.id) && (a.levantes || C.ORDEN_LEV).includes(lev)).sort(porLote).map(a => fila(a, null, null));
  return { lev, ...f, orden, sinPeso, despues, siguiente: siguienteFlight(meet, f, plataforma) };
}

/** Quien levanta, quien sigue y si cambia el peso o el rack. */
export function cargadores(meet, vivo) {
  const lev = vivo?.lev || '';
  const a = vivo?.actual || null;
  const atletas = meet?.atletas || [];
  const de = s => (s.aid ? atletas.find(x => x.id === s.aid) : atletas.find(x => x.nombre === s.nombre && (!vivo?.plataforma || x.plataforma === vivo.plataforma)));
  const rackDe = s => (s.aid ? atletas.find(x => x.id === s.aid) : atletas.find(x => x.nombre === s.nombre && (!vivo?.plataforma || x.plataforma === vivo.plataforma)))?.rack?.[s.lev || lev] || '';
  const s = (vivo?.siguientes || [])[0];
  const actual = a ? { nombre: a.nombre, kg: Number(a.kg) || 0, rack: a.rack || atletas.find(x => x.id === a.aid)?.rack?.[lev] || '', combo: comboDe(atletas.find(x => x.id === a.aid), lev) } : null;
  const siguiente = s ? { aid: s.aid, nombre: s.nombre, kg: Number(s.kg) || 0, n: s.n, rack: rackDe(s), combo: comboDe(de(s), s.lev || lev) } : null;
  const cambiaPeso = !!(actual && siguiente && siguiente.kg !== actual.kg), cambiaRack = !!(actual && siguiente && String(siguiente.rack) !== String(actual.rack)) || (!!(actual && siguiente) && siguiente.combo.modo !== actual.combo.modo);
  return { lev, actual, siguiente, cambiaPeso, cambiaRack, cambia: cambiaPeso || cambiaRack };
}

/** Filas del board: los del flight/sesión (o todos) con intentos coloreados, subtotal, total y puesto en su categoría. */
export function filasBoard(meet, { plataforma = '', sesion = '', grupo = '' } = {}, formula = meet?.formula || 'GL') {
  const todos = meet?.atletas || [];
  const puestos = new Map(C.clasificacion(todos).flatMap(g => g.filas.map(f => [f.a.id, f.puesto])));
  return C.delGrupo(todos, { plataforma, sesion, grupo }).sort((x, y) => (C.inactivo(x) - C.inactivo(y)) || porLote(x, y)).map(a => {
    const levs = (a.levantes || C.ORDEN_LEV).map(lev => ({
      lev, mejor: C.mejor(a, lev),
      intentos: [0, 1, 2].map(n => { const i = a.intentos?.[lev]?.[n]; const kg = Number(i?.kg) || 0; return { kg, estado: !kg ? 'vacio' : i.r === 1 ? 'bueno' : i.r === -1 ? 'nulo' : 'pendiente' }; }),
    }));
    return { id: a.id, nombre: a.nombre, categoria: categoria(a), peso: C.pesoDe(a) || null, estado: a.estado || 'activo', levs, subtotal: levs.reduce((s, l) => s + l.mejor, 0), total: C.total(a), puntos: C.puntos(a, formula), puesto: puestos.get(a.id) ?? null };
  });
}

/** Roster por horario: sesiones → flights → atletas (con estado). Solo salen sesiones con gente. */
export function rosterPorHorario(meet) {
  const atletas = meet?.atletas || [];
  return sesionesDe(meet).map(s => {
    const por = new Map();
    for (const a of deSesion(atletas, s.id)) { const k = a.grupo || ''; if (!por.has(k)) por.set(k, []); por.get(k).push(a); }
    const flights = [...por.entries()].sort((x, y) => x[0].localeCompare(y[0])).map(([flight, l]) => ({ flight, atletas: l.sort(porLote).map(fichaCorta) }));
    return { ...s, flights };
  }).filter(s => s.flights.length);
}

/** Roster por división: «Open · Mujeres · 63 kg» → atletas por nombre. */
export function rosterPorDivision(meet) {
  const por = new Map();
  for (const a of meet?.atletas || []) { const k = categoria(a); if (!por.has(k)) por.set(k, []); por.get(k).push(a); }
  return [...por.entries()].sort((x, y) => x[0].localeCompare(y[0], 'es', { numeric: true })).map(([nombre, l]) => ({ nombre, atletas: l.sort((x, y) => String(x.nombre).localeCompare(String(y.nombre), 'es')).map(fichaCorta) }));
}

/** Ficha pública: datos, sesión, lugar en la cola del primer levantamiento con turno, intentos y puesto. null si no existe. */
export function fichaAtleta(meet, aid, formula = meet?.formula || 'GL') {
  const a = (meet?.atletas || []).find(x => x.id === aid);
  if (!a) return null;
  const sesion = sesionesDe(meet).find(s => String(s.id) === String(a.sesion)) || null;
  const flight = C.delGrupo(meet.atletas, { plataforma: a.plataforma, sesion: a.sesion, grupo: a.grupo });
  let salida = null;
  if (!C.inactivo(a)) for (const lev of (a.levantes || C.ORDEN_LEV)) {
    if (!barrasFaltan(a, lev)) continue;
    const o = C.cola(flight, lev).orden, pos = o.findIndex(x => x.a.id === a.id); // pos -1: ya cumplió la ronda y espera a los demás
    const n = a.intentos[lev].findIndex(i => i.r === null && !(i.kg !== null && Number(i.kg) === 0));
    salida = { lev, pos: pos >= 0 ? pos + 1 : null, de: o.length, kg: Number(a.intentos[lev][n].kg) || null, n };
    break;
  }
  const fila = filasBoard(meet, { plataforma: a.plataforma, sesion: a.sesion, grupo: a.grupo }, formula).find(f => f.id === aid);
  const g = C.clasificacion(meet.atletas).find(x => x.filas.some(f => f.a.id === aid));
  return { ...fichaCorta(a), sesion, grupo: a.grupo || '', salida, intentos: fila.levs, subtotal: fila.subtotal, total: fila.total, puntos: fila.puntos, puesto: fila.puesto, de: g?.filas.length || 0 };
}
