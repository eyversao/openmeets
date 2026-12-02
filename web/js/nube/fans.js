/* OpenMeets (nube) · cuenta del seguidor: seguir atletas y «me gusta» exigen iniciar sesión con Google (Firebase Auth), solo en la versión en línea.
   Datos: usuarios/{uid}/siguiendo/{meet}_{atleta} (privado) · meets/{id}/megusta/{atleta}_{uid} (el propio) · meets/{id}/conteo/{atleta} {n} (público; reglas: ±1 junto al me gusta).
   En modo local no hay cuentas: `est.nube` es false y la interfaz solo explica cómo entrar. Nada de esto baja Firebase en local. */
import { detectarNube } from './modo.js';

const LEGADO = 'openmeets.siguiendo'; // lo que se guardaba antes en el navegador: se migra al iniciar sesión
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;

export const est = { nube: null, db: null, config: null, usuario: null, seguidos: new Map(), likes: new Map(), conteos: new Map() };
export const seguidosDe = m => est.seguidos.get(m) || new Set();
export const likesDe = m => est.likes.get(m) || new Set();
export const conteoDe = (m, aid) => est.conteos.get(m)?.get(aid) || 0;

async function cargar(meetId) {
  const { db, usuario } = est;
  try { est.conteos.set(meetId, new Map((await db.list(`meets/${meetId}/conteo`)).map(f => [f.id, Number(f.d.n) || 0]))); } catch { /* sin contadores la página funciona */ }
  if (!usuario) return;
  const [s, l] = await Promise.all([
    db.list(`usuarios/${usuario.uid}/siguiendo`, { donde: [['meet', '==', meetId]] }),
    db.list(`meets/${meetId}/megusta`, { donde: [['uid', '==', usuario.uid]] }),
  ]);
  est.seguidos.set(meetId, new Set(s.map(f => f.d.aid)));
  est.likes.set(meetId, new Set(l.map(f => f.d.aid)));
}

/** Detecta la nube, la sesión y carga lo del meet. Nunca lanza: sin red la página sigue y el intento de seguir avisará. */
export async function iniciar(meetId) {
  try {
    if (est.nube === null) { est.config = await detectarNube(); est.nube = !!est.config; }
    if (!est.nube) return est;
    est.db ||= await (await import('./bd.js')).obtenerBd(est.config);
    est.usuario = await est.db.usuario();
    if (meetId) await cargar(meetId);
  } catch { /* sin conexión */ }
  return est;
}

/** Los seguidos que había en este navegador pasan a la cuenta (una vez; si falla se conservan). */
async function migrar() {
  let viejo;
  try { viejo = JSON.parse(localStorage.getItem(LEGADO) || '{}'); } catch { return; }
  const ts = Date.now();
  const ops = Object.entries(viejo || {}).flatMap(([m, l]) => (ID.test(m) && Array.isArray(l) ? l.filter(a => typeof a === 'string' && ID.test(a)).map(a => ({ op: 'set', ruta: `usuarios/${est.usuario.uid}/siguiendo/${m}_${a}`, datos: { meet: m, aid: a, ts } })) : []));
  if (ops.length) await est.db.lote(ops);
  try { localStorage.removeItem(LEGADO); } catch { /* sin almacenamiento */ }
}

/** Ventana de Google. Devuelve el usuario o null si la cerró. Llamar desde un clic. */
export async function entrar(meetId) {
  const g = await import('../cuenta.js');
  try { await g.entrarConGoogle(est.config); } catch (e) { if (g.cancelado(e)) return null; throw e; }
  await est.db.enlazarAuth(); est.db.recordarSesion(true);
  est.usuario = await est.db.usuario();
  if (!est.usuario) return null;
  try { await migrar(); } catch { /* se reintenta en el siguiente inicio de sesión */ }
  if (meetId) await cargar(meetId).catch(() => {});
  return est.usuario;
}

export async function salir() {
  try { await est.db?.salir(); } catch { /* ya salió */ }
  est.usuario = null; est.seguidos.clear(); est.likes.clear();
}

/** Seguir / dejar de seguir (documento propio). Devuelve si ahora lo sigue. */
export async function alternarSeguir(meetId, aid) {
  const ruta = `usuarios/${est.usuario.uid}/siguiendo/${meetId}_${aid}`, s = new Set(seguidosDe(meetId)), ya = s.has(aid);
  if (ya) await est.db.del(ruta); else await est.db.set(ruta, { meet: meetId, aid, ts: Date.now() });
  ya ? s.delete(aid) : s.add(aid);
  est.seguidos.set(meetId, s);
  return !ya;
}

/** Me gusta / quitarlo: el documento propio y el contador cambian en el mismo lote (las reglas exigen las dos cosas). */
export async function alternarLike(meetId, aid) {
  const { db, usuario } = est, ya = likesDe(meetId).has(aid), ruta = `meets/${meetId}/megusta/${aid}_${usuario.uid}`;
  await db.lote([
    ya ? { op: 'del', ruta } : { op: 'set', ruta, datos: { aid, uid: usuario.uid, ts: Date.now() } },
    { op: 'set', ruta: `meets/${meetId}/conteo/${aid}`, datos: { n: db.inc(ya ? -1 : 1) }, merge: true },
  ]);
  const l = new Set(likesDe(meetId)), c = new Map(est.conteos.get(meetId) || []);
  ya ? l.delete(aid) : l.add(aid);
  c.set(aid, Math.max(0, conteoDe(meetId, aid) + (ya ? -1 : 1)));
  est.likes.set(meetId, l); est.conteos.set(meetId, c);
  return !ya;
}

/** En modo local: enlace a la página pública en la nube si este meet está publicado allí (lo dice GET /api/nube/estado?meet=); si no, null. */
export async function enlaceEnLinea(meetId) {
  try {
    const r = await fetch(`/api/nube/estado?meet=${encodeURIComponent(meetId)}`, { cache: 'no-cache' });
    const e = r.ok ? await r.json() : null;
    return e?.publicado && /^https?:\/\//.test(e.url || '') ? e.url : null;
  } catch { return null; }
}
