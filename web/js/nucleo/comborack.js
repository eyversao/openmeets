// OpenMeets · comborack (t = traductor que inyecta la vista; aquí solo claves en español) por atleta y levantamiento (pura, sin DOM). Se guarda en atleta.comborack = { S: { modo, texto }, B: { modo, texto, seg } }.
// Lo viejo sigue valiendo: sin `comborack` el modo es 'normal' (ganchos arriba) y la altura sigue en atleta.rack.
import { MODOS_COMBO } from './validar.js';

export { MODOS_COMBO };
export const NOMBRE_COMBO = { normal: 'Normal', ambos: 'Ambos', izq: 'Izq.', der: 'Der.', personalizado: 'Personalizado' };

// Abatir el comborack solo existe en sentadilla: en banca el modo es siempre 'normal' (solo altura y seguros).
export const comboDe = (a, lev) => { const c = a?.comborack?.[lev]; return { modo: lev === 'S' && MODOS_COMBO.includes(c?.modo) ? c.modo : 'normal', texto: c?.texto || '', seg: c?.seg ?? null }; };

/** «abatido ambos lados», «abatido izq.»… ('' si es normal: nada que avisar). */
export const textoCombo = (a, lev, t = x => x) => textoModo(comboDe(a, lev), t);
export function textoModo({ modo, texto }, t = x => x) {
  return { normal: '', ambos: t('abatido ambos lados'), izq: t('abatido izq.'), der: t('abatido der.'), personalizado: texto || t('abatido personalizado') }[modo];
}

/** «Rack 12 · abatido ambos lados · seguros 4» o '' si no hay nada. */
export function lineaRack(a, lev, t = x => x) {
  const { seg } = comboDe(a, lev);
  return [a?.rack?.[lev] ? `${t('Rack')} ${a.rack[lev]}` : '', textoCombo(a, lev, t), lev === 'B' && seg != null ? `${t('seguros')} ${seg}` : ''].filter(Boolean).join(' · ');
}

/** Cambia el comborack de un levantamiento sin tocar el resto; 'normal' sin texto ni seguros lo borra. */
export function ponerCombo(a, lev, cambio) {
  const c = { ...comboDe(a, lev), ...cambio };
  const e = {};
  if (c.modo !== 'normal') e.modo = c.modo;
  if (c.modo === 'personalizado' && c.texto) e.texto = String(c.texto).slice(0, 40);
  if (lev === 'B' && c.seg != null) e.seg = c.seg;
  const todo = { ...(a.comborack || {}) };
  if (Object.keys(e).length) todo[lev] = e; else delete todo[lev];
  if (Object.keys(todo).length) a.comborack = todo; else delete a.comborack;
  return a;
}
