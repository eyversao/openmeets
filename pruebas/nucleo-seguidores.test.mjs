// Avisos a seguidores: intentos que faltan y qué cambia entre dos vistas.
import assert from 'node:assert/strict';
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);
const S = await import(new URL('../web/js/nucleo/seguidores.js', import.meta.url).href);
const at = (id, kg, lote) => { const a = C.nuevoAtleta({ id, nombre: id.toUpperCase(), sesion: '1', grupo: 'A', plataforma: 'T1', lote, peso: 80, clase: '-83' }); a.intentos.S[0].kg = kg; return a; };
const meet = { atletas: ['a', 'b', 'c', 'd', 'e'].map((x, i) => at(x, 100 + i * 10, i + 1)), vivo: { T1: { lev: 'S', sesion: '1', grupo: 'A', actual: { aid: 'a', n: 0 } } } };
const f = id => S.intentosFaltan(meet, meet.atletas.find(a => a.id === id));
assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map(f), [0, 1, 2, 3, 4]);
meet.vivo.T1.actual = null; // nadie en tarima: el primero de la cola aún no ha salido
assert.equal(f('a'), 0); // el primero de la cola no tiene a nadie delante
assert.equal(S.intentosFaltan({ atletas: meet.atletas, vivo: {} }, meet.atletas[0]), null);

// línea base, 3 antes, tarima, resultado y récord, final
const v = (o = {}) => ({ nombre: 'E', faltan: 4, enTarima: false, intentos: [], termino: false, final: null, ...o });
let r = S.avisosSeguido(null, v());
assert.equal(r.avisos.length, 0);
r = S.avisosSeguido(r.estado, v({ faltan: 3 })); assert.deepEqual(r.avisos.map(x => x.clave), ['faltan']);
r = S.avisosSeguido(r.estado, v({ faltan: 2 })); assert.equal(r.avisos.length, 0, 'no repite al acercarse');
r = S.avisosSeguido(r.estado, v({ faltan: 0, enTarima: true })); assert.deepEqual(r.avisos.map(x => x.clave), ['tarima']);
const i1 = { k: 'S0', lev: 'S', n: 0, kg: 140, r: 1, rec: 'RÉCORD NACIONAL' };
r = S.avisosSeguido(r.estado, v({ faltan: 5, intentos: [i1] })); assert.deepEqual(r.avisos.map(x => x.clave), ['resultado', 'record']);
assert.match(r.avisos[0].texto, /válido/);
r = S.avisosSeguido(r.estado, v({ faltan: 5, intentos: [i1] })); assert.equal(r.avisos.length, 0, 'un resultado se avisa una vez');
r = S.avisosSeguido(r.estado, v({ intentos: [i1, { ...i1, k: 'S1', r: -1, rec: '' }] })); assert.match(r.avisos[0].texto, /nulo/);
r = S.avisosSeguido(r.estado, v({ intentos: [i1], termino: true, final: { puesto: 1, de: 4, total: 400 } })); assert.deepEqual(r.avisos.map(x => x.clave), ['final']);

// config: «faltan N» configurable, saneada
assert.deepEqual(S.parseFaltan('3, 1, 1, 99, 0, x'), [3, 1]);
assert.deepEqual(S.configAvisos(null), { faltan: [3, 1], tarima: true, resultado: true });
assert.deepEqual(S.configAvisos({ faltan: [], tarima: false }), { faltan: [], tarima: false, resultado: true });

// umbrales 3 y 1: cada uno suena una vez por levantamiento; saltar de 5 a 1 avisa una sola vez
const seq = (cfg, ...vs) => { let p = null; return vs.map(x => { const r = S.avisosSeguido(p, x, cfg); p = r.estado; return r.avisos.map(a => a.clave + (a.datos.n ?? '')); }); };
assert.deepEqual(seq(undefined, v({ faltan: 5 }), v({ faltan: 3 }), v({ faltan: 2 }), v({ faltan: 1 }), v({ faltan: 1 }), v({ faltan: 2 }), v({ faltan: 1 })), [[], ['faltan3'], [], ['faltan1'], [], [], []]);
assert.deepEqual(seq(undefined, v({ faltan: 6 }), v({ faltan: 1 })), [[], ['faltan1']]);
assert.deepEqual(seq({ faltan: [5], tarima: false, resultado: false }, v({ faltan: 8 }), v({ faltan: 5 }), v({ faltan: 0, enTarima: true })), [[], ['faltan5'], []]);
assert.deepEqual(seq({ faltan: [] }, v({ faltan: 4 }), v({ faltan: 1 }), v({ faltan: 0, enTarima: true })), [[], [], ['tarima']]);
assert.equal(S.avisosSeguido(S.avisosSeguido(null, v({ faltan: 2 })).estado, v({ faltan: 1 })).avisos[0].sonido, 'faltan');
// al empezar ya cerca no avisa del pasado, y tampoco repite el llamado a tarima
assert.deepEqual(seq(undefined, v({ faltan: 2 }), v({ faltan: 1 }), v({ faltan: 0, enTarima: true }), v({ faltan: 0, enTarima: true })), [[], ['faltan1'], ['tarima'], []]);
// re-armar al cambiar de levantamiento (un intento más con resultado): vuelve a avisar 3, 1 y tarima
const r1 = { k: 'S0', lev: 'S', n: 0, kg: 100, r: 1, rec: '' };
const ciclo = seq(undefined, v({ faltan: 4 }), v({ faltan: 3 }), v({ faltan: 0, enTarima: true }), v({ faltan: 4, intentos: [r1] }), v({ faltan: 3, intentos: [r1] }), v({ faltan: 1, intentos: [r1] }), v({ faltan: 0, enTarima: true, intentos: [r1] }));
assert.deepEqual(ciclo, [[], ['faltan3'], ['tarima'], ['resultado1'], ['faltan3'], ['faltan1'], ['tarima']]);
// resultados apagados y sonidos por aviso
const rr = S.avisosSeguido(S.avisosSeguido(null, v()).estado, v({ intentos: [r1, { ...r1, k: 'S1', r: -1 }] }), { resultado: false });
assert.equal(rr.avisos.length, 0);
const rs = S.avisosSeguido(S.avisosSeguido(null, v()).estado, v({ intentos: [r1, { ...r1, k: 'S1', r: -1 }] }));
assert.deepEqual(rs.avisos.map(a => a.sonido), ['valido', 'nulo']);
// varios atletas a la vez: un estado por atleta, sin mezclarse
const a1 = S.avisosSeguido(S.avisosSeguido(null, v({ nombre: 'A', faltan: 4 })).estado, v({ nombre: 'A', faltan: 3 }));
const b1 = S.avisosSeguido(S.avisosSeguido(null, v({ nombre: 'B', faltan: 9 })).estado, v({ nombre: 'B', faltan: 8 }));
assert.deepEqual([a1.avisos.length, b1.avisos.length], [1, 0]);
console.log('seguidores ok');
