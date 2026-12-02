// OpenMeets · enlace de un meet local con su página pública en la nube (https://openmeets.web.app por defecto).
//   GET /api/nube/estado?meet=<id>   { publicado, id, url }: `url` es la página pública en la nube o null. Sin datos privados (el meet debe ser visible).
//   PUT /api/nube/meets/:id          (organizador) { id: <id en la nube> | null, url?: <base https> }: enlaza o desvincula.
// El vínculo vive en <datos>/nube.json { url, meets: { <local>: <nube> } }. La publicación en sí la hace la nube desde el navegador.
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://openmeets.web.app';
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;

export function crear({ datos }) {
  const ruta = datos ? join(datos, 'nube.json') : '';
  const leer = () => { try { const x = JSON.parse(readFileSync(ruta, 'utf8')); return { url: typeof x.url === 'string' ? x.url : BASE, meets: x.meets && typeof x.meets === 'object' ? x.meets : {} }; } catch { return { url: BASE, meets: {} }; } };

  return async function nube(ctx) {
    const { partes, metodo, res, u, mal, json, leerCuerpo, meetVisible, requiereOrg, org, req, idSeguro } = ctx;
    if (partes[0] !== 'nube') return false;
    if (partes[1] === 'estado' && partes.length === 2 && metodo === 'GET') {
      const id = u.searchParams.get('meet') || '';
      if (!idSeguro(id)) mal(404, 'Indica el meet');
      meetVisible(id, org);
      const c = leer(), nid = c.meets[id];
      return json(res, 200, { publicado: !!nid, id: nid || null, url: nid ? `${c.url.replace(/\/+$/, '')}/meets/${encodeURIComponent(nid)}` : null }), true;
    }
    if (partes[1] === 'meets' && partes.length === 3 && metodo === 'PUT') {
      requiereOrg(org);
      const id = partes[2];
      if (!idSeguro(id)) mal(404, 'No encuentro ese meet');
      meetVisible(id, org);
      if (!datos) mal(501, 'Este servidor no guarda ajustes');
      const b = await leerCuerpo(req, 1024), c = leer();
      if (b?.url !== undefined && b.url !== null) { if (!/^https:\/\/[^\s/]+(\/\S*)?$/.test(String(b.url))) mal(422, 'La dirección de la nube debe empezar por https://'); c.url = String(b.url); }
      if (b?.id === null || b?.id === '') delete c.meets[id];
      else if (ID.test(b?.id)) c.meets[id] = b.id;
      else mal(422, 'Indica el id del meet en la nube');
      const tmp = `${ruta}.tmp`; writeFileSync(tmp, JSON.stringify(c)); renameSync(tmp, ruta);
      return json(res, 200, { ok: true, publicado: !!c.meets[id] }), true;
    }
    return false;
  };
}
