// Federación (API): los roles transmisión, jueces y cargadores (cada uno con su parte del canal). Aparte de federacion-api porque el límite de PIN es de 5 por minuto y por IP.
// Los roles de equipo solo existen fuera de loopback, así que se prueba contra la IP de la red local (sin red, esa parte se omite).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';
import { ipsLAN } from '../servidor/acceso.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'om-fedroles-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const app = crearApp({ datos: join(tmp, 'datos'), web, espera: 20 });
const puerto = await app.escuchar(0, '0.0.0.0');
const local = `http://127.0.0.1:${puerto}`;
const lan = ipsLAN()[0] ? `http://${ipsLAN()[0]}:${puerto}` : null;

const pedir = async (base, ruta, { metodo = 'GET', cuerpo, cookie } = {}) => {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text();
  let json = null; try { json = JSON.parse(texto); } catch { /* no es JSON */ }
  return { estado: r.status, json, texto, cab: r.headers };
};
const org = (ruta, o) => pedir(local, ruta, o);
const intento = (kg, r = null) => ({ kg, r, rec: false, alFinal: false });
const atleta = (id, nombre, plataforma, o = {}) => ({ id, nombre, sexo: 'M', club: 'Club', division: 'Open', equipamiento: 'raw', peso: 82, clase: '-83', plataforma, sesion: '1', grupo: 'A', lote: 1, rack: { S: 4, B: 2 },
  intentos: { S: [intento(100), intento(110), intento(120)], B: [intento(80), intento(85), intento(90)], D: [intento(120), intento(130), intento(140)] }, ...o });

try {
  const id = (await org('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Roles nuevos', fecha: '2026-09-01', federacion: 'IPF', plataformas: ['Tarima 1'] } })).json.id, base = `/api/meets/${id}`;
  await org(`${base}/atletas/a1`, { metodo: 'PUT', cuerpo: atleta('a1', 'Ana Uno', 'Tarima 1') });
  const nuevo = async o => { const r = await org(`${base}/roles`, { metodo: 'POST', cuerpo: o }); assert.equal(r.estado, 201, r.texto); return r.json; };
  const [tx, ju, ca] = [await nuevo({ nombre: 'Tere', rol: 'transmision' }), await nuevo({ nombre: 'Juan', rol: 'jueces' }), await nuevo({ nombre: 'Carla', rol: 'cargadores' })];
  assert.equal((await org(`${base}/roles`, { metodo: 'POST', cuerpo: { nombre: 'X', rol: 'camarografo' } })).estado, 400);
  if (!lan) console.log('federacion-roles: sin red local, se omite la parte de roles'); else {
    const ext = (ruta, o) => pedir(lan, ruta, o);
    const entrar = async r => { const x = await ext('/api/rol/entrar', { metodo: 'POST', cuerpo: { pin: r.pin } }); return { rol: x.json.rol, cookie: (x.cab.get('set-cookie') || '').split(';')[0] }; };
    const [eTx, eJu, eCa] = [await entrar(tx), await entrar(ju), await entrar(ca)];
    assert.deepEqual([eTx.rol, eJu.rol, eCa.rol], ['transmision', 'jueces', 'cargadores']);
    const canal = (c, cuerpo) => ext(`${base}/canal`, { metodo: 'POST', cookie: c, cuerpo }).then(r => r.estado);
    assert.equal(await canal(eTx.cookie, { tipo: 'regie', plataforma: 'Tarima 1', datos: { version: 1 } }), 200, 'transmisión escribe la regie');
    assert.equal(await canal(eTx.cookie, { tipo: 'limpiar', plataforma: 'Tarima 1' }), 403, 'transmisión no limpia votos');
    assert.equal((await ext(`${base}/atletas/a1`, { metodo: 'PUT', cuerpo: atleta('a1', 'Hack', 'Tarima 1'), cookie: eTx.cookie })).estado, 403);
    assert.equal(await canal(eJu.cookie, { tipo: 'limpiar', plataforma: 'Tarima 1' }), 200, 'jueces limpian votos');
    assert.equal(await canal(eJu.cookie, { tipo: 'regie', plataforma: 'Tarima 1', datos: { version: 1 } }), 403, 'jueces no tocan la regie');
    assert.equal((await ext(base, { metodo: 'PATCH', cuerpo: { nombre: 'Robado' }, cookie: eJu.cookie })).estado, 403);
    assert.equal(await canal(eCa.cookie, { tipo: 'limpiar', plataforma: 'Tarima 1' }), 403, 'cargadores no escriben');
    assert.equal((await ext(base, { cookie: eCa.cookie })).json.privado, undefined, 'cargadores ven solo lo público');
  }
  console.log('federacion-roles OK');
} finally { await app.cerrar(); rmSync(tmp, { recursive: true, force: true }); }
