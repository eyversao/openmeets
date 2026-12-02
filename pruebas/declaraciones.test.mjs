// Declaración de intentos desde el teléfono del coach: reglas puras y API (Node, o Rust con OPENMEETS_SERVIDOR=rust).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';
import { validarDeclaracion, primerPendiente, siguienteIntento, plazoRestante, posicionEnTarima, aplicarDeclaracion, codigoDeTexto, urlCoach } from '../web/js/nucleo/declaraciones.js';

/* ---------- reglas puras ---------- */
const it = (kg = null, r = null, extra = {}) => ({ kg, r, rec: false, alFinal: false, ...extra });
const ana = () => ({ id: 'a1', nombre: 'Ana', plataforma: 'Tarima 1', intentos: { S: [it(100, 1), it(), it()], B: [it(), it(), it()], D: [it(), it(), it()] } });
const v = (o, a = ana()) => validarDeclaracion({ meet: { federacion: 'IPF' }, atleta: a, lev: 'S', n: 1, kg: 102.5, ahora: 1000, ...o });

assert.equal(primerPendiente(ana(), 'S'), 1);
assert.deepEqual(siguienteIntento(ana()), { lev: 'S', n: 1, kg: null });
assert.equal(v({}).ok, true);
assert.match(v({ kg: 100 }).motivo, /al menos 102\.5/, 'tras un válido hay que subir');
assert.match(v({ kg: 103 }).motivo, /2\.5 en 2\.5/);
assert.match(v({ n: 2 }).motivo, /siguiente intento/);
assert.match(v({ kg: 0 }).motivo, /peso válido/);
assert.match(v({ lev: 'X' }).motivo, /no compite/);
assert.match(v({}, { ...ana(), estado: 'retirado' }).motivo, /retirado/);
assert.match(validarDeclaracion({ meet: { cerrado: true }, atleta: ana(), lev: 'S', n: 1, kg: 105 }).motivo, /terminó/);
// tras un nulo se puede repetir el mismo peso
const nula = { ...ana(), intentos: { ...ana().intentos, S: [it(100, -1), it(), it()] } };
assert.equal(v({ kg: 100 }, nula).ok, true);
// récord: 0,5 kg en IPF, IPL, USPA, WRPF y USAPL (sus reglamentos) y solo si el intento va por récord
const rec = { ...ana(), intentos: { ...ana().intentos, S: [it(100, 1), it(null, null, { rec: true }), it()] } };
assert.equal(v({ kg: 102.5 }, rec).ok, true);
assert.equal(v({ kg: 103 }, rec).ok, true);
assert.equal(validarDeclaracion({ meet: { federacion: 'GPC' }, atleta: rec, lev: 'S', n: 1, kg: 103 }).ok, false, 'sin reglamento confirmado, 2,5');
for (const f of ['IPL', 'USPA', 'WRPF', 'USAPL']) assert.equal(validarDeclaracion({ meet: { federacion: f }, atleta: rec, lev: 'S', n: 1, kg: 103 }).ok, true, `${f}: récord de 0,5 kg`);
// un cambio libre; desde el segundo solo sube
const una = { ...ana(), intentos: { ...ana().intentos, S: [it(100, 1), it(110, null, { cambios: 1 }), it()] } };
assert.match(v({ kg: 105 }, una).motivo, /solo puede subir/);
assert.equal(v({ kg: 112.5 }, una).ok, true);
assert.match(v({ kg: 110 }, una).motivo, /ya está declarado/);
// tercer peso muerto: 2 cambios como máximo
const d3 = { ...ana(), intentos: { S: [], B: [], D: [it(200, 1), it(210, 1), it(220, null, { cambios: 2 })] } };
assert.match(v({ lev: 'D', n: 2, kg: 225 }, d3).motivo, /2 cambios/);
assert.equal(v({ lev: 'D', n: 2, kg: 225 }, { ...d3, intentos: { ...d3.intentos, D: [it(200, 1), it(210, 1), it(220, null, { cambios: 1 })] } }).ok, true);
// tarima y plazo
const vivoTarima = { lev: 'S', actual: { aid: 'a1', n: 1 } };
assert.match(v({ vivo: vivoTarima }).motivo, /llamado a la tarima/);
assert.equal(v({ vivo: vivoTarima, mesa: true }).ok, true);
const vivoPlazo = { lev: 'S', juzgado: { aid: 'a1', n: 0 }, siguienteHasta: 5000 };
assert.equal(v({ vivo: vivoPlazo, ahora: 4000 }).ok, true);
assert.match(v({ vivo: vivoPlazo, ahora: 6000 }).motivo, /Pasó el minuto/);
assert.equal(plazoRestante(vivoPlazo, 'a1', 3000), 2000);
assert.equal(plazoRestante(vivoPlazo, 'a2', 3000), null);
assert.equal(posicionEnTarima({ actual: { aid: 'a1' } }, 'a1'), 'tarima');
assert.equal(posicionEnTarima({ siguientes: [{ aid: 'a2' }, { aid: 'a1' }] }, 'a1'), 'cola');
// aplicar cuenta el cambio solo si ya había peso
const x = ana(); assert.equal(aplicarDeclaracion(x, 'S', 1, 105), null); assert.equal(x.intentos.S[1].cambios, undefined);
aplicarDeclaracion(x, 'S', 1, 107.5); assert.equal(x.intentos.S[1].cambios, 1);
assert.equal(codigoDeTexto('https://x.co/meets/m/coach?c=k7m2-qx9p'), 'K7M2QX9P');
assert.equal(codigoDeTexto(' k7m2qx9p '), 'K7M2QX9P');
assert.equal(codigoDeTexto('hola'), '');
assert.equal(urlCoach('http://1.2.3.4:5080/', 'meet-1', 'ABC234XY'), 'http://1.2.3.4:5080/meets/meet-1/coach?c=ABC234XY');

/* ---------- API ---------- */
const tmp = mkdtempSync(join(tmpdir(), 'om-decl-'));
const web = join(tmp, 'web'); mkdirSync(web); writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const app = crearApp({ datos: join(tmp, 'datos'), web, espera: 20 });
const puerto = await app.escuchar(0, '127.0.0.1');
const base = `http://127.0.0.1:${puerto}`;
const pedir = async (ruta, { metodo = 'GET', cuerpo } = {}) => {
  const r = await fetch(base + ruta, { method: metodo, headers: cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text(); let json = null; try { json = JSON.parse(texto); } catch { /* texto */ }
  return { estado: r.status, json, texto };
};
const atleta = (id, nombre, club, intentos) => ({ id, nombre, sexo: 'M', club, division: 'Open', equipamiento: 'raw', peso: 83, clase: '-83', plataforma: 'Tarima 1', sesion: '1', grupo: 'A', lote: 1, intentos });
const tres = (...l) => [0, 1, 2].map(i => l[i] || it());

try {
  let r = await pedir('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Declaraciones', federacion: 'IPF' } });
  const id = r.json.id;
  const ruta = `/api/meets/${id}`;
  r = await pedir(`${ruta}/atletas`, { metodo: 'POST', cuerpo: { atletas: [
    atleta('a1', 'Ana', 'Club X', { S: tres(it(100, 1)), B: tres(), D: tres() }),
    atleta('a2', 'Beto', 'Club X', { S: tres(), B: tres(), D: tres() }),
    atleta('a3', 'Carla', 'Club Y', { S: tres(), B: tres(), D: tres(it(200, 1), it(210, 1), it(220, null, { cambios: 2 })) }),
  ] } });
  assert.equal(r.estado, 200);
  const D = `${ruta}/declaraciones`;
  const declarar = (codigo, aid, lev, n, kg) => pedir(`${ruta}/coach/declarar`, { metodo: 'POST', cuerpo: { codigo, aid, lev, n, kg } });

  // la mesa crea códigos
  r = await pedir(`${D}/codigos`, { metodo: 'POST', cuerpo: { todos: true } });
  assert.equal(r.estado, 200); assert.equal(r.json.codigos.length, 3);
  assert.equal((await pedir(`${D}/codigos`, { metodo: 'POST', cuerpo: {} })).estado, 400);
  assert.equal((await pedir(`${D}/codigos`, { metodo: 'POST', cuerpo: { aid: 'nadie' } })).estado, 404);
  const codA1 = r.json.codigos.find(c => c.aid === 'a1').codigo;
  assert.match(codA1, /^[A-HJKMNP-Z2-9]{8}$/);
  r = await pedir(`${D}/codigos`, { metodo: 'POST', cuerpo: { club: 'Club X' } });
  const codClub = r.json.codigos.find(c => c.club === 'Club X').codigo;
  assert.equal(r.json.codigos.length, 4);
  r = await pedir(`${D}/codigos`, { metodo: 'POST', cuerpo: { aid: 'a1' } }); // sin regenerar: se conserva
  assert.equal(r.json.codigos.find(c => c.aid === 'a1').codigo, codA1);

  // entrar
  assert.equal((await pedir(`${ruta}/coach/entrar`, { metodo: 'POST', cuerpo: { codigo: 'NOEXISTE' } })).estado, 403);
  assert.equal((await pedir(`${ruta}/coach/entrar`, { metodo: 'POST', cuerpo: { codigo: `https://x/meets/${id}/coach?c=${codA1}` } })).json.aids.join(), 'a1');
  r = await pedir(`${ruta}/coach/entrar`, { metodo: 'POST', cuerpo: { codigo: codClub } });
  assert.equal(r.json.tipo, 'club'); assert.deepEqual(r.json.aids.sort(), ['a1', 'a2']); assert.equal(r.json.modo, 'mesa');

  // un código solo sirve para sus atletas
  assert.equal((await declarar(codA1, 'a2', 'S', 0, 100)).estado, 403);
  assert.equal((await declarar(codA1, 'a3', 'S', 0, 100)).estado, 403);
  // reglas en el servidor
  assert.equal((await declarar(codA1, 'a1', 'S', 1, 100)).estado, 422, 'tras un válido hay que subir');
  assert.equal((await declarar(codA1, 'a1', 'S', 1, 103)).estado, 422, 'múltiplos de 2,5');
  assert.equal((await declarar(codA1, 'a1', 'S', 2, 110)).estado, 422, 'solo el siguiente');
  assert.equal((await declarar(codA1, 'a1', 'S', 1, 'mucho')).estado, 422);

  // modo mesa: queda pendiente y no toca el atleta
  r = await declarar(codA1, 'a1', 'S', 1, 102.5);
  assert.equal(r.estado, 200); assert.equal(r.json.estado, 'pendiente');
  assert.equal((await pedir(ruta)).json.atletas.find(a => a.id === 'a1').intentos.S[1].kg, null);
  r = await declarar(codClub, 'a1', 'S', 1, 105); // reemplaza a la pendiente
  const did = r.json.item.id;
  let lista = (await pedir(D)).json;
  assert.equal(lista.items.filter(i => i.estado === 'pendiente').length, 1);
  assert.equal((await pedir(`${D}/${did}`, { metodo: 'PATCH', cuerpo: { estado: 'quizá' } })).estado, 400);
  assert.equal((await pedir(`${D}/noexiste`, { metodo: 'PATCH', cuerpo: { estado: 'aceptada' } })).estado, 404);
  r = await pedir(`${D}/${did}`, { metodo: 'PATCH', cuerpo: { estado: 'aceptada' } });
  assert.equal(r.estado, 200); assert.equal(r.json.item.estado, 'aceptada');
  assert.equal((await pedir(`${D}/${did}`, { metodo: 'PATCH', cuerpo: { estado: 'rechazada' } })).estado, 409, 'ya resuelta');
  let a1 = (await pedir(ruta)).json.atletas.find(a => a.id === 'a1');
  assert.equal(a1.intentos.S[1].kg, 105);
  // segundo peso: ahora es un cambio (cuenta) y desde el segundo solo puede subir
  r = await declarar(codA1, 'a1', 'S', 1, 107.5); assert.equal(r.json.estado, 'pendiente');
  assert.equal((await pedir(`${D}/${r.json.item.id}`, { metodo: 'PATCH', cuerpo: { estado: 'aceptada' } })).estado, 200);
  a1 = (await pedir(ruta)).json.atletas.find(a => a.id === 'a1');
  assert.equal(a1.intentos.S[1].kg, 107.5); assert.equal(a1.intentos.S[1].cambios, 1);
  assert.equal((await declarar(codA1, 'a1', 'S', 1, 102.5)).estado, 422, 'tras un cambio solo sube');
  // rechazar no cambia nada
  r = await declarar(codA1, 'a1', 'S', 1, 110);
  await pedir(`${D}/${r.json.item.id}`, { metodo: 'PATCH', cuerpo: { estado: 'rechazada' } });
  assert.equal((await pedir(ruta)).json.atletas.find(a => a.id === 'a1').intentos.S[1].kg, 107.5);

  // modo automático
  assert.equal((await pedir(`${D}/config`, { metodo: 'PUT', cuerpo: { modo: 'raro' } })).estado, 400);
  assert.equal((await pedir(`${D}/config`, { metodo: 'PUT', cuerpo: { modo: 'auto' } })).json.modo, 'auto');
  r = await declarar(codClub, 'a2', 'S', 0, 140);
  assert.equal(r.json.estado, 'aplicada');
  assert.equal((await pedir(ruta)).json.atletas.find(a => a.id === 'a2').intentos.S[0].kg, 140);

  // tercer peso muerto: 2 cambios como máximo
  const codA3 = (await pedir(D)).json.codigos.find(c => c.aid === 'a3').codigo;
  r = await declarar(codA3, 'a3', 'D', 2, 225);
  assert.equal(r.estado, 422); assert.match(r.json.error, /2 cambios/);

  // tarima y plazo según lo publicado por la mesa
  const publicar = datos => pedir(`${ruta}/canal`, { metodo: 'POST', cuerpo: { tipo: 'vivo', plataforma: 'Tarima 1', datos: { version: Date.now(), ...datos } } });
  await publicar({ lev: 'S', actual: { aid: 'a1', n: 1 } });
  r = await declarar(codA1, 'a1', 'S', 1, 112.5);
  assert.equal(r.estado, 422); assert.match(r.json.error, /llamado a la tarima/);
  await publicar({ lev: 'S', juzgado: { aid: 'a1', n: 0 }, siguienteHasta: Date.now() - 5000 });
  assert.match((await declarar(codA1, 'a1', 'S', 1, 112.5)).json.error, /Pasó el minuto/);
  await publicar({ lev: 'S', juzgado: { aid: 'a1', n: 0 }, siguienteHasta: Date.now() + 50000 });
  assert.equal((await declarar(codA1, 'a1', 'S', 1, 112.5)).json.estado, 'aplicada');

  // apagadas
  await pedir(`${D}/config`, { metodo: 'PUT', cuerpo: { modo: 'apagada' } });
  assert.equal((await declarar(codA1, 'a1', 'B', 0, 80)).estado, 403);
  assert.equal((await pedir(`${ruta}/coach/entrar`, { metodo: 'POST', cuerpo: { codigo: codA1 } })).json.modo, 'apagada');

  // check-in: marca presente y quita «no presentado»
  await pedir(`${ruta}/atletas/a2`, { metodo: 'PUT', cuerpo: { ...(await pedir(ruta)).json.atletas.find(a => a.id === 'a2'), estado: 'no_presentado' } });
  r = await pedir(`${D}/presente`, { metodo: 'POST', cuerpo: { aid: 'a2' } });
  assert.equal(r.estado, 200); assert.equal(r.json.atleta.estado, undefined);
  assert.ok((await pedir(D)).json.presentes.a2 > 0);
  assert.equal((await pedir(`${D}/presente`, { metodo: 'POST', cuerpo: { aid: 'nadie' } })).estado, 404);

  // revocar y regenerar
  r = await pedir(`${D}/codigos`, { metodo: 'POST', cuerpo: { aid: 'a1', regenerar: true } });
  const nuevo = r.json.codigos.find(c => c.aid === 'a1').codigo;
  assert.notEqual(nuevo, codA1);
  assert.equal((await pedir(`${ruta}/coach/entrar`, { metodo: 'POST', cuerpo: { codigo: codA1 } })).estado, 403, 'el código viejo ya no sirve');
  await pedir(`${D}/codigos`, { metodo: 'POST', cuerpo: { revocar: nuevo } });
  assert.equal((await pedir(D)).json.codigos.some(c => c.codigo === nuevo), false);
  assert.equal((await pedir('/api/meets/no-existe/declaraciones')).estado, 404);

  console.log('declaraciones: todo bien');
} finally { await app.cerrar(); }
