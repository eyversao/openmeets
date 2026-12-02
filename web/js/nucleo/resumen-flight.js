/* ============================================================
   OPENMEETS — Resumen al terminar un levantamiento de un flight (núcleo puro, sin DOM)
   Cuando nadie del flight tiene ya intentos pendientes en ese levantamiento: por categoría, los 3 primeros con su mejor
   marca del levantamiento y su subtotal (o total, si es el último levantamiento), más los datos destacados del flight.
   ============================================================ */

import * as C from './competencia.js';

const claveCat = a => C.etiquetaCategoria(a.division, a.sexo === 'F' ? 'F' : 'M', C.normalizarClase(a.clase) || C.claseDe(a.sexo, C.pesoDe(a), a.division) || 'Sin categoría', C.sufijoCategoria(a));
const levsDe = a => a.levantes || C.ORDEN_LEV;

/** Copia de la lista con el intento juzgado { aid, n, kg, r } ya puesto (el meet puede no haberlo guardado aún). */
const conJuzgado = (atletas, lev, j) => (!j ? atletas : atletas.map(a => (a.id !== j.aid ? a
  : { ...a, intentos: { ...a.intentos, [lev]: (a.intentos?.[lev] || []).map((i, k) => (k === j.n ? { ...i, kg: Number(j.kg) > 0 ? Number(j.kg) : i.kg, r: j.r } : i)) } })));

/**
 * @param atletas del meet
 * @param o { plataforma, sesion, grupo, lev, juzgado?: { aid, n (0-2), kg, r (1|-1) } }
 * @returns null si el flight aún tiene intentos con peso sin juzgar en `lev` (o no hay nada decidido); si no:
 *   { clave, sesion, grupo, lev, levNombre, final, categorias: [{ nombre, filas: [{ aid, nombre, club, pais, puesto, mejor, subtotal }] }],
 *     datos: { atletas, intentos, validos, pct, records, mejor: { nombre, pais, kg } | null } }
 * shortcut: un 3.er intento sin peso declarado no bloquea el resumen (solo cuentan los que tienen peso), y el 4.º intento no entra; subir si la mesa lo pide.
 */
export function resumenFlight(atletas = [], { plataforma = '', sesion = '', grupo = '', lev, juzgado = null } = {}) {
  if (!C.ORDEN_LEV.includes(lev)) return null;
  const todos = conJuzgado(atletas, lev, juzgado);
  const flight = C.delGrupo(todos, { plataforma, sesion, grupo }).filter(a => !C.inactivo(a) && levsDe(a).includes(lev));
  if (!flight.length) return null;
  if (flight.some(a => (a.intentos?.[lev] || []).some(i => i.r == null && Number(i.kg) > 0))) return null;

  const hasta = a => levsDe(a).filter(l => C.ORDEN_LEV.indexOf(l) <= C.ORDEN_LEV.indexOf(lev));
  const subtotal = a => hasta(a).reduce((s, l) => s + C.mejor(a, l), 0);
  const entran = flight.filter(a => hasta(a).every(l => C.mejor(a, l) > 0));
  const porCat = new Map();
  entran.forEach(a => { const k = claveCat(a); porCat.set(k, [...(porCat.get(k) || []), a]); });
  const categorias = [...porCat.entries()].sort((x, y) => x[0].localeCompare(y[0])).map(([nombre, l]) => ({
    nombre,
    filas: l.sort((x, y) => subtotal(y) - subtotal(x) || (C.pesoDe(x) || 999) - (C.pesoDe(y) || 999) || (Number(x.lote) || 9999) - (Number(y.lote) || 9999)).slice(0, 3)
      .map((a, i) => ({ aid: a.id, nombre: a.nombre, club: a.club || '', pais: a.pais || '', puesto: i + 1, mejor: C.mejor(a, lev), subtotal: subtotal(a) })),
  }));

  let intentos = 0, validos = 0, records = 0, mejor = null;
  for (const a of flight) for (const i of (a.intentos?.[lev] || []).slice(0, 3)) {
    if (i.r !== 1 && i.r !== -1) continue;
    intentos++;
    if (i.r === 1) { validos++; if (C.recValido(i.rec)) records++; if (!mejor || Number(i.kg) > mejor.kg) mejor = { nombre: a.nombre, pais: a.pais || '', kg: Number(i.kg) }; }
  }
  if (!intentos) return null;
  const final = !flight.some(a => levsDe(a).some(l => C.ORDEN_LEV.indexOf(l) > C.ORDEN_LEV.indexOf(lev)));
  return {
    clave: [plataforma, sesion, grupo, lev].join('|'), sesion: String(sesion || ''), grupo: grupo || '', lev, levNombre: C.LEVANTES[lev], final, categorias,
    datos: { atletas: flight.length, intentos, validos, pct: Math.round((validos / intentos) * 100), records, mejor },
  };
}
