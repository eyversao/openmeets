// OpenMeets · foto de perfil y canción del último peso muerto, elegidas por el atleta (o su coach) con su código de /meets/:id/coach.
//   PUT    /api/meets/:id/foto/:aid     cuerpo binario image/jpeg|webp|png (≤ 1 MB). Autoriza el organizador o la cabecera X-Codigo-Coach (código del atleta o de su club).
//   GET    /api/meets/:id/foto/:aid     la imagen (pública).        DELETE: la quita (misma autorización).
//   PUT    /api/meets/:id/cancion/:aid  { spotify: <URL de pista | spotify:track:id | id> | null }: guarda solo el id de 22 caracteres. DELETE la quita.
// La foto vive en <datos>/fotos/<meet>/<aid>.<ext> y `atleta.foto` apunta a ella con `?v=<hash>`; la canción es `atleta.cancion = { spotify: id }`.
import { existsSync, mkdirSync, writeFileSync, renameSync, unlinkSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { copyFileSync } from 'node:fs';
import { slugDe } from '../web/js/nucleo/perfiles.js';
import { crearLimitador } from './acceso.mjs';
import { aidsDe, leerCoach } from './declaraciones.mjs';
import { codigoDeTexto } from '../web/js/nucleo/declaraciones.js';
import { spotifyId } from '../web/js/nucleo/validar.js';

export const MAX_BYTES = 1024 * 1024;
const EXTS = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' };
const TIPO = { jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };
/** Firma real del archivo: no basta con el Content-Type que declara el cliente. */
const firmaOk = (b, ext) => (ext === 'jpg' ? b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  : ext === 'png' ? b.length > 8 && b.toString('latin1', 1, 4) === 'PNG'
    : b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP');

function leerBinario(req, limite) {
  return new Promise((ok, no) => {
    let n = 0; const trozos = [];
    req.on('data', c => { n += c.length; if (n <= limite) trozos.push(c); });
    req.on('end', () => (n > limite ? no(Object.assign(new Error('La foto es demasiado grande (máximo 1 MB)'), { estado: 413 })) : ok(Buffer.concat(trozos))));
    req.on('error', no);
  });
}

/* Copia por PERFIL (clave = slugDe, la misma con que se unen los meets) en <datos>/fotos/perfiles/<clave>.<ext>.
   Con documento (meet.privado.documentos[aid], pasado como `doc`) la clave es el hash «doc-…»; sin documento, la vieja (atletaId o nombre+sexo),
   así que las fotos guardadas antes siguen sirviendo a quien no tiene documento. Un atleta con documento nunca cae a la clave por nombre. */
const EXT_LISTA = ['jpg', 'webp', 'png'];
const perfilArchivo = (datos, slug) => { const d = join(datos, 'fotos', 'perfiles'); const e = EXT_LISTA.find(x => existsSync(join(d, `${slug}.${x}`))); return e ? [e, join(d, `${slug}.${e}`)] : null; };
const claveDe = (meetId, a, doc) => slugDe(meetId, a, {}, doc ? { [a.id]: doc } : {});
export function guardarFotoPerfil(datos, meetId, a, ext, cuerpo, doc) {
  const slug = claveDe(meetId, a, doc);
  if (!datos || !slug) return;
  const d = join(datos, 'fotos', 'perfiles');
  mkdirSync(d, { recursive: true });
  const destino = join(d, `${slug}.${ext}`), tmp = `${destino}.tmp`;
  writeFileSync(tmp, cuerpo); renameSync(tmp, destino);
  for (const e of EXT_LISTA) if (e !== ext && existsSync(join(d, `${slug}.${e}`))) unlinkSync(join(d, `${slug}.${e}`));
}
/** Si el atleta no trae foto y su perfil tiene una, la copia a la carpeta del meet y pone `atleta.foto`. Muta `a`. */
export function heredarFoto(datos, meetId, a, doc) {
  if (!datos || !a || a.foto || !idSeguroFoto(a.id)) return;
  const slug = claveDe(meetId, a, doc), f = slug && meetId !== 'perfiles' && perfilArchivo(datos, slug);
  if (!f) return;
  try {
    const dir = join(datos, 'fotos', meetId);
    mkdirSync(dir, { recursive: true });
    copyFileSync(f[1], join(dir, `${a.id}.${f[0]}`));
    a.foto = `/api/meets/${meetId}/foto/${a.id}?v=${createHash('sha256').update(readFileSync(f[1])).digest('hex').slice(0, 8)}`;
  } catch { /* sin foto heredada: no bloquea el alta */ }
}
const idSeguroFoto = x => typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(x);

export function crear({ datos }) {
  const fallos = crearLimitador({ max: 10, ventana: 60000 });
  const subidas = crearLimitador({ max: 20, ventana: 60000 });
  const carpeta = id => join(datos, 'fotos', id);
  const archivo = (id, aid) => ['jpg', 'webp', 'png'].map(e => [e, join(carpeta(id), `${aid}.${e}`)]).find(([, f]) => existsSync(f));

  return async function fotos(ctx) {
    const { partes, metodo, res, req, org, mal, json, leerCuerpo, meetVisible, guardar, idSeguro, ipDe, tiempo } = ctx;
    if (partes[0] === 'perfiles' && partes[2] === 'foto' && partes.length === 3 && (metodo === 'GET' || metodo === 'HEAD')) { // foto pública del perfil
      const f = datos && idSeguro(partes[1]) && perfilArchivo(datos, partes[1]);
      if (!f) mal(404, 'Este perfil no tiene foto');
      const cuerpo = readFileSync(f[1]);
      res.writeHead(200, { 'Content-Type': TIPO[f[0]], 'Content-Length': cuerpo.length, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
      return res.end(metodo === 'HEAD' ? undefined : cuerpo), true;
    }
    if (partes[0] !== 'meets' || (partes[2] !== 'foto' && partes[2] !== 'cancion')) return false;
    const id = partes[1], aid = partes[3];
    if (!idSeguro(id)) mal(404, 'No encuentro ese meet');
    if (partes.length !== 4 || !idSeguro(aid)) mal(400, 'Indica el atleta');
    const m = meetVisible(id, org);
    if (!(m.atletas || []).some(a => a.id === aid)) mal(404, 'No encuentro ese atleta');

    if (partes[2] === 'foto' && (metodo === 'GET' || metodo === 'HEAD')) {
      const f = datos && archivo(id, aid);
      if (!f) mal(404, 'Este atleta no tiene foto');
      const cuerpo = readFileSync(f[1]);
      res.writeHead(200, { 'Content-Type': TIPO[f[0]], 'Content-Length': cuerpo.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      return res.end(metodo === 'HEAD' ? undefined : cuerpo), true;
    }
    if (metodo !== 'PUT' && metodo !== 'DELETE') mal(405, 'Método no permitido');
    if (!datos) mal(501, 'Este servidor no guarda fotos');

    // autorización: organizador o el código del coach (del atleta o de su club)
    if (!org) {
      const codigo = codigoDeTexto(String(req.headers['x-codigo-coach'] || ''));
      const c = leerCoach(m);
      const auth = codigo && Object.hasOwn(c.codigos, codigo) ? c.codigos[codigo] : null;
      if (!auth) { if (!fallos.intentar(ipDe(req))) mal(429, 'Demasiados códigos incorrectos. Espera un minuto.'); mal(403, 'Hace falta tu código de coach o el PIN de organizador.'); }
      if (!aidsDe(m, auth).includes(aid)) mal(403, 'Ese atleta no es de tu código');
      if (!subidas.intentar(`${ipDe(req)}|${codigo}`)) mal(429, 'Demasiados cambios seguidos. Espera unos segundos.');
    }
    const poner = cambio => { const mm = guardar(m, x => cambio(x.atletas.find(a => a.id === aid))); tiempo.emitir(id, { tipo: 'atleta', atleta: mm.atletas.find(a => a.id === aid) }); };

    if (partes[2] === 'cancion') {
      if (metodo === 'PUT') {
        const b = await leerCuerpo(req, 1024);
        const raw = b?.spotify;
        const sp = raw === null || raw === '' || raw === undefined ? '' : spotifyId(raw);
        if (raw && !sp) mal(422, 'Pega el enlace de una canción de Spotify (open.spotify.com/track/…).');
        poner(a => { if (sp) a.cancion = { spotify: sp }; else delete a.cancion; });
        return json(res, 200, { ok: true, cancion: sp ? { spotify: sp } : null }), true;
      }
      poner(a => { delete a.cancion; });
      return json(res, 200, { ok: true, cancion: null }), true;
    }

    if (metodo === 'DELETE') {
      const f = archivo(id, aid);
      if (f) unlinkSync(f[1]);
      poner(a => { delete a.foto; });
      return json(res, 200, { ok: true }), true;
    }
    const ext = EXTS[String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()];
    if (!ext) mal(415, 'La foto debe ser image/jpeg, image/webp o image/png');
    const cuerpo = await leerBinario(req, MAX_BYTES);
    if (!firmaOk(cuerpo, ext)) mal(400, 'El archivo no parece una imagen válida');
    const dir = carpeta(id);
    mkdirSync(dir, { recursive: true });
    const destino = join(dir, `${aid}.${ext}`), tmp = `${destino}.tmp`;
    writeFileSync(tmp, cuerpo); renameSync(tmp, destino);
    for (const e of ['jpg', 'webp', 'png']) if (e !== ext && existsSync(join(dir, `${aid}.${e}`))) unlinkSync(join(dir, `${aid}.${e}`));
    guardarFotoPerfil(datos, id, m.atletas.find(a => a.id === aid), ext, cuerpo, m.privado?.documentos?.[aid]);
    const url = `/api/meets/${id}/foto/${aid}?v=${createHash('sha256').update(cuerpo).digest('hex').slice(0, 8)}`;
    poner(a => { a.foto = url; });
    return json(res, 200, { ok: true, foto: url, bytes: cuerpo.length }), true;
  };
}
