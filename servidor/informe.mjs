// OpenMeets · informe oficial del meet (PDF generado en el navegador del organizador al terminar el meet).
//   PUT  /api/meets/:id/informe.pdf   cuerpo binario application/pdf (≤ 12 MB, debe empezar por %PDF-). Solo el organizador.
//   GET  /api/meets/:id/informe.pdf   el PDF (público, como el meet). HEAD sirve para saber si existe.   DELETE: lo quita (organizador).
// Vive en <datos>/informes/<meet>.pdf.
import { existsSync, mkdirSync, writeFileSync, renameSync, unlinkSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const MAX_BYTES = 12 * 1024 * 1024;

function leerBinario(req, limite) {
  return new Promise((ok, no) => {
    let n = 0; const trozos = [];
    req.on('data', c => { n += c.length; if (n <= limite) trozos.push(c); });
    req.on('end', () => (n > limite ? no(Object.assign(new Error('El informe es demasiado grande (máximo 12 MB)'), { estado: 413 })) : ok(Buffer.concat(trozos))));
    req.on('error', no);
  });
}

export function crear({ datos }) {
  const archivo = id => join(datos, 'informes', `${id}.pdf`);
  return async function informe(ctx) {
    const { partes, metodo, res, req, org, mal, json, meetVisible, idSeguro } = ctx;
    if (partes[0] !== 'meets' || partes[2] !== 'informe.pdf' || partes.length !== 3) return false;
    const id = partes[1];
    if (!idSeguro(id)) mal(404, 'No encuentro ese meet');
    const m = meetVisible(id, org);
    if (metodo === 'GET' || metodo === 'HEAD') {
      if (!datos || !existsSync(archivo(id))) mal(404, 'Este meet aún no tiene informe oficial');
      const cuerpo = readFileSync(archivo(id));
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': cuerpo.length, 'Content-Disposition': `inline; filename="${id}-informe-oficial.pdf"`, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      return res.end(metodo === 'HEAD' ? undefined : cuerpo), true;
    }
    if (metodo !== 'PUT' && metodo !== 'DELETE') mal(405, 'Método no permitido');
    if (!org) mal(403, 'Solo el organizador puede hacer esto. Entra con el PIN que muestra la consola.');
    if (!datos) mal(501, 'Este servidor no guarda informes');
    if (metodo === 'DELETE') { if (existsSync(archivo(id))) unlinkSync(archivo(id)); return json(res, 200, { ok: true }), true; }
    const cuerpo = await leerBinario(req, MAX_BYTES);
    if (cuerpo.length < 8 || cuerpo.toString('latin1', 0, 5) !== '%PDF-') mal(400, 'El archivo no es un PDF');
    mkdirSync(join(datos, 'informes'), { recursive: true });
    const tmp = `${archivo(m.id)}.tmp`;
    writeFileSync(tmp, cuerpo); renameSync(tmp, archivo(m.id));
    return json(res, 200, { ok: true, bytes: cuerpo.length }), true;
  };
}
