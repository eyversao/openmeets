// Mesa (O3): intento extra, 4.º intento, jurado, cuánto necesita para el podio y pronóstico.
import assert from 'node:assert/strict';
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);
const F = await import(new URL('../web/js/nucleo/federacion.js', import.meta.url).href);
const at = (id, peso, s, b, d, o = {}) => ({ ...C.nuevoAtleta({ id, nombre: id, sesion: '1', clase: '-83', peso, lote: o.lote ?? 1 }), ...o,
  intentos: { S: s.map(([kg, r]) => ({ kg, r })), B: b.map(([kg, r]) => ({ kg, r })), D: d.map(([kg, r]) => ({ kg, r })) } });
const tres = kg => [[kg, 1], [kg, null], [kg, null]];

// extra: vuelve a la cola con el mismo número, queda marcado y con el historial
const a = at('a', 80, [[100, -1], [105, null], [110, null]], [], []);
const i = a.intentos.S[0];
C.darIntentoExtra(i, 'Error de carga', 'mesa');
assert.equal(i.r, null); assert.equal(i.extra, true); assert.equal(a.intentos.S.length, 3);
assert.deepEqual(C.cola([a], 'S').orden.map(x => [x.n, x.kg]), [[0, 100]]);
assert.deepEqual(i.historial.map(h => [h.de, h.a, h.motivo]), [[-1, null, 'Error de carga']]);

// jurado: revoca y guarda cómo estaba
const j = { kg: 150, r: 1 };
assert.equal(C.revocarDecision(j, 'Profundidad'), true);
assert.equal(j.r, -1); assert.equal(j.jurado.antes, 1); assert.equal(j.jurado.motivo, 'Profundidad'); assert.equal(j.historial[0].por, 'jurado');
assert.equal(C.revocarDecision({ kg: 1, r: null }, 'x'), false);

// 4.º intento: solo con tres juzgados; no cuenta en el total ni en el mejor
const b = at('b', 80, [[100, 1], [110, 1], [120, -1]], [[60, 1], [60, null], [60, null]], [[100, 1], [100, null], [100, null]]);
assert.equal(C.cuartoIntento(b, 'S', 130), true);
assert.equal(b.intentos.S.length, 4); assert.equal(b.intentos.S[3].rec, true);
assert.equal(C.cuartoIntento(b, 'S', 140), false, 'solo uno');
assert.equal(C.cuartoIntento(b, 'B', 70), false, 'faltan intentos por juzgar');
b.intentos.S[3].r = 1;
assert.equal(C.mejor(b, 'S'), 110); assert.equal(C.total(b), 270);
assert.deepEqual(C.cola([b], 'S').orden, []);

// retirado: sin total ni puesto, pero sigue en resultados
const r = { ...at('r', 80, tres(200), tres(100), tres(200)), estado: 'retirado' };
assert.equal(C.total(r), 0); assert.equal(C.puntos(r), 0);
const g = C.clasificacion([r, b])[0].filas;
assert.deepEqual(g.map(x => [x.a.id, x.puesto]), [['b', 1], ['r', null]]);

// podio: peso mínimo del siguiente intento para el 1.º, 2.º y 3.º
const lista = [
  at('p1', 80, [[200, 1]], [[100, 1]], [[200, 1]], { lote: 1 }), // 500
  at('p2', 80, [[180, 1]], [[100, 1]], [[200, 1]], { lote: 2 }), // 480
  at('p3', 80, [[160, 1]], [[100, 1]], [[200, 1]], { lote: 3 }), // 460
  at('yo', 82, [[100, 1], [110, null]], [[100, 1]], [[150, 1]], { lote: 4 }), // 250 sin la sentadilla
];
const pd = F.necesitaPodio(lista, lista[3], 'S');
assert.deepEqual(pd.map(x => [x.puesto, x.kg, x.ya]), [[1, 252.5, false], [2, 232.5, false], [3, 212.5, false]], "más pesado que el rival: tiene que superarlo");
assert.equal(F.necesitaPodio(lista, lista[0], 'S')[0].ya, true, 'el líder ya tiene el 1.º');
const rr = { ...lista[0], estado: 'retirado' }; assert.equal(F.necesitaPodio([rr], rr, 'S'), null);

// pronóstico: lo declarado sin juzgar cuenta como válido
const pr = F.pronostico([at('x', 80, [[100, 1], [120, null]], [[60, 1]], [[100, 1]]), at('y', 80, [[110, 1]], [[60, 1]], [[100, 1]], { lote: 2 })]);
assert.deepEqual([pr.get('x').total, pr.get('x').puesto, pr.get('y').puesto], [280, 1, 2]);
assert.equal(C.total(at('x', 80, [[100, 1], [120, null]], [[60, 1]], [[100, 1]])), 260, 'el real no cambia');
console.log('nucleo-mesa OK');
