// Documento de identidad (dato sensible): normalización, privacidad (vista pública, canal, CSV, perfiles), clave de perfil por hash,
// foto por perfil con la clave nueva y copia/restauración. Node y Rust (OPENMEETS_SERVIDOR=rust).
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';
import { ipsLAN } from '../servidor/acceso.mjs';
import { limpiarDocumento, claveDocumento } from '../web/js/nucleo/validar.js';
import { sha256hex } from '../web/js/nucleo/sha256.js';
import { createHash } from 'node:crypto';

// --- unidades puras
assert.equal(sha256hex('CC|1234567|'), createHash('sha256').update('CC|1234567|').digest('hex'), 'SHA-256 propio igual al de Node');
assert.deepEqual(limpiarDocumento({ tipo: 'CC', numero: ' 1.234 567 ' }), { tipo: 'CC', numero: '1234567' });
assert.deepEqual(limpiarDocumento({ tipo: 'XX', numero: 'ab-123', pais: 've' }), { tipo: 'otro', numero: 'AB-123', pais: 'VE' });
assert.equal(limpiarDocumento({ tipo: 'CC', numero: '   ' }), null);
assert.equal(limpiarDocumento(null), null);
assert.throws(() => limpiarDocumento({ numero: 'a b!c' }), /documento/i);
assert.throws(() => limpiarDocumento({ numero: '12' }), /documento/i);
assert.match(claveDocumento({ tipo: 'CC', numero: '1234567' }), /^doc-[0-9a-f]{24}$/);
assert.equal(claveDocumento({ tipo: 'CC', numero: '1234567' }), 'doc-1d42a4b839eb3782eee53392', 'valor fijo: Node y Rust deben dar el mismo hash');

const tmp = mkdtempSync(join(tmpdir(), 'om-doc-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const datos = join(tmp, 'datos');
const app = crearApp({ datos, web, espera: 50 });
const puerto = await app.escuchar(0, '0.0.0.0');
const L = `http://127.0.0.1:${puerto}`;
const lan = ipsLAN()[0] ? `http://${ipsLAN()[0]}:${puerto}` : null;
const pedir = async (base, ruta, o = {}) => {
  const r = await fetch(base + ruta, { method: o.metodo || 'GET', headers: o.cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}, body: o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined });
  const texto = await r.text(); let json = null; try { json = JSON.parse(texto); } catch { /* no json */ }
  return { estado: r.status, json, texto };
};
const org = (ruta, o) => pedir(L, ruta, o);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(1500, 7)]);
const NUM = '1234567890'; // el número que NUNCA debe aparecer en algo público
const sinNumero = (texto, donde) => { assert.ok(!texto.includes(NUM) && !texto.includes('1.234.567.890'), `el documento se filtró en: ${donde}`); };

const leerSSE = (base, ruta) => new Promise(ok => {
  const u = new URL(base + ruta); const msgs = [];
  const req = http.get({ host: u.hostname, port: u.port, path: u.pathname }, res => {
    let buf = '';
    res.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const bloque = buf.slice(0, i); buf = buf.slice(i + 2); const l = bloque.split('\n').find(x => x.startsWith('data: ')); if (l) msgs.push(l.slice(6)); } });
    ok({ msgs, cerrar: () => req.destroy() });
  });
  req.on('error', () => {});
});

let sse, ssePub;
try {
  const A = (await org('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Doc A', fecha: '2030-01-01' } })).json;
  const B = (await org('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Doc B', fecha: '2030-02-01' } })).json;
  sse = await leerSSE(L, `/api/meets/${A.id}/canal`);
  ssePub = lan ? await leerSSE(lan, `/api/meets/${A.id}/canal`) : null;
  const put = (m, aid, c) => org(`/api/meets/${m}/atletas/${aid}`, { metodo: 'PUT', cuerpo: { id: aid, sexo: 'M', ...c } });

  // dos homónimos del mismo sexo en el meet A
  await put(A.id, 'at-juan1', { nombre: 'Juan Pérez' });
  await put(A.id, 'at-juan2', { nombre: 'Juan Pérez' });
  await put(A.id, 'at-sindoc', { nombre: 'Pedro Sin Documento' });

  /* ---------- 1. alta y normalización ---------- */
  assert.equal((await org(`/api/meets/${A.id}/atletas/at-juan1/documento`, { metodo: 'PUT', cuerpo: { tipo: 'CC', numero: 'a b!' } })).estado, 400);
  assert.equal((await org(`/api/meets/${A.id}/atletas/at-juan1/documento`, { metodo: 'PUT', cuerpo: { tipo: 'CC', numero: '' } })).estado, 400, 'sin número no hay documento');
  assert.equal((await org(`/api/meets/${A.id}/atletas/no-existe/documento`, { metodo: 'PUT', cuerpo: { tipo: 'CC', numero: NUM } })).estado, 404);
  let r = await org(`/api/meets/${A.id}/atletas/at-juan1/documento`, { metodo: 'PUT', cuerpo: { tipo: 'CC', numero: '1.234.567.890' } });
  assert.equal(r.estado, 200); assert.deepEqual(r.json.documento, { tipo: 'CC', numero: NUM });
  assert.equal((await org(`/api/meets/${A.id}/atletas/at-juan2/documento`, { metodo: 'PUT', cuerpo: { tipo: 'PAS', numero: 'ab123456', pais: 've' } })).estado, 200);
  assert.equal((await org(`/api/meets/${A.id}/atletas/at-juan2/documento`, { metodo: 'GET' })).estado, 405);

  /* ---------- 2. privacidad ---------- */
  const m = (await org(`/api/meets/${A.id}`)).json;
  assert.deepEqual(m.privado.documentos['at-juan1'], { tipo: 'CC', numero: NUM }, 'el organizador sí lo lee');
  assert.deepEqual(m.privado.documentos['at-juan2'], { tipo: 'PAS', numero: 'AB123456', pais: 'VE' });
  for (const a of m.atletas) assert.equal(a.documento, undefined, 'el atleta no lleva el documento');
  if (lan) {
    const pub = await pedir(lan, `/api/meets/${A.id}`);
    assert.equal(pub.estado, 200); assert.equal(pub.json.privado, undefined); sinNumero(pub.texto, 'GET público del meet');
    assert.equal((await pedir(lan, `/api/meets/${A.id}/atletas/at-juan1/documento`, { metodo: 'PUT', cuerpo: { tipo: 'CC', numero: '9999999' } })).estado, 403, 'el público no puede escribirlo');
    assert.equal((await pedir(lan, `/api/meets/${A.id}/atletas/at-juan1/documento`, { metodo: 'DELETE' })).estado, 403);
  }
  sinNumero((await org(`/api/meets/${A.id}/resultados.csv`)).texto, 'resultados.csv');
  const opl = await org(`/api/meets/${A.id}/openpowerlifting.csv`);
  if (opl.estado === 200) sinNumero(opl.texto, 'openpowerlifting.csv');
  sinNumero((await org('/api/atletas')).texto, 'lista de perfiles');
  sinNumero((await org('/api/meets')).texto, 'lista de meets');
  await new Promise(r2 => setTimeout(r2, 200));
  // el canal: ningún evento de tipo atleta ni meet-cambio lleva el número; el meet inicial público tampoco
  for (const x of sse.msgs) { const j = JSON.parse(x); if (j.tipo === 'atleta' || j.tipo === 'meet-cambio') sinNumero(x, `canal ${j.tipo}`); }
  if (ssePub) for (const x of ssePub.msgs) sinNumero(x, 'canal público');

  /* ---------- 3. perfiles: la clave es un hash, no el número ---------- */
  const lista = (await org('/api/atletas?q=juan')).json.atletas;
  assert.equal(lista.length, 2, 'dos homónimos con documentos distintos son dos fichas');
  for (const f of lista) assert.match(f.slug, /^doc-[0-9a-f]{24}$/);
  assert.ok(lista.every(f => !f.slug.includes(NUM)));
  const sluga = claveDocumento({ tipo: 'CC', numero: NUM });
  assert.ok(lista.some(f => f.slug === sluga));
  // el mismo documento en otro meet, con otro nombre escrito: se une a la misma ficha
  await put(B.id, 'at-jp', { nombre: 'J. Pérez Gómez' });
  assert.equal((await org(`/api/meets/${B.id}/atletas/at-jp/documento`, { metodo: 'PUT', cuerpo: { tipo: 'CC', numero: NUM } })).estado, 200);
  const ficha = await org(`/api/atletas/${sluga}`);
  assert.equal(ficha.estado, 200); assert.equal(ficha.json.perfil.meets, 2, 'une los dos meets por documento');
  sinNumero(ficha.texto, 'ficha de perfil');
  // sin documento: sigue por nombre y sexo
  assert.equal((await org('/api/atletas?q=pedro')).json.atletas[0].slug, 'pedro-sin-documento-m');

  /* ---------- 4. foto por perfil con la clave nueva ---------- */
  const up = (m2, aid) => fetch(`${L}/api/meets/${m2}/foto/${aid}`, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG });
  assert.equal((await up(A.id, 'at-sindoc')).status, 200);
  assert.equal((await fetch(`${L}/api/perfiles/pedro-sin-documento-m/foto`)).status, 200, 'sin documento: clave vieja');
  assert.equal((await up(A.id, 'at-juan1')).status, 200);
  assert.equal((await fetch(`${L}/api/perfiles/${sluga}/foto`)).status, 200, 'con documento: clave nueva (hash)');
  assert.equal((await fetch(`${L}/api/perfiles/juan-perez-m/foto`)).status, 404, 'no se guarda con la clave por nombre');
  assert.ok(!readdirSync(join(datos, 'fotos', 'perfiles')).some(f => f.includes(NUM)), 'el número no está en ningún nombre de archivo');
  // el homónimo (otro documento) no hereda la foto de Juan; Pedro sí se hereda por la clave vieja (compatibilidad)
  const juan2 = (await org(`/api/meets/${A.id}`)).json.atletas.find(a => a.id === 'at-juan2');
  assert.equal(juan2.foto, undefined);
  const pedro2 = (await put(B.id, 'at-pedro2', { nombre: 'Pedro Sin Documento' })).json;
  assert.match(pedro2.foto, /\/foto\/at-pedro2\?v=/, 'el atleta sin documento hereda la foto guardada con la clave vieja');
  // el alta en otro meet con el mismo documento hereda la foto de su ficha: se manda con el lote
  const lote = await org(`/api/meets/${B.id}/atletas`, { metodo: 'POST', cuerpo: { atletas: [
    { id: 'at-csv1', nombre: 'Nombre Distinto', sexo: 'M', documento: { tipo: 'CC', numero: NUM } },
    { id: 'at-csv2', nombre: 'Juan Pérez', sexo: 'M', documento: { tipo: 'CC', numero: '77777777' } },
    { id: 'at-csv3', nombre: 'Sin Doc Csv', sexo: 'F' },
  ] } });
  assert.equal(lote.estado, 200);
  const mb = (await org(`/api/meets/${B.id}`)).json;
  assert.match(mb.atletas.find(a => a.id === 'at-csv1').foto, /\/foto\/at-csv1\?v=/, 'heredó por documento aunque el nombre sea otro');
  assert.equal(mb.atletas.find(a => a.id === 'at-csv2').foto, undefined, 'homónimo con otro documento no hereda');
  assert.equal(mb.privado.documentos['at-csv1'].numero, NUM); assert.equal(mb.privado.documentos['at-csv3'], undefined);
  for (const a of mb.atletas) assert.equal(a.documento, undefined);
  assert.equal((await org(`/api/meets/${B.id}/atletas`, { metodo: 'POST', cuerpo: { atletas: [{ id: 'at-mal', nombre: 'Mal Doc', sexo: 'M', documento: { numero: '!!' } }] } })).estado, 400);

  /* ---------- 5. copia, restauración y borrado ---------- */
  const copia = (await org(`/api/meets/${A.id}/export.json`)).json;
  assert.equal(copia.privado.documentos['at-juan1'].numero, NUM, 'la copia del organizador conserva el documento');
  assert.equal((await org(`/api/meets/${A.id}/atletas/at-juan1`, { metodo: 'DELETE' })).estado, 200);
  assert.equal((await org(`/api/meets/${A.id}`)).json.privado.documentos['at-juan1'], undefined, 'al borrar al atleta se borra su documento');
  assert.equal((await org(`/api/meets/${A.id}/atletas/at-juan2/documento`, { metodo: 'DELETE' })).estado, 200);
  assert.equal((await org(`/api/meets/${A.id}`)).json.privado.documentos['at-juan2'], undefined);
  assert.equal((await org('/api/meets/importar?reemplazar=1', { metodo: 'POST', cuerpo: copia })).estado, 201);
  assert.equal((await org(`/api/meets/${A.id}`)).json.privado.documentos['at-juan1'].numero, NUM, 'al restaurar vuelve el documento');
  /* ---------- 6. inscripción pública con documento ---------- */
  const fut = new Date(); fut.setDate(fut.getDate() + 40);
  const C = (await org('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Doc C', fecha: fut.toISOString().slice(0, 10), federacion: 'IPF' } })).json;
  assert.equal((await org(`/api/meets/${C.id}/inscripciones/config`, { metodo: 'PUT', cuerpo: { abiertas: true } })).estado, 200);
  const form = { nombre: 'Luis Gomez', sexo: 'M', nacimiento: '1995-03-04', division: 'Open', equipamiento: 'raw', pesoEstimado: 82, contacto: 'luis@correo.com', acepto: true };
  assert.equal((await org(`/api/meets/${C.id}/inscripciones`, { metodo: 'POST', cuerpo: { ...form, documento: { tipo: 'CC', numero: '??' } } })).estado, 400);
  const ins = await org(`/api/meets/${C.id}/inscripciones`, { metodo: 'POST', cuerpo: { ...form, documento: { tipo: 'CC', numero: '55.667.788' } } });
  assert.equal(ins.estado, 201);
  const insLista = (await org(`/api/meets/${C.id}/inscripciones`)).json;
  assert.deepEqual(insLista.items[0].documento, { tipo: 'CC', numero: '55667788' }, 'el organizador ve el documento de la inscripción');
  if (lan) { const e = await pedir(lan, `/api/meets/${C.id}/inscripciones/estado`); assert.ok(!e.texto.includes('55667788')); assert.equal((await pedir(lan, `/api/meets/${C.id}/inscripciones`)).estado, 403); }
  assert.ok(!(await org(`/api/meets/${C.id}/inscripciones.csv`)).texto.includes('55667788'), 'el CSV de inscripciones no lleva el documento');
  const conf = (await org(`/api/meets/${C.id}/inscripciones/${insLista.items[0].id}`, { metodo: 'PATCH', cuerpo: { estado: 'confirmado' } })).json;
  const mc = (await org(`/api/meets/${C.id}`)).json;
  assert.equal(mc.atletas.length, 1); assert.equal(mc.atletas[0].documento, undefined);
  assert.equal(mc.privado.documentos[conf.item.aid].numero, '55667788', 'al confirmar pasa a meet.privado.documentos');
  assert.equal((await org(`/api/meets/${C.id}/inscripciones/${insLista.items[0].id}`, { metodo: 'PATCH', cuerpo: { estado: 'rechazado' } })).estado, 200);
  assert.equal(Object.keys((await org(`/api/meets/${C.id}`)).json.privado.documentos || {}).length, 0, 'al des-confirmar se quita');
  if (lan) sinNumero((await pedir(lan, `/api/meets/${C.id}`)).texto, 'GET público');
  console.log('documento-api: ok');
} finally {
  sse?.cerrar(); ssePub?.cerrar();
  await app.cerrar();
  rmSync(tmp, { recursive: true, force: true });
}
