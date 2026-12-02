// «Necesita X kg» y horarios estimados (núcleo puro).
import assert from 'node:assert/strict';
const N = await import(new URL('../web/js/nucleo/necesita.js', import.meta.url).href);
const H = await import(new URL('../web/js/nucleo/horarios.js', import.meta.url).href);

const at = (id, nombre, peso, s, extra = {}) => ({ id, nombre, sexo: 'F', division: 'Open', clase: '63', peso, intentos: { S: s, B: [], D: [] }, ...extra });
const I = (kg, r = null) => ({ kg, r });
const atletas = [
  at('a', 'Ana', 62, [I(100, 1), I(110, 1), I(120, 1)]),   // total 120
  at('b', 'Bea', 60, [I(95, 1), I(105, 1), I(115, 1)]),    // 115
  at('c', 'Cami', 61, [I(90, 1), I(100, 1), I(110, 1)]),   // 110
  at('d', 'Dani', 59, [I(80, 1), I(90, 1), I(100, null)]), // 90 en tarima con 100
];
let p = N.necesita(atletas, 'd', 'S', 2, 100);
assert.equal(p.puesto, 4); assert.equal(p.de, 4); assert.equal(p.ultimo, false);
// Dani (59 kg) es más ligera que todas: gana los empates. Base 0 (solo cuenta S): 120 gana a Ana con 120.
assert.deepEqual(p.metas.map(m => [m.meta, m.rival, m.kg, m.alcanza]), [['ganar', 'Ana', 120, false], ['podio', 'Cami', 110, false]]);
assert.equal(p.valido, 4, 'con 100 kg sigue cuarta');
p = N.necesita(atletas.map(x => (x.id === 'd' ? { ...x, intentos: { ...x.intentos, S: [I(80, 1), I(90, 1), I(112, null)] } } : x)), 'd', 'S', 2, 112);
assert.equal(p.valido, 3); assert.equal(p.metas.find(m => m.meta === 'podio').alcanza, true);

// Desempate: la más pesada necesita pasar al rival (un paso más); la ligera, igualar.
const emp = [at('x', 'Xi', 62, [I(100, 1), I(100, 1), I(100, 1)]), at('y', 'Yo', 63, [I(90, 1), I(95, 1), I(98, null)])];
p = N.necesita(emp, 'y', 'S', 2, 98);
assert.equal(p.metas[0].kg, 100.5, 'más pesada: debe superar, no igualar');
p = N.necesita([emp[0], { ...emp[1], peso: 61 }], 'y', 'S', 2, 98);
assert.equal(p.metas[0].kg, 100, 'más ligera: igualar basta');
assert.equal(N.necesita(emp, 'x', 'S', 2, 100), null, 'ya juzgado');

// Último levantamiento del meet y escenarios; un nulo previo en otro levantamiento lo hace imposible.
const dl = [
  { ...at('a', 'Ana', 62, []), intentos: { S: [I(100, 1)], B: [I(60, 1)], D: [I(120, 1), I(130, 1), I(140, null)] } },
  { ...at('b', 'Bea', 60, []), intentos: { S: [I(100, 1)], B: [I(60, 1)], D: [I(120, 1), I(135, 1), I(135, 1)] } },
];
p = N.necesita(dl, 'a', 'D', 2, 140);
assert.equal(p.ultimo, true); assert.equal(p.puesto, 2); assert.equal(p.valido, 1);
const quemada = [{ ...dl[0], intentos: { ...dl[0].intentos, B: [I(60, -1), I(60, -1), I(60, -1)] } }, dl[1]];
assert.equal(N.necesita(quemada, 'a', 'D', 2, 140).metas[0].kg, null);

// Ritmo: sin marcas, 60 s; con marcas, la mediana
assert.equal(H.ritmoDe({ atletas }), 60);
const marcas = { atletas: [at('m', 'M', 70, [{ kg: 1, r: 1, ts: 0 }, ...[1, 2, 3, 4, 5, 6].map(k => ({ kg: 1, r: 1, ts: k * 45000 }))])] };
assert.equal(H.ritmoDe(marcas), 45);

// Horarios: sesión con hora; dos flights; un atleta cada uno, 3 intentos por levantamiento
const meetH = {
  sesiones: [{ id: '1', fecha: '2030-05-01', hora: '09:00', plataforma: 'T1' }],
  atletas: [
    { ...at('p', 'Pía', 60, [I(80), I(90), I(100)]), sesion: '1', grupo: 'A', lote: 1, plataforma: 'T1' },
    { ...at('q', 'Quin', 60, [I(85), I(95), I(105)]), sesion: '1', grupo: 'A', lote: 2, plataforma: 'T1' },
    { ...at('r', 'Rita', 60, [I(70), I(80), I(90)]), sesion: '1', grupo: 'B', lote: 3, plataforma: 'T1' },
  ],
};
const t9 = new Date('2030-05-01T09:00:00').getTime();
let h = H.horarios(meetH, { ahora: t9 - 3600000, ritmo: 60 });
assert.equal(h.flights.length, 2);
assert.equal(h.flights[0].inicio, t9); assert.equal(h.flights[0].pend, 6);
assert.equal(h.flights[0].fin, t9 + 6 * 60000);
assert.equal(h.flights[1].inicio, t9 + 6 * 60000 + 300000, 'pausa de 5 min entre flights');
assert.equal(h.atletas.p.inicio, t9); assert.equal(h.atletas.q.inicio, t9 + 60000, 'por peso: Pía 80 kg antes que Quin 85 kg');
assert.equal(h.atletas.r.inicio, h.flights[1].inicio);
assert.equal(h.sesiones['1'].inicio, t9);
// Ya empezada: cuenta desde ahora con lo que falta; la sesión sin hora sigue a la anterior
const ahora = t9 + 120000;
const m2 = { ...meetH, sesiones: [...meetH.sesiones, { id: '2', plataforma: 'T1' }], atletas: [{ ...meetH.atletas[0], intentos: { ...meetH.atletas[0].intentos, S: [I(80, 1), I(90), I(100)] } }, meetH.atletas[1], meetH.atletas[2], { ...at('s', 'Sol', 60, [I(60), I(70), I(80)]), sesion: '2', grupo: 'A', plataforma: 'T1' }] };
h = H.horarios(m2, { ahora, ritmo: 60 });
assert.equal(h.flights[0].inicio, ahora); assert.equal(h.flights[0].pend, 5);
assert.equal(h.atletas.s.inicio, h.sesiones['1'].fin + 900000, 'sesión 2: tras la 1 + 15 min');
// Próximo flight
assert.equal(H.proximoFlight(h, { sesion: '1', grupo: 'A' }).flight, 'B');
assert.equal(H.proximoFlight(h, { sesion: '1', grupo: 'B' }).sesion, '2');
assert.equal(H.proximoFlight(h, { sesion: '2', grupo: 'A' }), null);
// Reloj de la tarima: décimas solo corriendo y a 30 s o menos
const D = await import(new URL('../web/js/vistas/pantalla-datos.js', import.meta.url).href);
assert.equal(D.textoRelojTv(21900, true), '0:21.9'); assert.equal(D.textoRelojTv(30000, true), '0:30.0');
assert.equal(D.textoRelojTv(30500, true), '0:31'); assert.equal(D.textoRelojTv(21900, false), '0:22'); assert.equal(D.textoRelojTv(60000, true), '1:00');
assert.equal(D.textoRelojTv(50, true), '0:00.1'); assert.equal(D.textoRelojTv(0, true), '0:00.0');
// La vista de tarima trae «necesita» del atleta en tarima
const vv = D.vistaTarima({ atletas }, { lev: 'S', actual: { aid: 'd', nombre: 'Dani', kg: 100, n: 2 } }, 0);
assert.equal(vv.necesita.metas[0].kg, 120); assert.equal(vv.aid, 'd');
console.log('necesita-horarios: bien');
