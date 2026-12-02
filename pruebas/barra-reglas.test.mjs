// Barra y collarines: reglas por categoría y levantamiento, migración de meets viejos y validación.
import assert from 'node:assert/strict';
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);
const V = await import(new URL('../web/js/nucleo/validar.js', import.meta.url).href);
const L = await import(new URL('../web/js/vistas/organizar/logica.js', import.meta.url).href);
const H = { sexo: 'M', division: 'Open', equipamiento: 'raw', clase: '83' }, M = { ...H, sexo: 'F', clase: '63' };

// meet viejo: barra + barraSentadilla + collar siguen igual
const viejo = { barra: 20, barraSentadilla: 25, collar: 2.5 };
assert.deepEqual([C.barraPara(viejo, H, 'S'), C.barraPara(viejo, H, 'B'), C.collarPara(viejo)], [25, 20, 2.5]);
assert.equal(C.barraPara({}, null, 'D'), 20);
assert.equal(C.collarPara({ collar: 0 }), 0);

// reglas: la primera que coincide gana; filtros de sexo, división, clase y equipamiento
const meet = { barra: 20, barrasReglas: [
  { kg: 25, levs: ['S', 'D'], sexo: 'M', divisiones: ['Open'] },
  { kg: 22.5, levs: ['B'], clases: ['83'], equipamiento: 'raw' },
  { kg: 15, levs: ['S', 'B', 'D'] },
] };
assert.equal(C.barraPara(meet, H, 'S'), 25);
assert.equal(C.barraPara(meet, M, 'S'), 15, 'mujer: la regla de hombres no vale');
assert.equal(C.barraPara(meet, { ...H, division: 'Junior' }, 'D'), 15);
assert.equal(C.barraPara(meet, H, 'B'), 22.5);
assert.equal(C.barraPara(meet, { ...H, clase: '93' }, 'B'), 15);
assert.equal(C.barraPara({ barra: 20, barrasReglas: [meet.barrasReglas[0]] }, null, 'S'), 20, 'sin atleta no valen reglas con filtros');

// sin collarines la carga no los cuenta
assert.equal(C.collarPara({ collar: 2.5, collares: false }), 0);
assert.equal(L.cargaDiscos(100, { barra: 20, collar: 2.5, collares: false }, 'B').collar, 0);
assert.equal(L.cargaDiscos(100, { barra: 20, collar: 2.5, collares: false }, 'B').discos.reduce((a, b) => a + b, 0), 40);
assert.equal(L.cargaDiscos(100, meet, 'S', H).barra, 25);
assert.equal(L.cargaDiscos(100, meet, 'S', M).barra, 15);

// validación: máx. 10 reglas, kg 5-50, levs por defecto, filtros limpios
const l = V.limpiarCampos({ collares: false, barrasReglas: [{ kg: '25', levs: ['S', 'X'], sexo: 'F', divisiones: [' Open ', 'Open', ''], clases: [63, '72'], equipamiento: 'raw', x: 1 }, { kg: 4 }, { kg: 30 }, 'no', ...Array(12).fill({ kg: 20 })] });
assert.equal(l.collares, false);
assert.equal(l.barrasReglas.length, 8, 'se leen 10 y las no válidas se descartan');
assert.equal(V.limpiarCampos({ barrasReglas: Array(12).fill({ kg: 20 }) }).barrasReglas.length, 10);
assert.deepEqual(l.barrasReglas[0], { kg: 25, levs: ['S'], sexo: 'F', equipamiento: 'raw', divisiones: ['Open'], clases: ['63', '72'] });
assert.deepEqual(l.barrasReglas[1], { kg: 30, levs: ['S', 'B', 'D'] });
assert.deepEqual(V.limpiarCampos({ barrasReglas: 'x' }).barrasReglas, []);
console.log('barra-reglas: ok');
