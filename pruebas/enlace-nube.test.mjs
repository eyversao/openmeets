// Enlace de un meet local con su dirección en línea (Datos → «El meet»): lector de la dirección y PUT /api/nube/meets/:id (Node y Rust).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';
import { leerEnlaceNube } from '../web/js/nucleo/enlace-nube.js';

assert.deepEqual(leerEnlaceNube('copa-fuerza-2030'), { id: 'copa-fuerza-2030', base: null });
assert.deepEqual(leerEnlaceNube('  https://openmeets.web.app/meets/copa-a  '), { id: 'copa-a', base: 'https://openmeets.web.app' });
assert.deepEqual(leerEnlaceNube('https://openmeets.web.app/meets/copa-a/?x=1#y'), { id: 'copa-a', base: 'https://openmeets.web.app' });
assert.deepEqual(leerEnlaceNube('https://mi.hub.test/om/meets/copa-a/resultados'), { id: 'copa-a', base: 'https://mi.hub.test/om' });
for (const mal of ['', '   ', 'http://openmeets.web.app/meets/copa-a', 'https://openmeets.web.app/otra/copa-a', 'https://openmeets.web.app/meets/', 'Mal Id', 'https://u:p@openmeets.web.app/meets/x', 'javascript:alert(1)', null, undefined]) assert.equal(leerEnlaceNube(mal), null, String(mal));

const tmp = mkdtempSync(join(tmpdir(), 'om-enl-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const app = crearApp({ datos: join(tmp, 'datos'), web, espera: 50 });
const puerto = await app.escuchar(0, '0.0.0.0');
const L = `http://127.0.0.1:${puerto}`;
const json = async (ruta, o = {}) => {
  const r = await fetch(L + ruta, { method: o.metodo || 'GET', headers: o.cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}, body: o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* no json */ }
  return { estado: r.status, json: j };
};
try {
  const M = (await json('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Enlace', fecha: '2030-01-01' } })).json;
  const x = leerEnlaceNube('https://openmeets.web.app/meets/copa-enlace-nube');
  assert.equal((await json(`/api/nube/meets/${M.id}`, { metodo: 'PUT', cuerpo: { id: x.id, url: x.base } })).estado, 200);
  assert.deepEqual((await json(`/api/nube/estado?meet=${M.id}`)).json, { publicado: true, id: 'copa-enlace-nube', url: 'https://openmeets.web.app/meets/copa-enlace-nube' });
  const y = leerEnlaceNube('https://mi.hub.test/om/meets/otra-copia');
  assert.equal((await json(`/api/nube/meets/${M.id}`, { metodo: 'PUT', cuerpo: { id: y.id, url: y.base } })).estado, 200);
  assert.equal((await json(`/api/nube/estado?meet=${M.id}`)).json.url, 'https://mi.hub.test/om/meets/otra-copia');
  assert.equal((await json(`/api/nube/meets/${M.id}`, { metodo: 'PUT', cuerpo: { id: null } })).estado, 200, 'quitar el enlace');
  assert.deepEqual((await json(`/api/nube/estado?meet=${M.id}`)).json, { publicado: false, id: null, url: null });
  console.log('enlace-nube: ok');
} finally {
  await app.cerrar();
  rmSync(tmp, { recursive: true, force: true });
}
