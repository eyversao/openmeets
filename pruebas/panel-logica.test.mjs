// Panel del organizador: resumen, filas, filtros, navegación de celdas, edición con las reglas de la app, contexto de tarima, podios.
import assert from 'node:assert/strict';
const P = await import(new URL('../web/js/vistas/organizar/panel-logica.js', import.meta.url).href);
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);

const mk = (id, nombre, o = {}) => ({ ...C.nuevoAtleta({ id, nombre, sexo: 'M', peso: 80, clase: '-83', plataforma: 'Tarima 1', sesion: '1', grupo: 'A', lote: 1, ...o }) });
const con = (a, lev, kgs, rs = []) => { kgs.forEach((k, n) => { a.intentos[lev][n].kg = k; a.intentos[lev][n].r = rs[n] ?? null; }); return a; };
const meet = () => {
  const ana = con(mk('a1', 'Ana Díaz', { sexo: 'F', peso: 62, clase: '-63', lote: 1 }), 'S', [100, 105, 110], [1, -1, null]);
  const luis = con(mk('a2', 'Luis Mora', { lote: 2, grupo: 'B', club: 'Norte' }), 'S', [150, null, null], [1]);
  const eva = mk('a3', 'Eva Ríos', { sexo: 'F', peso: 57, clase: '-57', lote: 3 }); eva.estado = 'retirado';
  return { id: 'm', nombre: 'Prueba', federacion: 'IPF', plataformas: ['Tarima 1'], atletas: [ana, luis, eva], actividad: [{ ts: 1, texto: 'Ana Díaz: sentadilla 1 · 100 kg · válido' }, { ts: 2, texto: 'Ana Díaz: sentadilla 2 · 105 kg · nulo' }, { ts: 3, texto: 'Meet iniciado' }] };
};

// estado de un intento
assert.equal(P.estadoIntento({ kg: 100, r: 1 }), 'ok');
assert.equal(P.estadoIntento({ kg: 100, r: -1 }), 'mal');
assert.equal(P.estadoIntento({ kg: 100, r: null }), 'pend');
assert.equal(P.estadoIntento({ kg: 0, r: null }), 'pase');
assert.equal(P.estadoIntento({ kg: null, r: null }), 'vacio');
assert.equal(P.estadoIntento(undefined), 'vacio');

// progreso global: 2 activos × 9 intentos; hechos = 2 de Ana + 1 de Luis
const m = meet();
const pr = P.progresoMeet(m);
assert.equal(pr.total, 18); assert.equal(pr.hechos, 3); assert.equal(pr.pct, 17);
const g = P.resumenGlobal(m, Date.now());
assert.equal(g.atletas, 2); assert.equal(g.pesados, 0); assert.ok(g.fin === null || g.fin > 0);

// filas, puesto y estado
const filas = P.construirFilas(m, { vivos: { 'Tarima 1': { actual: { aid: 'a2' } } } });
assert.equal(filas.length, 3);
const fa = filas.find(f => f.id === 'a1'), fl = filas.find(f => f.id === 'a2'), fe = filas.find(f => f.id === 'a3');
assert.equal(fa.flight, '1A'); assert.equal(fa.estado, 'en-juego'); assert.equal(fl.enTarima, true); assert.equal(fe.estado, 'retirado');
assert.equal(fa.total, 100);
assert.equal(P.estadoFila(mk('x', 'X')), 'sin-declarar');

// filtros
assert.deepEqual(P.filtrar(filas, { texto: 'norte' }).map(f => f.id), ['a2']);
assert.deepEqual(P.filtrar(filas, { texto: 'diaz' }).map(f => f.id), ['a1']);
assert.deepEqual(P.filtrar(filas, { flight: '1B' }).map(f => f.id), ['a2']);
assert.deepEqual(P.filtrar(filas, { estado: 'inactivo' }).map(f => f.id), ['a3']);
assert.deepEqual(P.filtrar(filas, { estado: 'sin-pesar' }).map(f => f.id), ['a1', 'a2']);
assert.deepEqual(P.filtrar(filas, { estado: 'en-juego' }).map(f => f.id), ['a1']);
assert.equal(P.filtrar(filas, { categoria: fa.categoria }).length, 1);
assert.deepEqual(P.opcionesFiltro(filas).flights, ['1A', '1B']);

// celdas
const colS1 = P.columnaPor('S1'), colS3 = P.columnaPor('S3'), colB1 = P.columnaPor('B1');
assert.deepEqual([P.celdaDe(fa, colS1).estado, P.celdaDe(fa, colS1).editable], ['ok', false]);
assert.deepEqual([P.celdaDe(fa, colS3).estado, P.celdaDe(fa, colS3).editable], ['pend', true]);
assert.equal(P.celdaDe(fa, colB1).estado, 'vacio');
assert.equal(P.celdaDe(fa, P.columnaPor('total')).editable, false);
assert.equal(P.celdaDe(fa, P.columnaPor('peso')).texto, '62');
assert.equal(P.columnasVisibles(['nombre', 'rackS']).some(c => c.id === 'nombre'), true, 'el nombre no se oculta');
assert.equal(P.columnasVisibles(['rackS']).some(c => c.id === 'rackS'), false);

// navegación
const dim = { filas: 3, cols: 4 };
assert.deepEqual(P.moverCelda({ r: 0, c: 0 }, 'izq', dim), { r: 0, c: 0 });
assert.deepEqual(P.moverCelda({ r: 0, c: 3 }, 'tab', dim), { r: 1, c: 0 });
assert.deepEqual(P.moverCelda({ r: 1, c: 0 }, 'mtab', dim), { r: 0, c: 3 });
assert.deepEqual(P.moverCelda({ r: 2, c: 3 }, 'tab', dim), { r: 2, c: 3 });
assert.deepEqual(P.moverCelda({ r: 0, c: 1 }, 'enter', dim), { r: 1, c: 1 });
assert.deepEqual(P.moverCelda({ r: 1, c: 1 }, 'menter', dim), { r: 0, c: 1 });
assert.deepEqual(P.moverCelda({ r: 1, c: 1 }, 'fin', dim), { r: 1, c: 3 });
assert.deepEqual(P.moverCelda({ r: 9, c: 9 }, 'arriba', dim), { r: 2, c: 3 });

// edición: peso corporal recalcula la categoría si era automática
const luisA = m.atletas[1];
let r = P.aplicarEdicion(m, luisA, P.columnaPor('peso'), '92,5');
assert.equal(r.ok, true); assert.equal(luisA.peso, 92.5); assert.equal(luisA.clase, '-93');
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('peso'), '500').ok, false);
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('peso'), '92,5').cambio, false);
// categoría manual no se pisa al cambiar el peso
luisA.clase = '-105'; P.aplicarEdicion(m, luisA, P.columnaPor('peso'), '90'); assert.equal(luisA.clase, '-105');
// categoría válida / inválida
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('categoria'), '-83').ok, true); assert.equal(luisA.clase, '-83');
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('categoria'), '-77').ok, false);
// nombre, flight, lote, rack
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('nombre'), '  ').ok, false);
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('flight'), '2c').ok, true); assert.deepEqual([luisA.sesion, luisA.grupo], ['2', 'C']);
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('flight'), 'zzz').ok, false);
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('lote'), '1,5').ok, false);
assert.equal(P.aplicarEdicion(m, luisA, P.columnaPor('rackS'), '12').ok, true); assert.equal(luisA.rack.S, 12);
// intentos: apertura sin juzgar se escribe directo; juzgado se rechaza
const ana = m.atletas[0];
assert.match(P.aplicarEdicion(m, ana, colS1, '101').error, /juzgado/);
assert.equal(P.aplicarEdicion(m, ana, P.columnaPor('B1'), '60').ok, true); assert.equal(ana.intentos.B[0].kg, 60); assert.equal(ana.intentos.B[0].cambios, undefined);
assert.equal(P.aplicarEdicion(m, ana, P.columnaPor('B1'), '65').ok, true); assert.equal(ana.intentos.B[0].kg, 65);
// tras empezar el levantamiento: el reglamento exige mínimo y cuenta cambios
assert.match(P.aplicarEdicion(m, ana, colS3, '100').error, /al menos/);   // tras un nulo de 105 no se puede bajar de 105
assert.equal(P.aplicarEdicion(m, ana, colS3, '112,5').ok, true); assert.equal(ana.intentos.S[2].kg, 112.5); assert.equal(ana.intentos.S[2].cambios, 1);
assert.match(P.aplicarEdicion(m, ana, colS3, '106').error, /solo puede subir/);
assert.equal(P.aplicarEdicion(m, ana, colS3, '-4').ok, false);
// un levantamiento que no compite
const solo = mk('s', 'Solo B', { levantes: ['B'] });
assert.equal(P.aplicarEdicion(m, solo, colS1, '100').ok, false);
assert.equal(P.celdaDe({ a: solo, flight: '1A' }, colS1).editable, false);
// celda calculada
assert.equal(P.aplicarEdicion(m, ana, P.columnaPor('total'), '1').ok, false);

// resultados
assert.equal(P.marcarResultado(ana, 'S', 2, 1).ok, true); assert.equal(ana.intentos.S[2].r, 1);
assert.equal(P.marcarResultado(ana, 'S', 2, -1).error, 'Escribe el motivo.');
assert.equal(P.marcarResultado(ana, 'S', 2, -1, 'profundidad').ok, true);
assert.equal(ana.intentos.S[2].r, -1); assert.equal(ana.intentos.S[2].historial.length, 1); assert.equal(ana.intentos.S[2].historial[0].por, 'panel');
assert.equal(P.marcarResultado(ana, 'D', 0, 1).error, 'Declara primero el peso del intento.');

// tarimas: contexto, siguientes y vivo
const m2 = meet();
const ctx = P.contextoDe(m2, 'Tarima 1', null);
assert.equal(ctx.lev, 'S');
const vivo = P.vivoDeContexto(m2, 'Tarima 1', { reloj: { estado: 'corre', hasta: 5, restante: 1000, duracion: 120000 }, jueces: { izq: { conectado: true } }, ctx: { mesa: 'x', ts: 10 } }, { sesion: '1', grupo: 'A', lev: 'S' }, { miId: 'panel-1', ahora: 1000 });
assert.equal(vivo.actual.aid, 'a1'); assert.equal(vivo.actual.kg, 110); assert.equal(vivo.reloj.estado, 'listo'); assert.equal(vivo.reloj.duracion, 120000);
assert.equal(vivo.ctx.mesa, 'panel-1'); assert.equal(vivo.ctx.ts, 1000); assert.equal(vivo.jueces.izq.conectado, true);
const sin = P.vivoDeContexto(m2, 'Tarima 1', vivo, { sesion: '1', grupo: 'A', lev: 'S' }, { cambiar: false, ahora: 2000 });
assert.deepEqual(sin.ctx, vivo.ctx); assert.deepEqual(sin.reloj, vivo.reloj);
assert.deepEqual(P.siguientesDe(m2, 'Tarima 1', { sesion: '1', grupo: 'B', lev: 'S' }).map(x => x.nombre), []);   // Luis ya hizo su primero y no declaró más
const op = P.opcionesContexto(m2, 'Tarima 1');
assert.deepEqual(op.sesiones, ['1']); assert.deepEqual(op.flights['1'], ['A', 'B']);
const res = P.resumenTarima(m2, 'Tarima 1', { ...vivo, ts: Date.now() }, { modo: 'manual', escena: 'podio' });
assert.equal(res.actual.nombre, 'Ana Díaz'); assert.equal(res.jueces.conectados, 1); assert.equal(res.transmision.modo, 'manual'); assert.equal(res.pesados.total, 2);
const vacia = P.resumenTarima(m2, 'Tarima 9', null);
assert.equal(vacia.actual, null); assert.equal(vacia.estado, 'sin-datos'); assert.equal(vacia.transmision.modo, 'auto');

// podios y eventos
const m3 = meet();
for (const l of ['S', 'B', 'D']) con(m3.atletas[1], l, [100, null, null], [1]);
const pod = P.podiosPorCategoria(m3);
assert.equal(pod.length, 2); const pl = pod.find(x => x.filas[0].nombre === 'Luis Mora'); assert.equal(pl.filas[0].total, 300);
const ev = P.eventosRecientes(m3, 2);
assert.deepEqual(ev.map(e => e.texto), ['Meet iniciado', 'Ana Díaz: sentadilla 2 · 105 kg · nulo']);
assert.equal(ev[1].tono, 'mal'); assert.equal(P.eventosRecientes(m3)[2].tono, 'ok');

console.log('panel-logica: ok');
