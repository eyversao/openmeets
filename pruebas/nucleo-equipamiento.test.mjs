// Equipamiento fino (raw / wraps / single / multi) y modalidades de un solo levantamiento (SBD, B, D, BD): núcleo puro.
import assert from 'node:assert/strict';
import * as C from '../web/js/nucleo/competencia.js';
import * as F from '../web/js/nucleo/federaciones.js';
import { limpiarAtleta, limpiarCampos } from '../web/js/nucleo/validar.js';
import { validarInscripcion, limpiarConfig, atletaDeInscripcion } from '../web/js/nucleo/inscribir.js';
import { claveRecord, normalizarRecord, recordsQueSupera, filtrarRecords } from '../web/js/nucleo/records.js';
import { calcularInforme } from '../web/js/nucleo/informe-oficial.js';
import { openPowerliftingCSV } from '../servidor/openpowerlifting.mjs';
import { problemas } from '../web/js/nucleo/herramientas.js';
import { puntaje } from '../web/js/nucleo/puntajes.js';
import { encaja, generarDivisiones } from '../web/js/nucleo/divisiones.js';

/* ---------- categorías y compatibilidad ---------- */
assert.equal(F.equipoCat('equipado', 'IPF'), 'single'); assert.equal(F.equipoCat('equipado', 'FCLP'), 'single');
assert.equal(F.equipoCat('equipado', 'IPL'), 'multi'); assert.equal(F.equipoCat('equipado'), 'multi');
assert.equal(F.equipoCat('wraps', 'IPF'), 'wraps'); assert.equal(F.equipoCat(undefined), 'raw'); assert.equal(F.equipoCat('basura'), 'raw');
assert.deepEqual(F.equiposDe('IPF').map(e => e.valor), ['raw', 'single'], 'la IPF no ofrece wraps ni multi');
assert.deepEqual(F.equiposDe('IPL').map(e => e.valor), ['raw', 'wraps', 'single', 'multi']);
assert.deepEqual(F.equiposOfrecidos('IPL', ['raw']).map(e => e[0]), ['raw', 'wraps'], 'una inscripción «raw» admite también wraps');
assert.deepEqual(F.equiposOfrecidos('IPL', ['equipado']).map(e => e[0]), ['single', 'multi']);
assert.equal(F.equipoDeTexto('Raw With Wraps'), 'wraps'); assert.equal(F.equipoDeTexto('Multi Ply'), 'multi'); assert.equal(F.equipoDeTexto('single-ply'), 'single');
assert.equal(F.equipoDeTexto('equipado'), 'equipado'); assert.equal(F.equipoDeTexto('sin equipo'), 'raw');

/* ---------- validación ---------- */
const base = { id: 'a1', nombre: 'Ana', sexo: 'F', intentos: {} };
assert.equal(limpiarAtleta({ ...base, equipamiento: 'wraps' }).equipamiento, 'wraps');
assert.equal(limpiarAtleta({ ...base, equipamiento: 'equipado' }).equipamiento, 'equipado', 'el valor viejo se conserva');
assert.equal(limpiarAtleta({ ...base, equipamiento: 'xyz' }).equipamiento, 'raw');
assert.deepEqual(limpiarAtleta({ ...base, levantes: ['D', 'B', 'B', 'x'] }).levantes, ['B', 'D'], 'en orden y sin repetir');
assert.equal('levantes' in limpiarAtleta({ ...base, levantes: [] }), false, 'vacío = sin campo = SBD');
assert.equal('levantes' in limpiarAtleta(base), false);
assert.equal(limpiarCampos({ barrasReglas: [{ kg: 20, equipamiento: 'multi' }], divisiones: [{ codigo: 'X', modalidad: 'wraps' }] }).divisiones[0].modalidad, 'wraps');

/* ---------- clasificación: cada equipamiento y modalidad por separado ---------- */
const at = (id, o = {}) => C.nuevoAtleta({ id, nombre: id, sexo: 'M', peso: 82, clase: '-83', ...o });
const ints = (S, B, D) => ({ S: [{ kg: S, r: 1 }], B: [{ kg: B, r: 1 }], D: [{ kg: D, r: 1 }] });
const comp = (o, S, B, D) => at(o.id, { ...o, intentos: ints(S, B, D) });
const lista = [comp({ id: 'r', equipamiento: 'raw' }, 200, 140, 240), comp({ id: 'w', equipamiento: 'wraps' }, 220, 150, 250),
  comp({ id: 's', equipamiento: 'single' }, 300, 200, 300), comp({ id: 'm', equipamiento: 'multi' }, 320, 220, 310),
  comp({ id: 'b', levantes: ['B'] }, 0, 190, 0), comp({ id: 'pp', levantes: ['B', 'D'] }, 0, 180, 250)];
const g = C.clasificacion(lista, 'IPL');
assert.equal(g.length, 6, 'raw, wraps, single, multi, solo banca y push-pull compiten por separado');
assert.ok(g.every(x => x.filas.length === 1 && x.filas[0].puesto === 1));
const nombres = g.map(x => x.nombre);
assert.ok(nombres.includes('Open · Hombres −83 kg') && nombres.includes('Open · Hombres −83 kg · Wraps') && nombres.includes('Open · Hombres −83 kg · Single-ply')
  && nombres.includes('Open · Hombres −83 kg · Multi-ply') && nombres.includes('Open · Hombres −83 kg · Solo banca') && nombres.includes('Open · Hombres −83 kg · Push-pull (banca y peso muerto)'), nombres.join(' | '));
const viejo = [comp({ id: 'e1', equipamiento: 'equipado' }, 300, 200, 300), comp({ id: 'e2', equipamiento: 'single' }, 290, 200, 300)];
assert.equal(C.clasificacion(viejo, 'IPF').length, 1, "el 'equipado' viejo es single en la IPF: compite con los single");
assert.equal(C.clasificacion(viejo, 'IPL').length, 2, "y multi en las demás: no se mezcla con single");
assert.equal(C.sufijoCategoria(at('x')), '', 'raw completo no lleva nada: las etiquetas de siempre no cambian');

/* ---------- total, puntos y salida por modalidad ---------- */
const banca = comp({ id: 'b', levantes: ['B'] }, 0, 190, 0);
assert.equal(C.total(banca), 190); assert.equal(C.eventosDe(banca), 'B');
assert.equal(C.total(comp({ id: 'pp', levantes: ['B', 'D'] }, 0, 180, 250)), 430);
assert.equal(C.total(at('q', { levantes: ['B'], intentos: { S: [], B: [{ kg: 100, r: -1 }, { kg: 100, r: -1 }, { kg: 100, r: -1 }], D: [] } })), 0, 'sin banca válida no hay total');
const gl = (t, eq, ban) => puntaje('GL', t, 82, 'M', eq, ban);
assert.equal(C.puntos(banca, 'GL'), gl(190, 'classic', true), 'GL de solo banca usa su tabla');
assert.notEqual(gl(190, 'classic', true), gl(190, 'classic', false));
assert.equal(C.puntos(comp({ id: 'pp', levantes: ['B', 'D'] }, 0, 180, 250), 'DOTS'), puntaje('DOTS', 430, 82, 'M', 'classic'));
assert.equal(C.equipoDe(at('s', { equipamiento: 'single' })), 'equipped'); assert.equal(C.equipoDe(at('w', { equipamiento: 'wraps' })), 'classic');
const sal = [at('a', { levantes: ['B'], intentos: { S: [{ kg: 100, r: null }, {}, {}], B: [{ kg: 100, r: null }, {}, {}], D: [{ kg: 100, r: null }, {}, {}] } }), at('c')];
assert.equal(C.cola(sal, 'S').orden.some(x => x.a.id === 'a'), false, 'quien solo hace banca no sale en sentadilla');
assert.equal(C.cola(sal, 'B').orden.some(x => x.a.id === 'a'), true);
assert.deepEqual(C.anilloAtleta(banca).filter(x => x.lev !== 'B').map(x => x.estado), Array(6).fill('vacio'));

/* ---------- CSV de atletas ---------- */
const csv = 'nombre,sexo,equipamiento,eventos,clase,peso\n"Leo",M,wraps,B,-83,82\n"Pia",F,"multi",BD,-63,60\n';
const leidos = C.leerCSV(csv);
assert.equal(leidos[0].equipamiento, 'wraps'); assert.deepEqual(leidos[0].levantes, ['B']);
assert.equal(leidos[1].equipamiento, 'multi'); assert.deepEqual(leidos[1].levantes, ['B', 'D']);

/* ---------- inscripción pública ---------- */
const meet = { federacion: 'IPL', inscripciones: limpiarConfig({ abiertas: true, equipamiento: ['raw'] }) };
const form = { nombre: 'Luis Gómez', sexo: 'M', nacimiento: '1995-05-05', division: 'Open', equipamiento: 'wraps', levantes: ['B', 'D'], pesoEstimado: 82, contacto: 'luis@correo.co', acepto: true };
const v = validarInscripcion(meet, form);
assert.equal(v.equipamiento, 'wraps'); assert.deepEqual(v.levantes, ['B', 'D']);
assert.throws(() => validarInscripcion(meet, { ...form, equipamiento: 'multi' }), /equipamiento/, 'el meet solo admite raw (y wraps)');
assert.equal('levantes' in validarInscripcion(meet, { ...form, levantes: ['S', 'B', 'D'] }), false, 'lo completo no se guarda');
const entra = atletaDeInscripcion({ ...v, id: 'in-1', aperturas: {} }, { plataformas: ['T1'] }, 1);
assert.equal(entra.equipamiento, 'wraps'); assert.deepEqual(entra.levantes, ['B', 'D']);

/* ---------- divisiones ---------- */
const [dv] = generarDivisiones({ fed: 'IPL', categorias: ['Open'], modalidades: ['wraps'], eventos: ['B'] }).nuevas;
assert.equal(dv.codigo, 'O-W-B');
assert.equal(encaja(at('w', { equipamiento: 'wraps', levantes: ['B'], nacimiento: '1995-01-01' }), dv, '2026-01-01'), true);
assert.equal(encaja(at('r', { equipamiento: 'raw', levantes: ['B'], nacimiento: '1995-01-01' }), dv, '2026-01-01'), false, 'raw no entra a una división wraps');

/* ---------- récords: por equipamiento y por evento ---------- */
const rec = { federacion: 'IPL', nivel: 'mundial', sexo: 'M', division: 'Open', equipamiento: 'raw', clase: '-83', lev: 'B', kg: 200, atleta: 'X' };
const r1 = normalizarRecord(rec).record, r2 = normalizarRecord({ ...rec, evento: 'B' }).record, r3 = normalizarRecord({ ...rec, equipamiento: 'wraps' }).record;
assert.equal(r1.evento, 'SBD', 'sin evento = powerlifting completo');
assert.notEqual(claveRecord(r1), claveRecord(r2), 'la banca de «solo banca» es otro récord que la de un SBD');
assert.notEqual(claveRecord(r1), claveRecord(r3), 'raw y wraps son otros récords');
assert.equal(claveRecord(normalizarRecord({ ...rec, federacion: 'IPF', equipamiento: 'equipado' }).record), claveRecord(normalizarRecord({ ...rec, federacion: 'IPF', equipamiento: 'single' }).record), "'equipado' viejo = single en la IPF");
assert.equal(normalizarRecord({ ...rec, evento: 'XX' }).ok, false);
assert.equal(normalizarRecord({ ...rec, equipamiento: 'Multi-ply' }).record.equipamiento, 'multi');
const tabla = [r1, r2];
const m = { federacion: 'IPL' };
assert.equal(recordsQueSupera(banca, 'B', 195, tabla, m).length, 0, '195 no supera los 200 de la tabla');
assert.deepEqual(recordsQueSupera(at('b2', { levantes: ['B'] }), 'B', 205, tabla, m).map(x => x.id), [r2.id], 'solo rompe el de «solo banca»');
assert.deepEqual(recordsQueSupera(at('c2'), 'B', 205, tabla, m).map(x => x.id), [r1.id], 'y el SBD rompe el del SBD');
assert.equal(filtrarRecords([r1, r2], { evento: 'B' }).length, 1);

/* ---------- OpenPowerlifting ---------- */
const opl = openPowerliftingCSV({ federacion: 'IPL', fecha: '2026-06-01', atletas: [comp({ id: 'w', equipamiento: 'wraps' }, 200, 140, 240), comp({ id: 'pp', equipamiento: 'multi', levantes: ['B', 'D'] }, 0, 180, 250), comp({ id: 'e', equipamiento: 'equipado' }, 200, 140, 240)] });
const filas = opl.trim().split('\r\n').slice(1).map(l => l.split(','));
assert.deepEqual(filas.map(f => [f[2], f[3]]).sort(), [['BD', 'Multi-ply'], ['SBD', 'Multi-ply'], ['SBD', 'Wraps']].sort());
assert.equal(openPowerliftingCSV({ federacion: 'IPF', atletas: [comp({ id: 'e' , equipamiento: 'equipado' }, 200, 140, 240)] }).split('\r\n')[1].split(',')[3], 'Single-ply');

/* ---------- informe oficial ---------- */
const inf = calcularInforme({ federacion: 'IPL', formula: 'DOTS', fecha: '2026-06-01', atletas: lista });
assert.equal(inf.podios.length, 6, 'un podio por modalidad y equipamiento');
assert.ok(inf.podios.some(p => /Solo banca/.test(p.titulo)) && inf.podios.some(p => /Push-pull/.test(p.titulo)) && inf.podios.some(p => /Wraps/.test(p.titulo)));
assert.ok(inf.rankings.some(r => r.evento === 'BD') && inf.rankings.some(r => r.evento === 'B'), 'puntos sobre el total de su modalidad');

/* ---------- revisor ---------- */
const prob = problemas({ federacion: 'IPF', fecha: '2026-06-01', atletas: [at('x', { equipamiento: 'wraps' })] }).map(p => p.clave);
assert.ok(JSON.stringify(prob).includes('equipamiento-fed'), 'la IPF no tiene wraps');
console.log('equipamiento y modalidades: ok');
