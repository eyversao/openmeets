/* ============================================================
   OPENMEETS — Declaración de intentos desde el teléfono del coach o del atleta
   Reglas puras (sin red ni pantalla): las usan el servidor Node, el servidor Rust (port en nativo/src/declaraciones.rs),
   la vista del coach y la mesa. Una declaración es «quiero este peso en este intento».
   ============================================================ */

import { ORDEN_LEV, inactivo, pesoMinimo, bloqueoCambioPeso } from './competencia.js';
import { perfilDe } from './federaciones.js';

export const INCREMENTO = 2.5;
export const PLAZO_MS = 60000;           // minuto para declarar el siguiente intento, contado desde la decisión del anterior
export const MAX_CAMBIOS_D3 = 2;         // tercer peso muerto: como mucho 2 cambios (reglamento IPF)
/** Salto mínimo (kg) de un intento de récord en esa federación: 0,5 en IPF, IPL, USPA y WRPF (sus reglamentos; ver federaciones.js), 2,5 en las demás. */
export const pasoRecord = fed => Math.min(INCREMENTO, perfilDe(fed || 'IPF').pasoRecord);
export const MODOS = ['mesa', 'auto', 'apagada'];
export const NOMBRE_MODO = { mesa: 'La mesa aprueba cada declaración', auto: 'Se aplican solas (la mesa recibe un aviso)', apagada: 'Desactivadas' };

const entero = x => Math.abs(x - Math.round(x)) < 1e-6;

/** Índice del primer intento sin decisión (0-2) de un levantamiento; -1 si ya están los tres. */
export function primerPendiente(a, lev) {
  const l = a?.intentos?.[lev] || [];
  for (let n = 0; n < 3; n++) if (!l[n] || l[n].r === null || l[n].r === undefined) return n;
  return -1;
}

/** El siguiente intento de un atleta: { lev, n, kg } o null si terminó. Con `lev`, solo ese levantamiento. */
export function siguienteIntento(a, lev) {
  for (const l of lev ? [lev] : (a?.levantes || ORDEN_LEV)) {
    const n = primerPendiente(a, l);
    if (n >= 0) return { lev: l, n, kg: a.intentos?.[l]?.[n]?.kg ?? null };
  }
  return null;
}

/** Milisegundos que quedan del minuto de declaración de este atleta (0 si no corre o ya pasó; null si no hay plazo para él). */
export function plazoRestante(vivo, aid, ahora = Date.now()) {
  if (!vivo?.siguienteHasta || vivo.juzgado?.aid !== aid) return null;
  return Math.max(0, Number(vivo.siguienteHasta) - ahora);
}

/** Dónde está el atleta respecto a la tarima: 'tarima' (en el plataforma ahora) | 'siguiente' (próximo en la cola) | 'cola' | 'fuera'. */
export function posicionEnTarima(vivo, aid) {
  if (vivo?.actual?.aid === aid) return 'tarima';
  if ((vivo?.siguientes || [])[0]?.aid === aid) return 'siguiente';
  return (vivo?.siguientes || []).some(s => s.aid === aid) ? 'cola' : 'fuera';
}

/**
 * ¿Puede pedirse este peso para este intento?
 * @param {{ meet: object, atleta: object, lev: string, n: number, kg: number, ahora?: number, vivo?: object, mesa?: boolean }} p
 *   `vivo`: lo publicado por la mesa para la tarima del atleta. Con `mesa: true` (la mesa acepta) no se aplican el plazo ni el bloqueo de tarima.
 * @returns {{ ok: true, kg: number, cambio: boolean } | { ok: false, motivo: string }}
 */
export function validarDeclaracion({ meet, atleta: a, lev, n, kg, ahora = Date.now(), vivo = null, mesa = false }) {
  const no = motivo => ({ ok: false, motivo });
  if (!a) return no('No encuentro a ese atleta');
  if (meet?.cerrado) return no('El meet ya terminó');
  if (!ORDEN_LEV.includes(lev) || !(a.levantes || ORDEN_LEV).includes(lev)) return no('Ese atleta no compite en ese levantamiento');
  if (inactivo(a)) return no('Este atleta está retirado o no se presentó');
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg <= 0 || kg > 1000) return no('Escribe un peso válido');
  if (!Number.isInteger(n) || n !== primerPendiente(a, lev)) return no('Solo puedes declarar el siguiente intento de ese levantamiento');
  const i = a.intentos?.[lev]?.[n] || { kg: null };
  const paso = i.rec ? pasoRecord(meet?.federacion) : INCREMENTO;
  if (!entero(kg / paso)) return no(`El peso debe ir de ${paso} en ${paso} kg`);
  const bloqueo = bloqueoCambioPeso(i, kg, pesoMinimo(a, lev, n));
  if (bloqueo) return no(bloqueo);
  if (Number(i.kg) === kg) return no('Ese peso ya está declarado');
  const cambio = Number(i.kg) > 0;
  if (cambio && lev === 'D' && n === 2 && (i.cambios || 0) >= MAX_CAMBIOS_D3) return no(`El tercer peso muerto admite ${MAX_CAMBIOS_D3} cambios como máximo`);
  if (!mesa) {
    if (vivo?.actual?.aid === a.id && vivo.lev === lev && vivo.actual.n === n) return no('Ya está llamado a la tarima: pide el cambio a la mesa');
    if (vivo?.lev === lev && vivo.juzgado?.aid === a.id && n === Number(vivo.juzgado.n) + 1 && plazoRestante(vivo, a.id, ahora) === 0) return no('Pasó el minuto para declarar: pide el cambio a la mesa');
  }
  return { ok: true, kg, cambio };
}

/** Pone el peso en el intento (crea los intentos que falten) y cuenta el cambio. Devuelve el peso anterior. */
export function aplicarDeclaracion(a, lev, n, kg) {
  const l = ((a.intentos ||= {})[lev] ||= []);
  while (l.length <= n) l.push({ kg: null, r: null, rec: false, alFinal: false });
  const i = l[n], antes = i.kg ?? null;
  if (i.kg > 0 && kg !== i.kg) i.cambios = (i.cambios || 0) + 1;
  i.kg = kg;
  return antes;
}

/** Texto de un código de coach para la URL del teléfono. */
export const urlCoach = (origen, meetId, codigo) => `${String(origen).replace(/\/+$/, '')}/meets/${encodeURIComponent(meetId)}/coach?c=${encodeURIComponent(codigo)}`;

/** Saca el código de lo que se escanea o se pega: una URL de coach (`?c=`) o el código suelto. */
export function codigoDeTexto(texto) {
  const s = String(texto ?? '').trim();
  const m = s.match(/[?&]c=([A-Za-z0-9-]+)/);
  const c = (m ? m[1] : s).toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z0-9]{6,12}$/.test(c) ? c : '';
}

/** Códigos del coach: sin 0/O, 1/I/L ni letras que se confunden. */
export const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
