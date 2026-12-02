// «Pelea por el podio»: cambios del top 3 tras un intento válido (núcleo puro).
import assert from 'node:assert/strict';
const { peleaPodio } = await import(new URL('../web/js/nucleo/pelea-podio.js', import.meta.url).href);

const I = (kg, r = null) => ({ kg, r });
const at = (id, peso, s, extra = {}) => ({ id, nombre: id.toUpperCase(), sexo: 'F', division: 'Open', clase: '63', peso, levantes: ['S'], intentos: { S: s, B: [], D: [] }, ...extra });
const base = () => [
  at('a', 62, [I(100, 1), I(110, 1), I(120, 1)]),  // 120
  at('b', 60, [I(95, 1), I(105, 1), I(115, 1)]),   // 115
  at('c', 61, [I(90, 1), I(100, 1), I(110, 1)]),   // 110
  at('d', 59, [I(80, 1), I(90, 1), I(100)]),       // 90, en tarima con 100
];

// d con 112 válido: entra al 3.º y c sale (el meet aún no guarda el resultado).
let L = base(); L[3].intentos.S[2] = I(112);
let p = peleaPodio(L, 'd', 'S', 2, 112);
assert.deepEqual(p.filas.map(f => [f.aid, f.antes, f.despues]), [['a', 1, 1], ['b', 2, 2], ['d', 4, 3], ['c', 3, 4]]);
assert.equal(p.quien, 'd'); assert.equal(p.filas[2].total, 112); assert.equal(p.filas[2].totalAntes, 90);
// Con el resultado ya guardado da lo mismo.
L[3].intentos.S[2] = I(112, 1);
assert.deepEqual(peleaPodio(L, 'd', 'S', 2, 112).filas.map(f => f.aid), ['a', 'b', 'd', 'c']);

// d con 100 válido: sigue cuarto, el top 3 no cambia.
assert.equal(peleaPodio(base(), 'd', 'S', 2, 100), null);

// Cambio de puesto dentro del podio: c sube sobre b con 116.
L = base(); L[2].intentos.S[2] = I(116);
p = peleaPodio(L, 'c', 'S', 2, 116);
assert.deepEqual(p.filas.map(f => [f.aid, f.antes, f.despues]), [['a', 1, 1], ['c', 3, 2], ['b', 2, 3]]);

// Empate de total: gana el más ligero (d pesa 59 < c 61), no sale nadie del 1.º.
L = base(); L[3].intentos.S[2] = I(110);
p = peleaPodio(L, 'd', 'S', 2, 110);
assert.deepEqual(p.filas.map(f => f.aid), ['a', 'b', 'd', 'c']);
// Empate con el más pesado (e 70 kg) y mismo peso: no pasa a quien ya estaba.
L = base(); L.push(at('e', 70, [I(90, 1), I(100, 1), I(110)]));
assert.equal(peleaPodio(L, 'e', 'S', 2, 110), null);
// Mismo peso corporal: decide el lote.
L = base(); L[3].peso = 61; L[3].lote = 1; L[2].lote = 5; L[3].intentos.S[2] = I(110);
assert.deepEqual(peleaPodio(L, 'd', 'S', 2, 110).filas.map(f => f.aid), ['a', 'b', 'd', 'c']);

// Sin nadie con total antes: el primero que suma abre el podio.
const solo = [at('x', 60, [I(100)]), at('y', 61, [I(90)])];
p = peleaPodio(solo, 'x', 'S', 0, 100);
assert.deepEqual(p.filas.map(f => [f.aid, f.antes, f.despues]), [['x', null, 1]]);
// Otra categoría no se mezcla; atleta o intento inexistentes dan null.
L = base(); L[3].intentos.S[2] = I(112); L.push(at('z', 90, [I(300, 1), I(300, 1), I(300, 1)], { clase: '84' }));
assert.equal(peleaPodio(L, 'd', 'S', 2, 112).filas.length, 4);
assert.equal(peleaPodio(L, 'nadie', 'S', 2, 112), null);
assert.equal(peleaPodio(L, 'd', 'S', 3, 112), null);
console.log('pelea-podio: ok');
