/* ============================================================
   OPENMEETS — «Pelea por el podio» (núcleo puro, sin DOM)
   Tras un intento válido: si cambia el orden del top 3 de su categoría, devuelve las filas con su puesto antes y después.
   Usa la misma clasificación que la mesa (total, luego peso corporal, luego lote).
   ============================================================ */

import * as C from './competencia.js';

/** Copia de la lista con el intento (lev, n) puesto en `r` (null = como antes de juzgarlo). */
const conIntento = (atletas, aid, lev, n, kg, r) => atletas.map(x => (x.id !== aid ? x
  : { ...x, intentos: { ...x.intentos, [lev]: (x.intentos?.[lev] || []).map((y, k) => (k === n ? { ...y, kg: Number(kg) > 0 ? Number(kg) : y.kg, r } : y)) } }));

const grupoDe = (atletas, aid) => C.clasificacion(atletas).find(g => g.filas.some(f => f.a.id === aid));

/**
 * `atletas` del meet, el atleta `aid` y su intento `n` (0 a 2) de `lev` con `kg`, ya juzgado válido (el meet puede o no tenerlo guardado).
 * Devuelve { categoria, quien, filas: [{ aid, nombre, club, pais, total, totalAntes, antes, despues }] } o null si el top 3 no cambia.
 * `antes`/`despues` son los puestos (null sin total); las filas van en el orden de después: el top 3 y, si alguien sale, él al final.
 */
export function peleaPodio(atletas = [], aid, lev, n, kg) {
  const a = atletas.find(x => x.id === aid);
  if (!a || !(n >= 0 && n <= 2) || !a.intentos?.[lev]?.[n]) return null;
  const antesG = grupoDe(conIntento(atletas, aid, lev, n, kg, null), aid), despuesG = grupoDe(conIntento(atletas, aid, lev, n, kg, 1), aid);
  if (!antesG || !despuesG) return null;
  const top = g => g.filas.filter(f => f.puesto && f.puesto <= 3).map(f => f.a.id);
  const tA = top(antesG), tD = top(despuesG);
  if (tA.join() === tD.join()) return null;
  const puesto = (g, id) => g.filas.find(f => f.a.id === id)?.puesto ?? null;
  const fila = id => { const f = despuesG.filas.find(x => x.a.id === id), t0 = antesG.filas.find(x => x.a.id === id); return { aid: id, nombre: f.a.nombre, club: f.a.club || '', pais: f.a.pais || '', total: f.total, totalAntes: t0?.total ?? 0, antes: puesto(antesG, id), despues: puesto(despuesG, id) }; };
  const salen = tA.filter(id => !tD.includes(id));
  return { categoria: despuesG.nombre, quien: aid, filas: [...tD, ...salen].map(fila) };
}
