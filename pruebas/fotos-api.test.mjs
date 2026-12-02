// Foto de perfil y canción del último peso muerto (Node y Rust con OPENMEETS_SERVIDOR=rust).
// El organizador (local) y el coach/atleta (con su código, desde otro equipo de la red) suben, cambian y quitan.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';
import { ipsLAN } from '../servidor/acceso.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'om-fotos-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const app = crearApp({ datos: join(tmp, 'datos'), web, espera: 50 });
const puerto = await app.escuchar(0, '0.0.0.0');
const local = `http://127.0.0.1:${puerto}`;
const lan = ipsLAN()[0] ? `http://${ipsLAN()[0]}:${puerto}` : null;
const json = async (base, ruta, o = {}) => {
  const r = await fetch(base + ruta, { method: o.metodo || 'GET', headers: { ...(o.cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(o.cab || {}) }, body: o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* no json */ }
  return { estado: r.status, json: j };
};
const subir = (base, ruta, cuerpo, tipo = 'image/png', cab = {}) => fetch(base + ruta, { method: 'PUT', headers: { 'Content-Type': tipo, ...cab }, body: cuerpo });
const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG = Buffer.concat([FIRMA_PNG, Buffer.alloc(2000, 7)]);
const PNG2 = Buffer.concat([FIRMA_PNG, Buffer.alloc(900, 9)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x10, 0, 0, 0]), Buffer.from('WEBP'), Buffer.alloc(500, 3)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 5)]);
const ID = '4uLU6hMCjMI75M1A2tKUQC';

try {
  const m = (await json(local, '/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Fotos', fecha: '2030-01-01' } })).json;
  const base = `/api/meets/${m.id}`;
  for (const [id, club] of [['at-uno', 'Club Sur'], ['at-dos', 'Club Sur'], ['at-tres', 'Club Norte']]) await json(local, `${base}/atletas/${id}`, { metodo: 'PUT', cuerpo: { id, nombre: id, club } });
  const atleta = async id => (await json(local, base)).json.atletas.find(a => a.id === id);

  /* ---------- foto: organizador ---------- */
  assert.equal((await fetch(local + `${base}/foto/at-uno`)).status, 404, 'sin foto al principio');
  let r = await subir(local, `${base}/foto/at-uno`, PNG);
  assert.equal(r.status, 200); const j = await r.json();
  assert.match(j.foto, new RegExp(`^/api/meets/${m.id}/foto/at-uno\\?v=[0-9a-f]{8}$`));
  assert.equal((await atleta('at-uno')).foto, j.foto, 'atleta.foto apunta a la imagen subida');
  r = await fetch(local + j.foto);
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), PNG);
  r = await subir(local, `${base}/foto/at-uno`, WEBP, 'image/webp'); const j2 = await r.json();
  assert.equal(r.status, 200); assert.notEqual(j2.foto, j.foto, 'otra imagen, otro ?v= (rompe la caché)');
  assert.equal((await fetch(local + `${base}/foto/at-uno`)).headers.get('content-type'), 'image/webp', 'queda solo la última');
  assert.equal((await subir(local, `${base}/foto/at-uno`, JPG, 'image/jpeg')).status, 200);
  assert.deepEqual(readdirSync(join(tmp, 'datos', 'fotos', m.id)).sort(), ['at-uno.jpg'], 'una sola imagen por atleta, sin temporales');

  // el organizador no puede colar la foto de otro atleta; las URL https siguen valiendo
  await json(local, `${base}/atletas/at-dos`, { metodo: 'PUT', cuerpo: { id: 'at-dos', nombre: 'Dos', club: 'Club Sur', foto: (await atleta('at-uno')).foto } });
  assert.equal((await atleta('at-dos')).foto, '', 'la foto de otro atleta no vale');
  await json(local, `${base}/atletas/at-dos`, { metodo: 'PUT', cuerpo: { id: 'at-dos', nombre: 'Dos', club: 'Club Sur', foto: 'https://ejemplo.com/a.jpg' } });
  assert.equal((await atleta('at-dos')).foto, 'https://ejemplo.com/a.jpg');
  const f1 = (await atleta('at-uno')).foto;
  await json(local, `${base}/atletas/at-uno`, { metodo: 'PUT', cuerpo: { id: 'at-uno', nombre: 'Uno', foto: f1 } });
  assert.equal((await atleta('at-uno')).foto, f1, 'guardar la ficha conserva la foto subida');

  // validaciones
  assert.equal((await subir(local, `${base}/foto/at-uno`, PNG, 'text/html')).status, 415);
  assert.equal((await subir(local, `${base}/foto/at-uno`, Buffer.from('<html>no soy imagen</html>'))).status, 400, 'firma');
  assert.equal((await subir(local, `${base}/foto/at-uno`, JPG, 'image/png')).status, 400, 'la firma debe coincidir con el tipo');
  assert.equal((await subir(local, `${base}/foto/at-uno`, Buffer.concat([FIRMA_PNG, Buffer.alloc(1024 * 1024 + 10)]))).status, 413, 'más de 1 MB');
  assert.equal((await subir(local, `${base}/foto/nadie`, PNG)).status, 404, 'atleta que no existe');
  assert.equal((await subir(local, `${base}/foto/..%2F..%2Fx`, PNG)).status, 400, 'sin salir de la carpeta');
  assert.equal((await fetch(local + `${base}/foto/at-uno`, { method: 'POST' })).status, 405);
  assert.equal((await json(local, '/api/meets/no-existe/foto/at-uno')).estado, 404);

  /* ---------- códigos del coach ---------- */
  await json(local, `${base}/declaraciones/codigos`, { metodo: 'POST', cuerpo: { aid: 'at-uno' } });
  await json(local, `${base}/declaraciones/codigos`, { metodo: 'POST', cuerpo: { aid: 'at-tres' } });
  const cods = (await json(local, `${base}/declaraciones/codigos`, { metodo: 'POST', cuerpo: { club: 'Club Sur' } })).json.codigos;
  const cUno = cods.find(c => c.aid === 'at-uno').codigo, cTres = cods.find(c => c.aid === 'at-tres').codigo, cClub = cods.find(c => c.club === 'Club Sur').codigo;

  if (lan) {
    const co = c => ({ 'X-Codigo-Coach': c });
    assert.equal((await subir(lan, `${base}/foto/at-uno`, PNG)).status, 403, 'sin código no se sube');
    assert.equal((await subir(lan, `${base}/foto/at-uno`, PNG, 'image/png', co('MALCODIGO'))).status, 403, 'código incorrecto');
    assert.equal((await subir(lan, `${base}/foto/at-uno`, PNG, 'image/png', co(cTres))).status, 403, 'el código de otro atleta no sirve');
    r = await subir(lan, `${base}/foto/at-uno`, PNG2, 'image/png', co(cUno));
    assert.equal(r.status, 200, 'el atleta sube su foto con su código'); const ja = await r.json();
    assert.equal((await atleta('at-uno')).foto, ja.foto);
    assert.equal((await subir(lan, `${base}/foto/at-dos`, PNG, 'image/png', co(cClub))).status, 200, 'el código del club cubre a sus atletas');
    assert.equal((await subir(lan, `${base}/foto/at-tres`, PNG, 'image/png', co(cClub))).status, 403, 'pero no a los de otro club');
    assert.equal((await fetch(lan + ja.foto)).status, 200, 'verla es público');
    assert.equal((await fetch(lan + `${base}/foto/at-uno`, { method: 'DELETE' })).status, 403, 'quitar también pide código');
    assert.equal((await fetch(lan + `${base}/foto/at-uno`, { method: 'DELETE', headers: co(cUno) })).status, 200);
    assert.equal((await fetch(lan + `${base}/foto/at-uno`)).status, 404); assert.equal((await atleta('at-uno')).foto, undefined, 'sin foto');

    /* ---------- canción ---------- */
    const putC = (a, cuerpo, cab) => json(lan, `${base}/cancion/${a}`, { metodo: 'PUT', cuerpo, cab });
    assert.equal((await putC('at-uno', { spotify: ID })).estado, 403, 'sin código no se elige');
    assert.equal((await putC('at-uno', { spotify: ID }, co(cTres))).estado, 403);
    r = await putC('at-uno', { spotify: `https://open.spotify.com/intl-es/track/${ID}?si=abc` }, co(cUno));
    assert.equal(r.estado, 200); assert.deepEqual(r.json.cancion, { spotify: ID });
    assert.deepEqual((await atleta('at-uno')).cancion, { spotify: ID }, 'se guarda solo el id');
    assert.equal((await putC('at-uno', { spotify: `https://evil.com/track/${ID}` }, co(cUno))).estado, 422, 'URL ajena');
    assert.equal((await putC('at-uno', { spotify: `spotify:album:${ID}` }, co(cUno))).estado, 422, 'solo canciones');
    assert.equal((await putC('at-uno', { spotify: 7 }, co(cUno))).estado, 422);
    assert.deepEqual((await atleta('at-uno')).cancion, { spotify: ID }, 'lo inválido no cambia nada');
    assert.equal((await putC('at-uno', { spotify: null }, co(cUno))).json.cancion, null);
    assert.equal((await atleta('at-uno')).cancion, undefined, 'quitada');
    assert.equal((await putC('at-dos', { spotify: `spotify:track:${ID}` }, co(cClub))).estado, 200, 'el club también');
    assert.equal((await json(lan, `${base}/cancion/at-dos`, { metodo: 'DELETE', cab: co(cClub) })).estado, 200);
    assert.equal((await atleta('at-dos')).cancion, undefined);
  } else console.log('  (sin red local: se omiten las pruebas con código de coach)');

  /* ---------- canción: organizador ---------- */
  r = await json(local, `${base}/cancion/at-tres`, { metodo: 'PUT', cuerpo: { spotify: `https://open.spotify.com/track/${ID}` } });
  assert.equal(r.estado, 200); assert.deepEqual((await atleta('at-tres')).cancion, { spotify: ID });
  await json(local, `${base}/atletas/at-tres`, { metodo: 'PUT', cuerpo: { id: 'at-tres', nombre: 'Tres', cancion: { spotify: 'https://evil.com' } } });
  assert.equal((await atleta('at-tres')).cancion, undefined, 'la ficha no admite URL arbitrarias');
  await json(local, `${base}/atletas/at-tres`, { metodo: 'PUT', cuerpo: { id: 'at-tres', nombre: 'Tres', cancion: { spotify: `https://open.spotify.com/track/${ID}` } } });
  assert.deepEqual((await atleta('at-tres')).cancion, { spotify: ID }, 'el organizador la pone también desde la ficha');
  assert.ok(!JSON.stringify((await json(local, base)).json.atletas).includes(tmp), 'no se filtran rutas del disco');
  console.log('fotos-api: ok');
} finally {
  await app.cerrar();
  rmSync(tmp, { recursive: true, force: true });
}
