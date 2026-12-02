/* ============================================================
   OPENMEETS — Repetición instantánea: lógica común de la cámara (/meets/:id/camara), el HUD y la ficha pública
   La clave de un clip es la del turno del vivo: «<aid>_<lev>_<n>». El servidor (Node y Rust) guarda y sirve los vídeos.
   ============================================================ */

/** Cada grabadora vive VIDA_MS y la otra arranca DESFASE_MS después: siempre hay una con 15-30 s de vídeo (búfer circular). */
export const VIDA_MS = 30000, DESFASE_MS = 15000, MIN_ATRAS_MS = 12000;
export const MAX_BYTES = 40 * 1024 * 1024;
export const claveRepeticion = (aid, lev, n) => (aid && ['S', 'B', 'D'].includes(lev) && [0, 1, 2].includes(Number(n)) ? `${aid}_${lev}_${Number(n)}` : '');
const base = () => String(globalThis.__OPENMEETS_BASE__ || '').replace(/\/+$/, ''); // igual que api.js
export const urlRepeticion = (id, clave) => `${base()}/api/meets/${encodeURIComponent(id)}/repeticion/${encodeURIComponent(clave)}`;

/**
 * Qué grabadora guarda el clip. `arranques` = ms en que empezó cada una. Se quiere que el clip empiece en «Barra cargada»
 * (`inicio`), pero con al menos MIN_ATRAS_MS y como mucho lo que dura una grabadora: gana la MÁS RECIENTE que empezó antes
 * de ese punto; si ninguna llega tan atrás, la más antigua (los últimos ~20 s). Devuelve el índice o -1.
 */
export function elegirGrabadora(arranques, inicio, ahora) {
  if (!arranques.length) return -1;
  const meta = Math.min(ahora - MIN_ATRAS_MS, Number.isFinite(inicio) ? inicio : ahora);
  let mejor = -1;
  arranques.forEach((t, i) => { if (t <= meta && (mejor < 0 || t > arranques[mejor])) mejor = i; });
  if (mejor >= 0) return mejor;
  return arranques.reduce((m, t, i) => (t < arranques[m] ? i : m), 0);
}

/** Lista pública de clips del meet: [{ clave, aid, lev, n, tipo, bytes, ts }]. En la nube o sin servidor, []. */
export async function listarRepeticiones(id, f = globalThis.fetch) {
  try {
    const r = await f(`${base()}/api/meets/${encodeURIComponent(id)}/repeticiones`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j?.repeticiones) ? j.repeticiones : [];
  } catch { return []; }
}

/** Sube el clip. `codigo` = código de jueces (si el equipo no es el del organizador). Devuelve { ok, estado?, error? }. */
export async function subirRepeticion(id, clave, blob, { codigo = '', f = globalThis.fetch } = {}) {
  if (blob.size > MAX_BYTES) return { ok: false, error: 'El clip pesa más de 40 MB' };
  const tipo = String(blob.type).startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
  try {
    const r = await f(urlRepeticion(id, clave), { method: 'PUT', body: blob, credentials: 'same-origin', headers: { 'Content-Type': tipo, ...(codigo ? { 'X-Codigo-Juez': codigo } : {}) } });
    if (r.ok) return { ok: true };
    let error = ''; try { error = (await r.json())?.error || ''; } catch { /* sin cuerpo */ }
    return { ok: false, estado: r.status, error };
  } catch { return { ok: false, estado: 0, error: '' }; }
}
