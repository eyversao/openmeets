// OpenMeets · enlace de un meet local con su copia en línea. Puro (lo prueba Node, lo usa Datos → «El meet»).
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * «https://openmeets.web.app/meets/<id>» (con o sin barra, ?, # o subpáginas) o el id suelto → { id, base } o null si no vale.
 * `base` es la dirección de la nube (para guardarla); es null cuando solo se pegó el id.
 */
export function leerEnlaceNube(texto) {
  const s = String(texto ?? '').trim();
  if (ID.test(s)) return { id: s, base: null };
  let u; try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  const m = /^(.*)\/meets\/([a-z0-9][a-z0-9-]{0,59})(?:\/|$)/.exec(u.pathname);
  return m ? { id: m[2], base: `${u.origin}${m[1]}` } : null;
}
