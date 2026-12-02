// Repetición instantánea: subir, listar y servir clips (Node y Rust con OPENMEETS_SERVIDOR=rust). Solo organizador o código de jueces suben.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';
import { ipsLAN } from '../servidor/acceso.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'om-rep-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const app = crearApp({ datos: join(tmp, 'datos'), web, espera: 50 });
const puerto = await app.escuchar(0, '0.0.0.0');
const local = `http://127.0.0.1:${puerto}`;
const lan = ipsLAN()[0] ? `http://${ipsLAN()[0]}:${puerto}` : null;
const json = async (base, ruta, o = {}) => {
  const r = await fetch(base + ruta, { method: o.metodo || 'GET', headers: o.cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}, body: o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* no json */ }
  return { estado: r.status, json: j };
};
const subir = (base, ruta, cuerpo, tipo = 'video/webm', extra = {}) => fetch(base + ruta, { method: 'PUT', headers: { 'Content-Type': tipo, ...extra }, body: cuerpo });
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(500, 3)]);

try {
  const m = (await json(local, '/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Repe', fecha: '2030-01-01' } })).json;
  await json(local, `/api/meets/${m.id}/atletas/at-uno`, { metodo: 'PUT', cuerpo: { id: 'at-uno', nombre: 'Ana' } });
  const codigo = (await json(local, `/api/meets/${m.id}`)).json.privado.codigoJuez;
  const base = `/api/meets/${m.id}`;

  // el interruptor «Repetición» viaja con la regie (se limpia a booleano en Node y en Rust)
  await json(local, `${base}/canal`, { metodo: 'POST', cuerpo: { tipo: 'regie', plataforma: 'Tarima 1', datos: { repeticion: 'si' } } });
  await json(local, `${base}/canal`, { metodo: 'POST', cuerpo: { tipo: 'regie', plataforma: 'Tarima 2', datos: {} } });
  const reg = (await json(local, `/api/meets/${m.id}`)).json.regie;
  assert.equal(reg['Tarima 1'].repeticion, true); assert.equal(reg['Tarima 2'].repeticion, false);
  assert.deepEqual((await json(local, `${base}/repeticiones`)).json.repeticiones, [], 'al principio no hay clips');
  let r = await subir(local, `${base}/repeticion/at-uno_S_0`, WEBM);
  assert.equal(r.status, 200, 'el organizador sube'); assert.equal((await r.json()).bytes, WEBM.length);
  r = await fetch(local + `${base}/repeticion/at-uno_S_0`);
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'video/webm'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), WEBM, 'el vídeo sale tal cual');
  const lista = (await json(local, `${base}/repeticiones`)).json.repeticiones;
  assert.equal(lista.length, 1); assert.deepEqual([lista[0].clave, lista[0].aid, lista[0].lev, lista[0].n, lista[0].tipo], ['at-uno_S_0', 'at-uno', 'S', 0, 'video/webm']);
  assert.ok(!JSON.stringify(lista).includes(tmp), 'no se filtran rutas del disco');

  // mp4 sustituye al webm del mismo intento; vuelve a subir lo mismo sin duplicar
  assert.equal((await subir(local, `${base}/repeticion/at-uno_S_0`, MP4, 'video/mp4')).status, 200);
  const l2 = (await json(local, `${base}/repeticiones`)).json.repeticiones;
  assert.equal(l2.length, 1); assert.equal(l2[0].tipo, 'video/mp4');
  assert.equal((await fetch(local + `${base}/repeticion/at-uno_S_0`, { method: 'HEAD' })).headers.get('content-type'), 'video/mp4');

  // validaciones
  assert.equal((await subir(local, `${base}/repeticion/at-uno_X_0`, WEBM)).status, 400, 'clave con levantamiento raro');
  assert.equal((await subir(local, `${base}/repeticion/at-uno_S_5`, WEBM)).status, 400, 'intento fuera de 0-2');
  assert.equal((await subir(local, `${base}/repeticion/..%2F..%2Fx_S_0`, WEBM)).status, 400, 'sin salir de la carpeta');
  assert.equal((await subir(local, `${base}/repeticion/nadie_S_0`, WEBM)).status, 404, 'atleta que no existe');
  assert.equal((await subir(local, `${base}/repeticion/at-uno_B_1`, WEBM, 'text/html')).status, 415, 'tipo no permitido');
  assert.equal((await subir(local, `${base}/repeticion/at-uno_B_1`, Buffer.from('<html>no soy un vídeo</html>'))).status, 400, 'firma de vídeo');
  assert.equal((await subir(local, `${base}/repeticion/at-uno_B_1`, Buffer.concat([WEBM.subarray(0, 4), Buffer.alloc(41 * 1024 * 1024)]))).status, 413, 'más de 40 MB');
  assert.equal((await fetch(local + `${base}/repeticion/at-uno_D_2`)).status, 404, 'sin clip no hay vídeo');
  assert.equal((await json(local, `/api/meets/no-existe/repeticiones`)).estado, 404);

  // código de jueces (otro equipo): con código sí, sin código o con uno malo no
  if (lan) {
    assert.equal((await subir(lan, `${base}/repeticion/at-uno_B_0`, WEBM)).status, 403, 'sin permiso');
    assert.equal((await subir(lan, `${base}/repeticion/at-uno_B_0`, WEBM, 'video/webm', { 'X-Codigo-Juez': 'mal' })).status, 403, 'código incorrecto');
    assert.equal((await subir(lan, `${base}/repeticion/at-uno_B_0`, WEBM, 'video/webm', { 'X-Codigo-Juez': codigo })).status, 200, 'con el código de jueces');
    assert.equal((await fetch(lan + `${base}/repeticion/at-uno_B_0`)).status, 200, 'verlo es público');
    assert.equal((await fetch(lan + `${base}/repeticion/at-uno_B_0`, { method: 'DELETE' })).status, 403, 'borrar es del organizador');
  } else console.log('  (sin red local: se omiten las pruebas desde otro equipo)');

  assert.equal((await fetch(local + `${base}/repeticion/at-uno_S_0`, { method: 'DELETE' })).status, 200);
  assert.equal((await fetch(local + `${base}/repeticion/at-uno_S_0`)).status, 404);
  assert.deepEqual(readdirSync(join(tmp, 'datos', 'repeticiones', m.id)).filter(f => f.endsWith('.tmp')), [], 'sin temporales');
  console.log('repeticiones-api: ok');
} finally {
  await app.cerrar();
  rmSync(tmp, { recursive: true, force: true });
}
