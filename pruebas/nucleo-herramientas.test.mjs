// Herramientas (O5): papelería, estadísticas, medallas, antidopaje, revisor y libras.
import assert from 'node:assert/strict';
const C = await import(new URL('../web/js/nucleo/competencia.js', import.meta.url).href);
const H = await import(new URL('../web/js/nucleo/herramientas.js', import.meta.url).href);
const at = (id, o = {}) => ({ ...C.nuevoAtleta({ id, nombre: id, sesion: '1', grupo: 'A', plataforma: 'Tarima 1', peso: 80, clase: '-83', ...o }) });
const ganar = (a, S, B, D) => { [['S', S], ['B', B], ['D', D]].forEach(([l, kg]) => { a.intentos[l][0] = { ...a.intentos[l][0], kg, r: 1 }; }); return a; };

// libras
assert.equal(H.aLibras(100), 220.5);

// medallas: 3 en una categoría = 1/1/1; 1 sola atleta = solo oro
const lista = [ganar(at('a'), 100, 60, 120), ganar(at('b'), 90, 50, 110), ganar(at('c'), 80, 40, 100), ganar(at('f', { sexo: 'F', clase: '-63', peso: 60 }), 60, 30, 70)];
const m = H.medallas({ atletas: lista });
assert.deepEqual(m.total, { oro: 2, plata: 1, bronce: 1 });
assert.equal(m.grupos.length, 2);

// antidopaje: reproducible, sin retirados, sin repetidos entre top y azar
const muchos = Array.from({ length: 20 }, (_, i) => ganar(at(`x${i}`), 100 + i, 60, 120));
muchos.push({ ...at('ret'), estado: 'retirado' });
const r1 = H.antidopaje({ atletas: muchos }, 'semilla'), r2 = H.antidopaje({ atletas: muchos }, 'semilla'), r3 = H.antidopaje({ atletas: muchos }, 'otra');
assert.equal(r1.n, 2); assert.equal(r1.top.length, 2); assert.equal(r1.azar.length, 2);
assert.deepEqual(r1.azar.map(x => x.a.id), r2.azar.map(x => x.a.id));
assert.equal(r1.top[0].a.id, 'x19');
const ids = [...r1.top, ...r1.azar].map(x => x.a.id);
assert.equal(new Set(ids).size, 4); assert.ok(!ids.includes('ret'));
assert.notDeepEqual(r1.azar.map(x => x.a.id), r3.azar.map(x => x.a.id));

// revisor
const sinPeso = at('sp', { peso: null }), sinPrim = at('p1'), dup1 = at('d1', { lote: 5 }), dup2 = at('d2', { lote: 5 }), huerfano = { ...at('h'), grupo: '' };
const baja = at('b'); baja.intentos.S = [{ kg: 100, r: 1 }, { kg: 100, r: null }, { kg: null, r: null }];
const mal = at('cat', { peso: 100, clase: '-83' });
const pr = H.problemas({ atletas: [sinPeso, sinPrim, dup1, dup2, huerfano, baja, mal], plataformas: ['Tarima 1'], maxFlight: 3, sesiones: [] });
const claves = new Set(pr.map(p => p.clave));
for (const k of ['sin-peso', 'sin-primero', 'lote', 'sin-flight', 'baja', 'categoria', 'flight-lleno']) assert.ok(claves.has(k), `falta el aviso ${k}`);
assert.equal(H.problemas({ atletas: [ganar(at('ok'), 100, 60, 120)], plataformas: ['Tarima 1'] }).length, 0);

// estadísticas: hechos/restantes y ritmo desde la actividad
const e0 = 1_000_000;
const a1 = at('Ana'); a1.intentos.S = [{ kg: 100, r: 1 }, { kg: 105, r: 1 }, { kg: 110, r: null }];
const act = [[0, 'Ana: sentadilla 1 · 100 kg · válido'], [60000, 'Ana: sentadilla 2 · 105 kg · válido'], [60000 + 3600000, 'Ana: sentadilla 3 · 110 kg · nulo']].map(([d, texto]) => ({ ts: e0 + d, texto }));
const est = H.estadisticas({ atletas: [a1], actividad: act }, e0 + 200000);
assert.equal(est.grupos[0].hechos, 2); assert.equal(est.grupos[0].restantes, 1 + 6);
assert.equal(est.ritmo.get('Tarima 1').medio, 60000, 'la pausa de una hora no cuenta');

// papelería: cada hoja sale con el nombre del atleta y las tarjetas con QR
for (const [tipo] of H.HOJAS) { const h = H.hojaHtml({ id: 'm1', nombre: 'Copa', atletas: lista }, { tipo }, x => x, 'http://x'); assert.match(h, /^<!doctype html>/); assert.ok(h.includes('Copa')); }
assert.match(H.hojaHtml({ id: 'm1', nombre: 'Copa', atletas: lista }, { tipo: 'tarjetas' }, x => x, 'http://x'), /<svg viewBox/);
assert.ok(H.hojaHtml({ id: 'm1', nombre: '<b>', atletas: [] }, { tipo: 'pesaje' }).includes('&lt;b&gt;'), 'escapa HTML');

// subtotal en vivo solo con la opción
assert.equal(H.subtotalEnVivo({ runningTotal: true }, lista[0]), 280);
assert.equal(H.subtotalEnVivo({}, lista[0]), 0);
console.log('ok nucleo-herramientas');

// reglas IPF/WRPF del revisor
{
  const v = (o = {}) => { const a = at('r', { sexo: 'M', division: 'Open', clase: '-83', nacimiento: '1990-06-01', rack: { S: 5, B: 3 }, ...o }); for (const l of 'SBD') a.intentos[l][0].kg = 100; return a; };
  const claves = (meet, a) => H.problemas({ federacion: 'IPF', fecha: '2026-06-01', ...meet, atletas: [a] }).map(p => p.clave);
  assert.deepEqual(claves({}, v()), []);
  assert.ok(claves({}, v({ clase: '-85' })).includes('clase-invalida'));
  assert.ok(claves({}, v({ sexo: 'F', clase: '-83' })).includes('clase-invalida'));
  assert.ok(claves({}, v({ division: 'Open', nacimiento: '2016-01-01' })).includes('edad'), 'un niño no compite en Open');
  assert.ok(!claves({}, v({ division: 'Master 1', nacimiento: '1980-01-01' })).includes('edad'));
  assert.ok(claves({}, v({ division: 'Master 1', nacimiento: '1990-01-01' })).includes('edad'));
  assert.ok(claves({ inscripciones: { equipamiento: ['raw'] } }, v({ equipamiento: 'equipado' })).includes('equipamiento'));
  assert.ok(claves({}, v({ rack: {} })).includes('rack'));
  const raro = v(); raro.intentos.S[0].kg = 101;
  assert.ok(claves({}, raro).includes('incremento'));
  raro.intentos.S[0].rec = 'nacional';
  assert.ok(!claves({}, raro).includes('incremento'), 'un intento de récord puede ir en otros incrementos');
  assert.ok(!claves({ federacion: 'Local' }, v({ clase: '-85' })).includes('clase-invalida'), 'Local no tiene reglamento');
  // IPL y USPA (reglamentos 2025 y 2023): clases de 52 a 140, edad por cumpleaños y récord de 0,5 kg
  for (const f of ['IPL', 'USPA']) {
    assert.ok(claves({ federacion: f }, v({ clase: '-83' })).includes('clase-invalida'), `${f}: no hay clase de 83`);
    assert.ok(!claves({ federacion: f }, v({ clase: '-82.5' })).includes('clase-invalida'), `${f}: clase de 82,5`);
    assert.ok(!claves({ federacion: f }, v({ clase: '-82.5', division: 'Master 40-44', nacimiento: '1982-06-01' })).includes('edad'), `${f}: cumple 44 antes del meet`);
    assert.ok(claves({ federacion: f }, v({ clase: '-82.5', division: 'Master 40-44', nacimiento: '1981-06-01' })).includes('edad'), `${f}: 45 años el día del meet`);
    const r = v({ clase: '-82.5' }); r.intentos.S[0].kg = 101.5; r.intentos.S[0].rec = 'nacional';
    assert.ok(!claves({ federacion: f }, r).includes('incremento'), `${f}: récord de 0,5 kg`);
  }
  assert.ok(!claves({ federacion: 'IPF', fecha: '2026-06-01' }, v({ division: 'Master 1', nacimiento: '1986-12-31' })).includes('edad'), 'IPF cuenta el año de nacimiento');
  const sin = v({ peso: 0 }), otro = ganar(at('o'), 100, 60, 120);
  assert.ok(H.problemas({ federacion: 'IPF', atletas: [sin, otro] }).some(p => p.clave === 'sin-pesaje'));
}
console.log('reglas ok');
