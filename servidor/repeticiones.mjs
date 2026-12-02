// OpenMeets · repetición instantánea: clips de vídeo de cada intento, grabados por un teléfono con cámara (/meets/:id/camara).
//   PUT    /api/meets/:id/repeticion/:clave   sube el clip (cuerpo binario video/webm o video/mp4, ≤ 40 MB). Organizador o código de jueces (cabecera X-Codigo-Juez).
//   GET    /api/meets/:id/repeticion/:clave   el vídeo.        DELETE: lo borra (organizador).
//   GET    /api/meets/:id/repeticiones        lista pública [{ clave, aid, lev, n, tipo, bytes, ts }] (más nuevos primero).
// clave = <aid>_<lev>_<n> (la misma que el «turno» del vivo). Se guarda en <datos>/repeticiones/<meet>/<clave>.webm|mp4.
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync, renameSync, unlinkSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { iguales } from './acceso.mjs';

export const MAX_BYTES = 40 * 1024 * 1024;
export const MAX_POR_MEET = 300;
const TIPOS = { 'video/webm': 'webm', 'video/mp4': 'mp4' };
const ARCHIVO = /^([a-z0-9][a-z0-9-]{0,59})_([SBD])_([0-2])\.(webm|mp4)$/;
const CLAVE = /^[a-z0-9][a-z0-9-]{0,59}_[SBD]_[0-2]$/;
/** Firma del contenedor: EBML (WebM) o «ftyp» en el byte 4 (MP4). */
const firmaOk = (b, ext) => (ext === 'webm' ? b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 : b.length > 8 && b.toString('latin1', 4, 8) === 'ftyp');

function leerBinario(req, limite, ErrorLimite) {
  return new Promise((ok, no) => {
    let n = 0; const trozos = [];
    req.on('data', c => { n += c.length; if (n <= limite) trozos.push(c); });
    req.on('end', () => (n > limite ? no(ErrorLimite()) : ok(Buffer.concat(trozos))));
    req.on('error', no);
  });
}

export function crear({ datos }) {
  const carpeta = id => join(datos, 'repeticiones', id);
  const listar = id => {
    const dir = carpeta(id);
    if (!datos || !existsSync(dir)) return [];
    const out = [];
    for (const f of readdirSync(dir)) {
      const m = ARCHIVO.exec(f); if (!m) continue;
      const s = statSync(join(dir, f));
      out.push({ clave: `${m[1]}_${m[2]}_${m[3]}`, aid: m[1], lev: m[2], n: Number(m[3]), tipo: m[4] === 'mp4' ? 'video/mp4' : 'video/webm', bytes: s.size, ts: Math.round(s.mtimeMs), _f: f });
    }
    return out.sort((a, b) => b.ts - a.ts);
  };
  const publico = ({ _f, ...x }) => x;

  return async function repeticiones(ctx) {
    const { partes, metodo, res, req, org, mal, json, meetVisible, requiereOrg, idSeguro } = ctx;
    if (partes[0] !== 'meets' || (partes[2] !== 'repeticion' && partes[2] !== 'repeticiones')) return false;
    const id = partes[1];
    if (!idSeguro(id)) mal(404, 'No encuentro ese meet');
    const m = meetVisible(id, org);
    if (!datos) mal(501, 'Este servidor no guarda repeticiones');
    if (partes[2] === 'repeticiones') {
      if (partes.length !== 3) mal(404, 'Ruta desconocida');
      if (metodo !== 'GET') mal(405, 'Método no permitido');
      return json(res, 200, { ok: true, repeticiones: listar(id).map(publico) }), true;
    }
    const clave = partes[3];
    if (partes.length !== 4 || !CLAVE.test(clave || '')) mal(400, 'Clave de repetición no válida');
    const aid = clave.split('_')[0];
    const previo = () => listar(id).filter(x => x.clave === clave);
    if (metodo === 'GET' || metodo === 'HEAD') {
      const x = previo()[0];
      if (!x) mal(404, 'No hay repetición de ese intento');
      res.writeHead(200, { 'Content-Type': x.tipo, 'Content-Length': x.bytes, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      if (metodo === 'HEAD') return res.end(), true;
      createReadStream(join(carpeta(id), x._f)).pipe(res);
      return true;
    }
    if (metodo === 'DELETE') {
      requiereOrg(org);
      const x = previo(); if (!x.length) mal(404, 'No hay repetición de ese intento');
      for (const y of x) unlinkSync(join(carpeta(id), y._f));
      return json(res, 200, { ok: true }), true;
    }
    if (metodo !== 'PUT') mal(405, 'Método no permitido');
    const codigo = String(req.headers['x-codigo-juez'] || '');
    if (!org && !(codigo && m.privado?.codigoJuez && iguales(codigo, m.privado.codigoJuez))) mal(403, 'Hace falta el PIN de organizador o el código de jueces para subir repeticiones.');
    const ext = TIPOS[String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()];
    if (!ext) mal(415, 'El vídeo debe ser video/webm o video/mp4');
    if (!(m.atletas || []).some(a => a.id === aid)) mal(404, 'No encuentro ese atleta');
    const cuerpo = await leerBinario(req, MAX_BYTES, () => Object.assign(new Error('La petición es demasiado grande'), { estado: 413 }));
    if (!firmaOk(cuerpo, ext)) mal(400, 'El archivo no parece un vídeo válido');
    const dir = carpeta(id);
    mkdirSync(dir, { recursive: true });
    const destino = join(dir, `${clave}.${ext}`), tmp = `${destino}.tmp`;
    writeFileSync(tmp, cuerpo); renameSync(tmp, destino);
    for (const y of previo()) if (y._f !== `${clave}.${ext}`) unlinkSync(join(dir, y._f)); // si cambió de formato, queda solo el último
    const todas = listar(id);
    for (const y of todas.slice(MAX_POR_MEET)) unlinkSync(join(dir, y._f)); // tope por meet: se van los más antiguos
    return json(res, 200, { ok: true, clave, tipo: ext === 'mp4' ? 'video/mp4' : 'video/webm', bytes: cuerpo.length }), true;
  };
}
