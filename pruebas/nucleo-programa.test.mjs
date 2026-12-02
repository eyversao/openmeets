// Programa del día: sugerir flights, sesiones, estados del atleta y categoría del pesaje.
import assert from 'node:assert/strict';
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);
const P = await import(new URL('../web/js/nucleo/programa.js', import.meta.url).href);
const V = await import(new URL('../web/js/nucleo/validar.js', import.meta.url).href);
const at = (id, o = {}) => ({ ...C.nuevoAtleta({ id, nombre: id, sesion: '1', ...o }), grupo: o.grupo ?? '', ...(o.estado ? { estado: o.estado } : {}) });

// sugerirFlights: parejos, máximo respetado, mujeres primero, clases en orden
const lista = [];
for (let i = 0; i < 30; i++) lista.push(at(`m${i}`, { sexo: 'M', clase: i % 2 ? '-93' : '-74', peso: 70 + i }));
for (let i = 0; i < 5; i++) lista.push(at(`f${i}`, { sexo: 'F', clase: '-63', peso: 60 }));
lista.push(at('retirado', { estado: 'retirado' }));
const r = P.sugerirFlights(lista, { max: 14 });
assert.deepEqual(r.flights, ['A', 'B', 'C']);
assert.equal(r.asignacion.retirado, undefined, 'el retirado no entra');
const tam = f => Object.values(r.asignacion).filter(x => x === f).length;
assert.deepEqual(['A', 'B', 'C'].map(tam), [12, 12, 11]);
assert.equal(r.asignacion.f0, 'A', 'mujeres primero');
assert.deepEqual(P.sugerirFlights(lista, { max: 40, usadas: ['A'] }).flights, ['B'], 'salta letras usadas');
assert.deepEqual(P.sugerirFlights([], {}), { flights: [], asignacion: {} });

// sesiones: las definidas y las implícitas de los atletas
const meet = { sesiones: [{ id: '1', nombre: 'Mañana', fecha: '', hora: '09:00', plataforma: '' }], atletas: [at('x', { sesion: '2' }), at('y')] };
assert.deepEqual(P.sesionesDe(meet).map(s => s.id), ['1', '2']);

// flightsDeSesion: orden por lote, retirados fuera y aviso de exceso
const fl = P.flightsDeSesion([at('a', { grupo: 'A', lote: 2 }), at('b', { grupo: 'A', lote: 1 }), at('c', { grupo: 'A', estado: 'no_presentado' }), at('d', { grupo: '' })], '1', 1);
assert.deepEqual(fl.map(f => f.flight), ['A', '']);
assert.deepEqual(fl[0].atletas.map(a => a.id), ['b', 'a']);
assert.equal(fl[0].total, 3);
assert.equal(fl[0].llenos, true);

// estados: retirado y no presentado no salen en la cola ni en la clasificación
const intentos = kg => ({ S: [{ kg, r: null }, {}, {}], B: [{ kg, r: null }, {}, {}], D: [{ kg, r: null }, {}, {}] });
const ok = at('ok', { intentos: intentos(100), clase: '-83', peso: 80 }), ret = at('ret', { intentos: intentos(90), estado: 'retirado', clase: '-83', peso: 80 });
assert.deepEqual(C.cola([ok, ret], 'S').orden.map(x => x.a.id), ['ok']);
ok.intentos.S[0].r = 1; ret.intentos.S[0] = { kg: 90, r: 1 };
// el retirado sigue en resultados con sus intentos, sin total ni puesto; el no presentado no sale
assert.deepEqual(C.clasificacion([ok, ret]).flatMap(g => g.filas.map(f => [f.a.id, f.puesto, f.total])), [['ok', 1, 100], ['ret', null, 0]]);
assert.equal(C.clasificacion([ok, { ...ret, estado: 'no_presentado' }]).flatMap(g => g.filas).length, 1);
assert.deepEqual(C.mejoresPorFormula([ok, ret]).map(x => x.a.id), ['ok']);
assert.equal(C.inactivo(ok), false);
assert.equal(C.inactivo({ estado: 'no_presentado' }), true);

// categoría que corresponde al pesar
const clasePara = (s, p, d) => C.claseDe(s, p, d);
assert.deepEqual(P.categoriaCorrecta(at('z', { sexo: 'M', clase: '-74' }), 80, clasePara), { clase: '-83', antes: '-74' });
assert.equal(P.categoriaCorrecta(at('z', { sexo: 'M', clase: '-83' }), 80, clasePara), null);

// validar: el estado y el programa del meet pasan; lo raro se descarta
assert.equal(V.limpiarAtleta({ id: 'a1', estado: 'retirado' }).estado, 'retirado');
assert.equal('estado' in V.limpiarAtleta({ id: 'a1', estado: 'activo' }), false);
assert.equal('estado' in V.limpiarAtleta({ id: 'a1', estado: 'raro' }), false);
const c = V.limpiarCampos({ sesiones: [{ id: 1, nombre: ' Mañana ', fecha: '2027-01-02', hora: '09:00', plataforma: 'T1', x: 1 }, { id: '' }, 5], maxFlight: '12' });
assert.deepEqual(c, { sesiones: [{ id: '1', nombre: 'Mañana', fecha: '2027-01-02', hora: '09:00', plataforma: 'T1' }], maxFlight: 12 });
assert.equal(V.limpiarCampos({ maxFlight: 9999 }).maxFlight, 14);
const imp = V.meetImportado({ id: 'm1', nombre: 'M', sesiones: c.sesiones, maxFlight: 10, atletas: [{ id: 'a1', estado: 'no_presentado' }] });
assert.equal(imp.maxFlight, 10);
assert.equal(imp.sesiones.length, 1);
assert.equal(imp.atletas[0].estado, 'no_presentado');
console.log('programa: ok');
