/* ============================================================
   OPENMEETS — Copia completa de un meet en un ZIP (se arma en el navegador, sin dependencias).
   Lleva: meet.json (la misma copia de «Descargar copia»), fotos/, repeticiones/ (clips), informe-oficial.pdf e inscripciones.json/.csv si existen.
   Pura salvo por `deps` (red inyectada), así que se prueba en Node.
   ============================================================ */

import { trozosZip } from '../../nucleo/zip.js';

const enc = s => new TextEncoder().encode(s);
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/webm': 'webm', 'video/mp4': 'mp4' };
/** «No existe» o «este servidor no lo guarda»: se omite. Cualquier otro fallo (sin red, 5xx) corta la copia. */
const ausente = e => !!e && (e.estado === 404 || e.estado === 405 || e.estado === 501);

/**
 * Reúne los archivos de la copia de `id`. `deps` = { exportar(id), json(ruta), binario(ruta) → { bytes, tipo }, texto(ruta) }.
 * Lanza si falla algo que no sea «no existe»: así nunca se borra un meet con una copia a medias.
 * @returns {{ archivos: {nombre, datos: Uint8Array}[], resumen: { fotos, clips, informe, inscripciones } }}
 */
export async function reunirCopia(id, deps, avance = () => {}) {
  const archivos = [], resumen = { fotos: 0, clips: 0, informe: false, inscripciones: 0 };
  const opcional = async f => { try { return await f(); } catch (e) { if (ausente(e)) return null; throw e; } };
  const base = `/api/meets/${encodeURIComponent(id)}`;

  avance('meet');
  const meet = await deps.exportar(id);
  archivos.push({ nombre: 'meet.json', datos: enc(JSON.stringify(meet, null, 1)) });

  // fotos subidas al servidor (las de dirección externa ya van como enlace dentro de meet.json)
  for (const a of meet?.atletas || []) {
    if (typeof a.foto !== 'string' || !a.foto.startsWith(`${base}/foto/`)) continue;
    avance('fotos');
    const r = await opcional(() => deps.binario(a.foto));
    if (r) { archivos.push({ nombre: `fotos/${a.id}.${EXT[String(r.tipo).split(';')[0].trim()] || 'jpg'}`, datos: r.bytes }); resumen.fotos++; }
  }
  // clips de repetición
  avance('clips');
  const clips = await opcional(() => deps.json(`${base}/repeticiones`));
  for (const c of clips?.repeticiones || []) {
    avance('clips');
    const r = await opcional(() => deps.binario(`${base}/repeticion/${encodeURIComponent(c.clave)}`));
    if (r) { archivos.push({ nombre: `repeticiones/${c.clave}.${EXT[c.tipo] || 'webm'}`, datos: r.bytes }); resumen.clips++; }
  }
  // informe oficial
  avance('informe');
  const inf = await opcional(() => deps.binario(`${base}/informe.pdf`));
  if (inf) { archivos.push({ nombre: 'informe-oficial.pdf', datos: inf.bytes }); resumen.informe = true; }
  // inscripciones (con sus contactos y documentos: es la copia privada del organizador)
  avance('inscripciones');
  const ins = await opcional(() => deps.json(`${base}/inscripciones`));
  if (ins?.items?.length) {
    archivos.push({ nombre: 'inscripciones.json', datos: enc(JSON.stringify({ config: ins.config ?? null, items: ins.items }, null, 1)) });
    const csv = await opcional(() => deps.texto(`${base}/inscripciones.csv`));
    if (csv) archivos.push({ nombre: 'inscripciones.csv', datos: enc(csv) });
    resumen.inscripciones = ins.items.length;
  }
  return { archivos, resumen };
}

/** El ZIP como Blob (los trozos no se copian). */
export const zipDeCopia = archivos => new Blob(trozosZip(archivos), { type: 'application/zip' });
