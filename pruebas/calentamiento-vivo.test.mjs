// Calentamiento en vivo: orden de salida, intentos que faltan, tiempos estimados por atleta y por flight, seguimiento.
import assert from 'node:assert/strict';
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);
const V = await import(new URL('../web/js/nucleo/calentamiento-vivo.js', import.meta.url).href);

const at = (id, grupo, lote, kgs, extra = {}) => {
  const a = C.nuevoAtleta({ id, nombre: id.toUpperCase(), sesion: '1', grupo, plataforma: 'T1', lote, peso: 80, clase: '-83', ...extra });
  kgs.forEach(([kg, r], n) => { a.intentos.S[n].kg = kg; a.intentos.S[n].r = r ?? null; });
  return a;
};
const AHORA = Date.parse('2026-12-14T10:00:00');
const meet = {
  sesiones: [{ id: '1', nombre: 'Mañana', fecha: '2026-12-14', hora: '10:00', plataforma: 'T1' }],
  atletas: [
    at('a', 'A', 1, [[100, 1], [110]]), at('b', 'A', 2, [[110]]), at('c', 'A', 3, [[110, 1], [120]]), at('d', 'A', 4, [[130]]), at('e', 'A', 5, [[]]),
    at('x', 'B', 6, [[90]]), at('y', 'B', 7, [[95]]), at('z', 'C', 8, [[80]], { levantes: ['S'] }),
  ],
  vivo: { T1: { lev: 'S', sesion: '1', grupo: 'A', actual: { aid: 'b', n: 0 } } },
};
const RITMO = 60, O = { ahora: AHORA, ritmo: RITMO };
// ronda 0: b(110) en tarima, d(130), e sin peso; a y c ya levantaron (c con 120 pendiente en ronda 2)
let T = V.tablero(meet, meet.vivo, 'T1', O);
assert.equal(T.flight, 'A'); assert.equal(T.lev, 'S'); assert.equal(T.ronda, 0);
assert.deepEqual(T.orden.map(o => [o.id, o.faltan]), [['b', 0], ['d', 1], ['e', 2]]);
assert.equal(T.enTarima.id, 'b');
assert.equal(T.orden[1].salida, AHORA + 60000); assert.equal(T.orden[2].sinPeso, true);
assert.deepEqual(T.hechos.map(h => [h.id, h.r]), [['a', 1], ['c', 1]]);
assert.equal(T.ultimo, false);
// flights en cola: B y C con hora de inicio posterior al fin del actual
assert.deepEqual(T.cola.map(f => f.flight), ['B', 'C']);
assert.ok(T.cola[0].inicio > AHORA + 3 * 60000 && T.cola[1].inicio > T.cola[0].inicio);
assert.equal(T.cola[0].atletas, 2);

// el actual ya juzgado sigue en pantalla: el primero de la cola es «siguiente», no «en tarima»
meet.atletas[1].intentos.S[0].r = 1;
T = V.tablero(meet, meet.vivo, 'T1', O);
assert.equal(T.enTarima, null); assert.deepEqual(T.orden.map(o => o.faltan), [1, 2]);
// sin nadie en tarima: el primero le toca (0)
T = V.tablero(meet, { T1: { ...meet.vivo.T1, actual: null } }, 'T1', O);
assert.deepEqual(T.orden.map(o => o.faltan), [0, 1]);

// seguimiento: «a» ya hizo el primero y su segundo (110) va en la siguiente ronda detrás de los de la ronda actual
let [sa, sd, sx] = V.seguidos(meet, meet.vivo, ['a', 'e', 'x'], O);
assert.equal(sd.estado, 'faltan'); assert.equal(sd.faltan, 2); assert.equal(sd.salida, AHORA + 120000);
assert.equal(sa.n, 1); assert.equal(sa.estado, 'faltan'); assert.ok(sa.faltan > sd.faltan, 'la siguiente ronda sale después');
assert.equal(sx.estado, 'flight'); assert.ok(sx.salida > AHORA, 'su flight sale más tarde');
// llamado a tarima y terminado
meet.vivo.T1.actual = { aid: 'd', n: 0 };
assert.equal(V.seguidos(meet, meet.vivo, ['d'], O)[0].estado, 'tarima');
assert.equal(V.seguidos(meet, meet.vivo, ['e'], O)[0].estado, 'siguiente');
meet.atletas.find(a => a.id === 'z').estado = 'retirado';
assert.equal(V.seguidos(meet, meet.vivo, ['z'], O)[0].estado, 'termino');
assert.deepEqual(V.seguidos(meet, meet.vivo, ['nadie'], O), []);

// último levantamiento del flight: queda un solo intento pendiente
const solo = { ...meet, atletas: [at('u', 'A', 1, [[100, 1], [110, 1], [120]]), at('v', 'A', 2, [[100, 1], [110, 1], [120, 1]])].map(a => { for (const l of ['B', 'D']) a.intentos[l].forEach(i => { i.kg = 0; }); return a; }), sesiones: meet.sesiones, vivo: { T1: { lev: 'S', sesion: '1', grupo: 'A', actual: { aid: 'u', n: 2 } } } };
assert.equal(V.tablero(solo, solo.vivo, 'T1', O).ultimo, true);

// formato: minutos con criterio y cuenta atrás
assert.equal(V.duracionTxt(20000), '<1 min'); assert.equal(V.duracionTxt(3 * 60000), '3 min'); assert.equal(V.duracionTxt(12.4 * 60000), '10 min');
assert.equal(V.duracionTxt(13 * 60000), '15 min'); assert.equal(V.duracionTxt(70 * 60000), '1 h 10 min'); assert.equal(V.duracionTxt(120 * 60000), '2 h');
assert.equal(V.cuentaTxt(750000), '12:30'); assert.equal(V.cuentaTxt(-5), '00:00'); assert.equal(V.cuentaTxt(3909000), '1:05:09'); assert.equal(V.cuentaTxt(1), '00:01');
console.log('calentamiento-vivo: ok');
