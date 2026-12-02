// Resumen al terminar un levantamiento de un flight (núcleo puro).
import assert from 'node:assert/strict';
const { resumenFlight } = await import(new URL('../web/js/nucleo/resumen-flight.js', import.meta.url).href);

const I = (kg, r = null, rec = false) => ({ kg, r, rec });
const at = (id, peso, s, extra = {}) => ({ id, nombre: id.toUpperCase(), sexo: 'F', division: 'Open', clase: '63', peso, plataforma: 'T1', sesion: '1', grupo: 'A', levantes: ['S', 'B', 'D'], intentos: { S: s, B: [], D: [] }, ...extra });
const base = () => [
  at('a', 62, [I(100, 1), I(110, 1), I(120, 1, true)]),
  at('b', 60, [I(95, 1), I(105, 1), I(115, -1)]),
  at('c', 61, [I(90, 1), I(100, 1), I(110, 1)]),
  at('d', 59, [I(80, 1), I(90, 1), I(100)]),   // pendiente
  at('x', 70, [I(200, 1), I(210, 1), I(220, 1)], { grupo: 'B' }), // otro flight
];
const o = { plataforma: 'T1', sesion: '1', grupo: 'A', lev: 'S' };

// Con un intento pendiente en el flight no hay resumen.
assert.equal(resumenFlight(base(), o), null);

// Con el último intento recién juzgado (aún sin guardar) sí: orden por subtotal, solo el flight A.
let r = resumenFlight(base(), { ...o, juzgado: { aid: 'd', n: 2, kg: 100, r: 1 } });
assert.equal(r.clave, 'T1|1|A|S'); assert.equal(r.final, false);
assert.equal(r.categorias.length, 1);
assert.deepEqual(r.categorias[0].filas.map(f => [f.aid, f.puesto, f.mejor, f.subtotal]), [['a', 1, 120, 120], ['c', 2, 110, 110], ['b', 3, 105, 105]]);
assert.deepEqual(r.datos, { atletas: 4, intentos: 12, validos: 11, pct: 92, records: 1, mejor: { nombre: 'A', pais: '', kg: 120 } });

// Un nulo en el último intento cuenta como decidido.
r = resumenFlight(base(), { ...o, juzgado: { aid: 'd', n: 2, kg: 100, r: -1 } });
assert.equal(r.datos.validos, 10); assert.equal(r.categorias[0].filas.length, 3);

// Quien quemó el levantamiento no sale en el top; el pase (kg 0) no bloquea.
const L = base(); L[1].intentos.S = [I(95, -1), I(95, -1), I(95, -1)]; L[3].intentos.S[2] = I(0);
r = resumenFlight(L, o);
assert.deepEqual(r.categorias[0].filas.map(f => f.aid), ['a', 'c', 'd']);

// Dos categorías: una por clase.
const M = base(); M[2].clase = '57'; M[3].intentos.S[2] = I(100, 1);
r = resumenFlight(M, o);
assert.equal(r.categorias.length, 2);

// Segundo levantamiento: subtotal acumulado y final solo en el último.
const B = base().map(a => ({ ...a, intentos: { ...a.intentos, B: [I(50, 1), I(55, 1), I(60, 1)] } }));
B[3].intentos.S[2] = I(100, 1);
r = resumenFlight(B, { ...o, lev: 'B' });
assert.equal(r.categorias[0].filas[0].subtotal, 180); assert.equal(r.final, false);
const F = base().map(a => ({ ...a, levantes: ['S', 'B'], intentos: { ...a.intentos, B: [I(50, 1), I(55, 1), I(60, 1)] } }));
F[3].intentos.S[2] = I(100, 1);
assert.equal(resumenFlight(F, { ...o, lev: 'B' }).final, true);

// Nada decidido o levantamiento desconocido: null.
assert.equal(resumenFlight([], o), null);
assert.equal(resumenFlight(base(), { ...o, lev: 'X' }), null);
assert.equal(resumenFlight(base(), { ...o, lev: 'D' }), null);
console.log('resumen-flight: ok');
