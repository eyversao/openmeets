// Pantallas públicas: barras que faltan, calentamiento, cargadores, board, roster y ficha.
import assert from 'node:assert/strict';
const P = await import(new URL('../web/js/nucleo/pantallas.js', import.meta.url).href);
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);

const at = (id, nombre, sesion, grupo, lote, extra = {}) => ({ ...C.nuevoAtleta({ id, nombre, sesion, grupo, lote, peso: 70, clase: '74', rack: { S: 10 } }), ...extra });
const set = (a, lev, n, kg, r = null) => { a.intentos[lev][n] = { ...a.intentos[lev][n], kg, r }; return a; };
const ana = set(set(at('a', 'Ana', '1', 'A', 1), 'S', 0, 100, 1), 'S', 1, 110);
const bea = set(set(at('b', 'Bea', '1', 'A', 2), 'S', 0, 100), 'S', 1, 105);
const cris = set(at('c', 'Cris', '1', 'A', 3, { estado: 'retirado' }), 'S', 0, 90);
const dani = set(at('d', 'Dani', '1', 'B', 4, { rack: { S: 12 } }), 'S', 0, 80);
const meet = { plataformas: ['Tarima 1'], atletas: [ana, bea, cris, dani], sesiones: [{ id: '1', nombre: 'Mañana', hora: '09:00' }] };

assert.equal(P.barrasFaltan(ana, 'S'), 2); // el 2.º pendiente y el 3.º sin declarar
assert.equal(P.barrasFaltan(set(at('x', 'X', '1', 'A', 9), 'S', 0, 0), 'S'), 2); // un pase no cuenta

// Calentamiento: orden de salida sin retirados, y el flight que sigue
const vivo = { lev: 'S', sesion: '1', grupo: 'A', plataforma: 'Tarima 1', actual: { aid: 'b', nombre: 'Bea', kg: 100, n: 0 }, siguientes: [{ nombre: 'Ana', kg: 110, n: 1 }] };
const c = P.calentamiento(meet, vivo, 'Tarima 1');
assert.deepEqual(c.orden.map(x => x.nombre), ['Bea']); assert.deepEqual(c.despues.map(x => x.nombre), ['Ana']); // Ana ya cumplió la ronda
assert.equal(c.orden[0].barras, 3); assert.equal(c.siguiente.grupo, 'B');
assert.equal(P.calentamiento(meet, null, 'Tarima 1').grupo, 'A'); // sin vivo: el primero sin terminar

// Cargadores: cambia peso y/o rack
let k = P.cargadores(meet, vivo);
assert.equal(k.siguiente.nombre, 'Ana'); assert.equal(k.cambiaPeso, true); assert.equal(k.cambiaRack, false);
k = P.cargadores(meet, { ...vivo, siguientes: [{ nombre: 'Dani', kg: 100, n: 0 }] });
assert.equal(k.cambiaPeso, false); assert.equal(k.cambiaRack, true); assert.equal(k.cambia, true);
assert.equal(P.cargadores(meet, null).actual, null);

// Board: marca estados, retirados al final
const b = P.filasBoard(meet, { sesion: '1', grupo: 'A' });
assert.deepEqual(b.map(f => f.nombre), ['Ana', 'Bea', 'Cris']);
assert.deepEqual(b[0].levs[0].intentos.map(i => i.estado), ['bueno', 'pendiente', 'vacio']);
assert.equal(b[0].subtotal, 100); assert.equal(b[2].estado, 'retirado'); assert.equal(b[2].puesto, null);

// Roster
const r = P.rosterPorHorario(meet);
assert.equal(r.length, 1); assert.deepEqual(r[0].flights.map(f => f.flight), ['A', 'B']);
assert.equal(r[0].flights[0].atletas[2].estado, 'retirado');
assert.equal(P.rosterPorDivision(meet)[0].atletas.length, 4);

// Ficha
const f = P.fichaAtleta(meet, 'a');
assert.equal(f.salida.lev, 'S'); assert.equal(f.salida.pos, null); assert.equal(f.salida.kg, 110); assert.equal(P.fichaAtleta(meet, 'b').salida.pos, 1); assert.equal(f.sesion.hora, '09:00');
assert.equal(P.fichaAtleta(meet, 'c').salida, null); assert.equal(P.fichaAtleta(meet, 'zz'), null);
console.log('pantallas: ok');

// Comborack: validación y texto
{
  const { limpiarAtleta } = await import('../web/js/nucleo/validar.js');
  const { lineaRack, ponerCombo, comboDe } = await import('../web/js/nucleo/comborack.js');
  const a = limpiarAtleta({ id: 'x', nombre: 'X', sexo: 'M', intentos: {}, rack: { S: 12 }, comborack: { S: { modo: 'ambos', texto: 'no' }, B: { modo: 'personalizado', texto: ' pestañas por dentro ', seg: 4 }, D: { modo: 'ambos' } } });
  assert.deepEqual(a.comborack, { S: { modo: 'ambos' }, B: { seg: 4 } }, 'en banca no se abate: solo quedan los seguros');
  assert.equal(limpiarAtleta({ id: 'x', nombre: 'X', intentos: {}, comborack: { S: { modo: 'raro' } } }).comborack, undefined);
  assert.equal(lineaRack(a, 'S'), 'Rack 12 · abatido ambos lados');
  assert.equal(comboDe({}, 'S').modo, 'normal');
  ponerCombo(a, 'S', { modo: 'normal' }); assert.equal(a.comborack.S, undefined);
  console.log('comborack: ok');
}
