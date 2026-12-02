// Divisiones de premiación (O4): generador, asignación, resultados por división, coeficiente masters y CSV de LiftingCast.
import assert from 'node:assert/strict';
const D = await import(new URL('../web/js/nucleo/divisiones.js', import.meta.url).href);
const L = await import(new URL('../web/js/nucleo/liftingcast-csv.js', import.meta.url).href);
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);
const P = await import(new URL('../web/js/nucleo/puntajes.js', import.meta.url).href);
const V = await import(new URL('../web/js/nucleo/validar.js', import.meta.url).href);
const R = await import(new URL('../web/js/nucleo/records.js', import.meta.url).href);

// códigos y generador (WRPF: Master 1 = 40-49)
assert.equal(D.codigoCategoria('Open'), 'O'); assert.equal(D.codigoCategoria('Master 1'), 'M1'); assert.equal(D.codigoCategoria('Master II'), 'M2');
const g = D.generarDivisiones({ fed: 'WRPF', categorias: ['Master 1', 'Open'], modalidades: ['raw', 'single'], eventos: ['SBD', 'B'] });
assert.equal(g.nuevas.length, 8); assert.ok(g.nuevas.some(d => d.codigo === 'M1-R-SBD' && d.edadMin === 40 && d.edadMax === 49 && d.modalidad === 'raw'));
assert.deepEqual(D.generarDivisiones({ fed: 'WRPF', categorias: ['Open'] }, g.nuevas).duplicadas.map(d => d.codigo), ['O-R-SBD'], 'no repite lo existente');

// asignación automática por edad, modalidad y eventos
const fecha = '2027-03-10';
const at = (id, o = {}) => C.nuevoAtleta({ id, nombre: id, ...o });
const a1 = at('a1', { sexo: 'M', nacimiento: '1982-01-01', peso: 83 }); // 45 años, SBD raw
const a2 = at('a2', { sexo: 'F', nacimiento: '1982-01-01', levantes: ['B'] }); // solo banca
const a3 = at('a3', { sexo: 'M', nacimiento: '1995-01-01' }); // 32: Open
const a4 = at('a4', { sexo: 'M' }); // sin fecha de nacimiento
const sug = D.sugerirAsignacion([a1, a2, a3, a4], g.nuevas, fecha);
const de = id => sug.find(x => x.a.id === id)?.despues;
assert.deepEqual(de('a1'), ['M1-R-SBD']); assert.deepEqual(de('a2'), ['M1-R-B']); assert.deepEqual(de('a3'), ['O-R-SBD']); assert.equal(de('a4'), undefined, 'sin edad no entra a divisiones con tramo');
a1.division = 'M1-R-SBD';
assert.deepEqual(D.sugerirAsignacion([a1], g.nuevas, fecha), [], 'la principal no se repite como extra');

// resultados por división: principal + extra; ocultas solo con oculta:true
const lleno = (a, s, b, d) => { a.intentos.S[0] = { kg: s, r: 1 }; a.intentos.B[0] = { kg: b, r: 1 }; a.intentos.D[0] = { kg: d, r: 1 }; return a; };
const x = lleno(at('x', { peso: 80, clase: '-83', division: 'Open' }), 200, 120, 220); x.divisionesExtra = ['M1-R-SBD'];
const y = lleno(at('y', { peso: 82, clase: '-83', division: 'M1-R-SBD' }), 180, 110, 200);
const z = lleno(at('z', { peso: 82, clase: '-83', division: 'Open' }), 300, 200, 300);
const meet = { atletas: [x, y, z], divisiones: [{ codigo: 'M1-R-SBD', nombre: 'Master 1' }, { codigo: 'O-R-SBD', nombre: 'Open oculta', oculta: true }] };
const gr = D.gruposPorDivision(meet);
assert.equal(gr.length, 1); assert.deepEqual(gr[0].filas.map(f => f.a.id), ['x', 'y']); assert.equal(gr[0].nombre, 'Master 1 · Hombres −83 kg');
z.divisionesExtra = ['O-R-SBD'];
assert.equal(D.gruposPorDivision(meet).length, 1, 'la oculta no sale en el público');
assert.equal(D.gruposPorDivision(meet, { oculta: true }).length, 2, 'sí en el acta');

// coeficiente masters McCulloch
assert.equal(P.coefEdad(40), 1); assert.equal(P.coefEdad(41), 1.010); assert.equal(P.coefEdad(60), 1.340); assert.equal(P.coefEdad(95), 2.050);
const m = lleno(at('m', { sexo: 'M', peso: 83, nacimiento: '1967-01-01' }), 200, 130, 230); // 60 años
const j = lleno(at('j', { sexo: 'M', peso: 83, nacimiento: '1997-01-01' }), 210, 135, 240);
const sin = C.mejoresPorFormula([m, j], 'DOTS'), con = C.mejoresPorFormula([m, j], 'DOTS', { masterEdad: true, fecha });
assert.equal(sin[0].a.id, 'j'); assert.equal(con[0].a.id, 'm', 'con masterEdad gana el máster');
assert.ok(Math.abs(con.find(r => r.a.id === 'm').valor / sin.find(r => r.a.id === 'm').valor - P.coefEdad(60)) < 1e-9);

// validación: el catálogo y los códigos extra pasan limpios
const lim = V.limpiarCampos({ masterEdad: 1, divisiones: [{ codigo: 'M1-R-SBD', nombre: ' M1 ', eventos: 'BD', edadMin: '40', edadMax: 49.4, oculta: 1, x: 1 }, { codigo: 'M1-R-SBD' }, { nombre: 'sin código' }, { codigo: 'Z', eventos: 'XX', sexo: 'Q' }] });
assert.equal(lim.masterEdad, true);
assert.deepEqual(lim.divisiones, [{ codigo: 'M1-R-SBD', nombre: 'M1', modalidad: '', eventos: 'BD', edadMin: 40, edadMax: 49, oculta: true }, { codigo: 'Z', nombre: '', modalidad: '', eventos: 'SBD' }]);
assert.deepEqual(V.limpiarAtleta({ id: 'q', nombre: 'Q', divisionesExtra: ['A', ' A ', '', 'B'] }).divisionesExtra, ['A', 'B']);

// CSV de LiftingCast: divisiones (ida y vuelta), atletas con vista previa, récords
const csvDiv = L.divisionesACSV(g.nuevas);
const rd = L.leerDivisionesCSV(csvDiv);
assert.equal(rd.filas.length, 8); assert.deepEqual(rd.filas.map(d => d.codigo).sort(), g.nuevas.map(d => d.codigo).sort(), 'ida y vuelta conserva los códigos'); assert.equal(rd.filas.find(d => d.nombre.startsWith('Master 1 (40-49) · Raw · B')).eventos, 'B');
const lc = L.leerDivisionesCSV('Name,Gender,R/E,Lifts,Score By,Weight Class,Max Weight,Division Code,Hide On Board\n"Men\'s Raw Open",Male,Raw,"Squat,Bench,Deadlift",DOTS,83,83,O,FALSE\n"Men\'s Raw Open",Male,Raw,"Squat,Bench,Deadlift",DOTS,93,93,O,FALSE\n"Women\'s Single Ply Open Bench Only",Female,Single Ply,Bench,Total,All,999,O,TRUE\n,Male,Raw,,,,,,\n');
assert.equal(lc.filas.length, 2, 'una división por nombre'); assert.equal(lc.errores.length, 1);
assert.equal(lc.filas[0].codigo, 'O-R-SBD-M'); assert.equal(lc.filas[1].oculta, true); assert.equal(lc.filas[1].modalidad, 'single'); assert.equal(lc.filas[1].eventos, 'B');
assert.equal(L.leerDivisionesCSV(csvDiv, g.nuevas).filas[0].codigo.endsWith('-2'), true, 'no choca con códigos existentes');

const csvAt = 'Name,Team,Lot,Platform,Session,Flight,Birth Date,Member #,State,Country,Gender,R/E,Awards Divisions\nAna Gil,Club,3,Tarima 2,1,b,12/05/1998,W1,Antioquia,Colombia,Female,Raw,Master 1 (40-49) · Raw · SBD | Overall Women\'s RAW | Desconocida\n,Club,,,,,,,,,Male,Raw,\nAna Gil,,,,,,,,,,Female,Raw,\n';
const an = L.analizarAtletasLiftingCast(csvAt, { plataformas: ['Tarima 1'], existentes: [], divisiones: g.nuevas });
assert.equal(an.ok, 1); assert.equal(an.conErrores, 1); assert.equal(an.omitidas, 1); assert.deepEqual(an.plataformasNuevas, ['Tarima 2']);
const aa = an.filas[0].atleta; assert.equal(aa.nacimiento, '1998-05-12'); assert.equal(aa.sexo, 'F'); assert.equal(aa.grupo, 'B'); assert.equal(aa.lote, 3); assert.deepEqual(aa.divisionesExtra, ['M1-R-SBD']);
assert.equal(an.filas[0].avisos.length, 2, 'avisa de la división que no está (no de Overall) y de la tarima');
assert.ok(L.analizarAtletasLiftingCast('x,y\n1,2').error);
assert.ok(L.atletasACSV([aa], g.nuevas).includes('Master 1 (40-49) · Raw · SBD'));
assert.deepEqual(L.analizarAtletasLiftingCast(L.atletasACSV([aa], g.nuevas), { divisiones: g.nuevas }).filas[0].atleta.divisionesExtra, ['M1-R-SBD'], 'lo que exporta se importa');
assert.ok(L.PLANTILLA_DIVISIONES.includes('divisionCode') && L.PLANTILLA_ATLETAS.includes('Awards Divisions') && L.PLANTILLA_RECORDS.includes('recordWeight'));

const rec = L.recordsLiftingCastACSV('Gender,EquipmentLevel,drugTested,divisionCode,weightClass,competitionType,lift,location,recordWeight\nFemale,Raw,No,O,63,Powerlifting,Squat,WRPF Colombia,235.5\nMale,Raw,No,O,84+,Powerlifting,Total,Cali,"900,5"\nMale,Raw,No,O,83,Powerlifting,Curl,Cali,10\n');
assert.equal(rec.filas, 2); assert.equal(rec.errores.length, 1);
const rr = R.recordsDeCSV(rec.csv).records;
assert.equal(rr.length, 2); assert.equal(rr[0].clase, '-63'); assert.equal(rr[0].lev, 'S'); assert.equal(rr[1].clase, '+84'); assert.equal(rr[1].kg, 900.5); assert.equal(rr[0].sexo, 'F');
assert.ok(L.recordsACSV(rr).includes('63') && L.recordsACSV(rr).includes('84+'));
console.log('OK  divisiones, asignación, coeficiente masters y CSV de LiftingCast');
