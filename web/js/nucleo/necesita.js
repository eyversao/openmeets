/* ============================================================
   OPENMEETS — «Necesita X kg» (puro): cuánto debe levantar el atleta en tarima para subir de puesto.
   Compara con los totales de hoy de su categoría (los rivales aún pueden mejorar) y con el desempate
   del reglamento: mayor total, luego menor peso corporal, luego menor lote.
   ============================================================ */

import * as C from './competencia.js';

const pesoO = a => C.pesoDe(a) || 999;
const loteO = a => Number(a.lote) || 9999;
/** ¿`yo` con total `tYo` queda por delante de `r` con `tR`? */
const gana = (yo, tYo, r, tR) => tYo > tR || (tYo === tR && (pesoO(yo) < pesoO(r) || (pesoO(yo) === pesoO(r) && loteO(yo) < loteO(r))));

/**
 * @param {object[]} atletas  todos los del meet.
 * @param {string} aid  atleta en tarima.
 * @param {string} lev  'S' | 'B' | 'D'.
 * @param {number} n  intento en tarima (0 a 2).
 * @param {number} kg  peso de ese intento.
 * @param {{ paso?: number }} opc  `paso`: lo mínimo que se puede subir un peso (para ganar un desempate que se pierde).
 * @returns {null | { puesto: number|null, de: number, valido: number|null, ultimo: boolean,
 *   metas: { meta: 'ganar'|'podio'|'subir', rival: string, kg: number|null, alcanza: boolean, puesto: number }[] }}
 *   `kg` de cada meta: peso mínimo (múltiplo de `paso`) que, si sale válido, la cumple; null si es imposible (nulo previo en otro levantamiento).
 *   `alcanza`: el peso de este intento ya la cumple. `ultimo`: es su último intento del meet. null si el intento ya se juzgó o no hay peso.
 */
export function necesita(atletas = [], aid, lev, n, kg, { paso = 0.5 } = {}) {
  const a = atletas.find(x => x.id === aid), i = a?.intentos?.[lev]?.[n];
  const peso = Number(kg || i?.kg);
  if (!a || !i || i.r != null || n > 2 || !(peso > 0)) return null;
  const grupo = C.clasificacion(atletas).find(g => g.filas.some(f => f.a.id === aid));
  if (!grupo) return null;
  const rivales = grupo.filas.filter(f => f.a.id !== aid && f.total > 0).map(f => ({ a: f.a, total: f.total }));
  const tYo = C.total(a);
  const delante = rivales.filter(r => !gana(a, tYo, r.a, r.total));
  const puesto = tYo > 0 ? delante.length + 1 : null;
  const base = (a.levantes || C.ORDEN_LEV).filter(l => l !== lev).reduce((s, l) => s + C.mejor(a, l), 0);
  const mejorLev = C.mejor(a, lev);
  // Un nulo previo en otro levantamiento deja el total en 0: ningún peso lo arregla.
  const virtual = { ...a, intentos: { ...a.intentos, [lev]: a.intentos[lev].map((y, k) => (k === n ? { ...y, kg: peso, r: 1 } : y)) } };
  const posible = C.total(virtual) > 0;
  const puestoSi = k => 1 + rivales.filter(r => !gana(a, base + Math.max(mejorLev, k), r.a, r.total)).length;

  const meta = (tipo, r, p) => {
    const objetivo = gana(a, r.total, r.a, r.total) ? r.total : r.total + paso;
    const kgNec = posible ? Math.ceil(Math.max(objetivo - base, 0) / paso - 1e-9) * paso : null;
    return { meta: tipo, rival: r.a.nombre, kg: kgNec, alcanza: kgNec != null && kgNec <= peso, puesto: p };
  };
  const metas = [];
  if (puesto !== 1 && rivales.length) metas.push(meta('ganar', rivales[0], 1));
  if ((puesto === null || puesto > 3) && rivales[2]) metas.push(meta('podio', rivales[2], 3));
  if (puesto !== 1 && delante.length > 1) metas.push(meta('subir', delante[delante.length - 1], delante.length));
  // Sin repetir rival: si «subir» apunta al mismo que «podio» o «ganar», basta la meta mayor.
  const vistos = new Set();
  const unicas = metas.filter(m => (vistos.has(m.rival) ? false : vistos.add(m.rival)));
  const levs = a.levantes || C.ORDEN_LEV;
  return { puesto, de: grupo.filas.length, valido: posible ? puestoSi(peso) : null, ultimo: n === 2 && lev === levs[levs.length - 1], metas: unicas };
}
