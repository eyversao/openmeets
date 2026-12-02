// Informe oficial en PDF: el organizador lo sube, cualquiera lo lee (Node y Rust con OPENMEETS_SERVIDOR=rust).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';
import { ipsLAN } from '../servidor/acceso.mjs';
import { informePdf } from '../web/js/nucleo/informe-diseno.js';

const tmp = mkdtempSync(join(tmpdir(), 'om-informe-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const app = crearApp({ datos: join(tmp, 'datos'), web, espera: 50 });
const puerto = await app.escuchar(0, '0.0.0.0');
const local = `http://127.0.0.1:${puerto}`;
const lan = ipsLAN()[0] ? `http://${ipsLAN()[0]}:${puerto}` : null;
const put = (base, ruta, cuerpo, metodo = 'PUT') => fetch(base + ruta, { method: metodo, headers: { 'Content-Type': 'application/pdf' }, body: cuerpo });
try {
  const m = await (await fetch(`${local}/api/meets`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: 'Copa Informe', fecha: '2030-01-01' }) })).json();
  const ruta = `/api/meets/${m.id}/informe.pdf`;
  assert.equal((await fetch(local + ruta)).status, 404, 'sin informe al principio');
  assert.equal((await fetch(local + ruta, { method: 'HEAD' })).status, 404);

  const pdf = Buffer.from(await informePdf({ id: m.id, nombre: 'Copa Informe', federacion: 'IPF', atletas: [] }, {}));
  let r = await put(local, ruta, pdf);
  assert.equal(r.status, 200); assert.equal((await r.json()).bytes, pdf.length);
  r = await fetch(local + ruta);
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/pdf'); assert.match(r.headers.get('content-disposition'), /^inline; filename=/);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), pdf, 'devuelve lo mismo que se subió');
  r = await fetch(local + ruta, { method: 'HEAD' });
  assert.equal(r.status, 200); assert.equal(Number(r.headers.get('content-length')), pdf.length);
  assert.equal((await put(local, ruta, pdf)).status, 200, 'regenerar sobrescribe');
  assert.deepEqual(readdirSync(join(tmp, 'datos', 'informes')), [`${m.id}.pdf`], 'sin temporales');

  // validaciones
  assert.equal((await put(local, ruta, Buffer.from('<html>no soy pdf</html>'))).status, 400, 'debe empezar por %PDF-');
  assert.equal((await put(local, ruta, Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(12 * 1024 * 1024)]))).status, 413, 'más de 12 MB');
  assert.equal((await put(local, `/api/meets/nadie/informe.pdf`, pdf)).status, 404, 'meet que no existe');
  assert.equal((await put(local, ruta, pdf, 'POST')).status, 405);
  assert.equal((await put(local, `/api/meets/..%2F..%2Fx/informe.pdf`, pdf)).status, 404, 'sin salir de la carpeta');
  if (lan) {
    assert.equal((await put(lan, ruta, pdf)).status, 403, 'solo el organizador sube');
    assert.equal((await fetch(lan + ruta)).status, 200, 'leerlo es público');
    assert.equal((await put(lan, ruta, null, 'DELETE')).status, 403, 'solo el organizador lo quita');
  } else console.log('  (sin red local: se omiten las pruebas desde otro equipo)');
  assert.equal((await put(local, ruta, null, 'DELETE')).status, 200);
  assert.equal((await fetch(local + ruta)).status, 404, 'quitado');
  console.log('informe-api: ok');
} finally {
  await app.cerrar();
  rmSync(tmp, { recursive: true, force: true });
}
