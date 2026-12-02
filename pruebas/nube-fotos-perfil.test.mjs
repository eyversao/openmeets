// Enlace con la nube, foto reutilizable por perfil y borrado de archivos del meet (Node y Rust con OPENMEETS_SERVIDOR=rust).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'om-nfp-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const datos = join(tmp, 'datos');
const app = crearApp({ datos, web, espera: 50 });
const puerto = await app.escuchar(0, '0.0.0.0');
const L = `http://127.0.0.1:${puerto}`;
const json = async (ruta, o = {}) => {
  const r = await fetch(L + ruta, { method: o.metodo || 'GET', headers: o.cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}, body: o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* no json */ }
  return { estado: r.status, json: j };
};
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(1500, 7)]);

try {
  const A = (await json('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa A', fecha: '2030-01-01' } })).json;
  const B = (await json('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa B', fecha: '2030-02-01' } })).json;

  /* ---------- 1. enlace con la nube ---------- */
  assert.equal((await json('/api/nube/estado')).estado, 404, 'sin ?meet no hay respuesta');
  assert.deepEqual((await json(`/api/nube/estado?meet=${A.id}`)).json, { publicado: false, id: null, url: null });
  assert.equal((await json(`/api/nube/meets/${A.id}`, { metodo: 'PUT', cuerpo: { id: 'Mal Id' } })).estado, 422);
  assert.equal((await json(`/api/nube/meets/${A.id}`, { metodo: 'PUT', cuerpo: { id: 'copa-a-nube' } })).estado, 200);
  assert.deepEqual((await json(`/api/nube/estado?meet=${A.id}`)).json, { publicado: true, id: 'copa-a-nube', url: 'https://openmeets.web.app/meets/copa-a-nube' });
  assert.equal((await json(`/api/nube/estado?meet=${B.id}`)).json.publicado, false);
  assert.equal((await json(`/api/nube/estado?meet=no-existe`)).estado, 404);
  assert.equal((await json(`/api/nube/meets/${A.id}`, { metodo: 'PUT', cuerpo: { id: 'x', url: 'http://inseguro.local' } })).estado, 422);

  /* ---------- 2. foto por perfil ---------- */
  await json(`/api/meets/${A.id}/atletas/at-ana`, { metodo: 'PUT', cuerpo: { id: 'at-ana', nombre: 'Ana Pérez', sexo: 'F' } });
  assert.equal((await fetch(`${L}/api/perfiles/ana-perez-f/foto`)).status, 404, 'sin foto de perfil al principio');
  const up = await fetch(`${L}/api/meets/${A.id}/foto/at-ana`, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG });
  assert.equal(up.status, 200);
  const rp = await fetch(`${L}/api/perfiles/ana-perez-f/foto`);
  assert.equal(rp.status, 200); assert.equal(rp.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await rp.arrayBuffer()), PNG);
  assert.equal((await fetch(`${L}/api/perfiles/..%2Fx/foto`)).status, 404);

  // alta manual en otro meet: hereda; con foto propia no se pisa; atleta distinto no hereda
  const ana = (await json(`/api/meets/${B.id}/atletas/at-ana2`, { metodo: 'PUT', cuerpo: { id: 'at-ana2', nombre: 'ANA Perez', sexo: 'F' } })).json;
  assert.match(ana.foto, new RegExp(`^/api/meets/${B.id}/foto/at-ana2[?]v=[0-9a-f]{8}$`));
  assert.deepEqual(Buffer.from(await (await fetch(L + ana.foto)).arrayBuffer()), PNG);
  const otra = (await json(`/api/meets/${B.id}/atletas/at-otra`, { metodo: 'PUT', cuerpo: { id: 'at-otra', nombre: 'Berta Gil', sexo: 'F' } })).json;
  assert.equal(otra.foto, undefined);
  // importación en lote (CSV)
  const lote = await json(`/api/meets/${B.id}/atletas`, { metodo: 'POST', cuerpo: { atletas: [{ id: 'at-ana3', nombre: 'Ana Pérez', sexo: 'F' }, { id: 'at-ana4', nombre: 'Ana Pérez', sexo: 'F', foto: 'https://x.test/f.png' }] } });
  assert.equal(lote.estado, 200);
  const atl = id => json(`/api/meets/${B.id}`).then(r => r.json.atletas.find(a => a.id === id));
  assert.match((await atl('at-ana3')).foto, /^\/api\/meets\/.+\/foto\/at-ana3\?v=/);
  assert.equal((await atl('at-ana4')).foto, 'https://x.test/f.png');

  /* ---------- 3. borrado de archivos del meet ---------- */
  for (const d of [['repeticiones', A.id], ['informes'], ['inscripciones']]) mkdirSync(join(datos, d[0]), { recursive: true });
  mkdirSync(join(datos, 'repeticiones', A.id), { recursive: true });
  writeFileSync(join(datos, 'repeticiones', A.id, 'x.webm'), 'v');
  writeFileSync(join(datos, 'informes', `${A.id}.pdf`), 'p');
  writeFileSync(join(datos, 'inscripciones', `${A.id}.json`), '{"items":[]}');

  assert.ok(existsSync(join(datos, 'fotos', A.id, 'at-ana.png')));
  assert.equal((await json(`/api/meets/${A.id}`, { metodo: 'DELETE' })).estado, 200);
  for (const f of [['fotos', A.id], ['repeticiones', A.id], ['informes', `${A.id}.pdf`], ['inscripciones', `${A.id}.json`]]) assert.ok(!existsSync(join(datos, ...f)), `se borró ${f.join('/')}`);
  assert.ok(existsSync(join(datos, 'fotos', B.id, 'at-ana2.png')), 'las fotos de otro meet siguen');
  assert.equal((await fetch(`${L}/api/perfiles/ana-perez-f/foto`)).status, 200, 'la foto de perfil se conserva');
  console.log('nube-fotos-perfil: ok');
} finally {
  await app.cerrar();
  rmSync(tmp, { recursive: true, force: true });
}
