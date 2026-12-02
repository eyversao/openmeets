// Informe oficial: cálculo (secciones), generador de PDF propio (cabecera, xref, textos) y paginación de 8 a 300 atletas.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { crearPdf, codificar, ancho, partir } from '../web/js/nucleo/pdf.js';
import { calcularInforme, recordsDeIntentos } from '../web/js/nucleo/informe-oficial.js';
import { maquetarInforme, informePdf } from '../web/js/nucleo/informe-diseno.js';
import { claseMasCercana } from '../web/js/nucleo/federaciones.js';

/* ---------- PDF propio ---------- */
{
  const doc = crearPdf({ titulo: 'Prueba ñandú', fecha: new Date(Date.UTC(2026, 10, 24, 12, 0, 0)) });
  const p = doc.pagina();
  p.rect(10, 10, 100, 40, { relleno: '#0A0E13', radio: 8 }).circulo(200, 50, 20, { borde: '#8FB4E3' }).linea(0, 0, 100, 100, { color: [1, 0, 0] });
  p.texto('Sentadilla (125 kg) \\ José Peña — «Año»', 20, 40, { f: 'TI', size: 14, color: '#fff' });
  doc.pagina(300, 400).texto('Segunda', 10, 20);
  for (const comprimir of [false, true]) {
    const b = await doc.bytes({ comprimir });
    const s = Buffer.from(b).toString('latin1');
    assert.ok(s.startsWith('%PDF-1.4\n'), 'cabecera');
    assert.ok(s.trimEnd().endsWith('%%EOF'), 'fin');
    const inicio = Number(/startxref\n(\d+)\n%%EOF/.exec(s)[1]);
    assert.ok(s.startsWith('xref\n', inicio), 'startxref apunta a xref');
    const [, n] = /^xref\n0 (\d+)\n/.exec(s.slice(inicio));
    const filas = s.slice(inicio).split('\n').slice(2, 2 + Number(n));
    assert.ok(filas.every(f => f.length === 19), 'cada entrada de xref mide 20 bytes con su salto de línea');
    filas.slice(1).forEach((f, i) => assert.ok(s.startsWith(`${i + 1} 0 obj\n`, Number(f.slice(0, 10))), `offset del objeto ${i + 1}`));
    assert.match(s, /\/Count 2 /);
    assert.match(s, /\/MediaBox \[0 0 841\.89 595\.28\]/);
    assert.match(s, /\/MediaBox \[0 0 300 400\]/);
    // el contenido (descomprimido si hace falta) lleva el texto en WinAnsi, con el escape de paréntesis y barra
    const flujos = [...s.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(x => (/FlateDecode/.test(s.slice(Math.max(0, x.index - 60), x.index)) ? inflateSync(Buffer.from(x[1], 'latin1')).toString('latin1') : x[1]));
    assert.ok(flujos.join('').includes('\\050125 kg\\051') === false && flujos.join('').includes('(Sentadilla \\(125 kg\\) \\\\ Jos\\351 Pe\\361a \\227 \\253A\\361o\\273)'), 'texto escapado y en WinAnsi');
  }
  assert.deepEqual(codificar('Añ€'), [65, 241, 128]);
  assert.deepEqual(codificar('ő'), [111], 'sin tilde si WinAnsi no la tiene');
  assert.deepEqual(codificar('日'), [63]);
  assert.equal(ancho('Hola', 'H', 10), (722 + 556 + 222 + 556) / 100);
  assert.deepEqual(partir('uno dos tres cuatro', 'H', 10, 40), ['uno dos', 'tres', 'cuatro']);
}

/* ---------- meet de prueba ---------- */
const PAISES = ['Colombia', 'Venezuela', 'Argentina', 'México', 'Chile'];
function meetDe(n, extra = {}) {
  const atletas = Array.from({ length: n }, (_, i) => {
    const sexo = i % 3 === 0 ? 'F' : 'M', peso = (sexo === 'F' ? 50 : 62) + (i * 7) % (sexo === 'F' ? 45 : 70);
    const division = ['Open', 'Open', 'Junior', 'Master 1', 'Sub-Junior', 'Master 2', 'Master 3'][i % 7];
    const base = (sexo === 'F' ? 90 : 150) + (i * 13) % 120;
    const intento = (kg, k) => ({ kg, r: (i + k) % 7 === 0 ? -1 : 1, rec: false });
    const a = {
      id: `a${i}`, nombre: `Atleta ${i} Peña`, sexo, nacimiento: /^Master/.test(division) ? '1975-05-01' : '2000-05-01', club: `Club ${i % 4}`, division,
      equipamiento: i % 11 === 0 ? 'equipado' : 'raw', peso, clase: claseMasCercana('WRPF', sexo, peso, division), pais: PAISES[i % PAISES.length],
      intentos: { S: [0, 1, 2].map(k => intento(base + k * 5, k)), B: [0, 1, 2].map(k => intento(base * 0.6 + k * 2.5, k + 1)), D: [0, 1, 2].map(k => intento(base * 1.1 + k * 5, k + 2)) },
    };
    if (i % 17 === 5) { a.levantes = ['B']; a.intentos = { S: [], B: a.intentos.B, D: [] }; }
    if (i % 23 === 3) a.estado = 'no_presentado';
    return a;
  });
  return { id: 'm1', nombre: 'World Cup Series Colombia 2026', federacion: 'WRPF', formula: 'Wilks', fecha: '2026-11-24', fechaFin: '2026-11-27', sede: 'Auditorio Parque Explora', ciudad: 'Medellín', pais: 'Colombia', atletas, ...extra };
}

/* ---------- cálculo ---------- */
{
  const m = meetDe(80, { masterEdad: true });
  const records = [
    { federacion: 'WRPF', nivel: 'mundial', sexo: 'F', division: 'Open', equipamiento: 'raw', clase: '-60', lev: 'S', kg: 160, atleta: 'Atleta 3 Peña', aid: 'a3', homologado: false, historial: [{ kg: 150, atleta: 'Otra' }] },
    { federacion: 'WRPF', nivel: 'nacional', sexo: 'M', division: 'Open', equipamiento: 'raw', clase: '-90', lev: 'D', kg: 250, atleta: 'Atleta 1 Peña', aid: 'a1', homologado: true, historial: [] },
  ];
  const d = calcularInforme(m, { records });
  assert.equal(d.cifras.inscritos, 80);
  assert.equal(d.cifras.paises, 5);
  assert.equal(d.cifras.dias, 4);
  assert.equal(d.cifras.atletas + d.cifras.retirados, 80, 'tarima + retirados/no presentados = todos');
  assert.equal(d.paises.anfitrion.pais, 'Colombia');
  assert.equal(d.paises.lista.reduce((s, p) => s + p.inscritos, 0), 80);
  assert.ok(d.rankings.length >= 2 && d.rankings.every(r => r.lista.length <= 10 && r.lista.every((x, i, l) => !i || l[i - 1].valor >= x.valor)), 'top 10 ordenado');
  assert.equal(d.rankings[0].ventaja, d.rankings[0].lista[0].valor - d.rankings[0].lista[1].valor);
  assert.equal(d.mejores.length, d.rankings.length);
  assert.ok(d.pesados.length === 2 && d.pesados.every(p => p.S && p.B && p.D && p.total && p.total.kg >= p.S.kg));
  assert.ok(d.campeones.every(c => c.grupos.every(g => g.top.length <= 3 && g.top.every((x, i, l) => !i || l[i - 1].valor >= x.valor))));
  assert.ok(d.campeones[0].grupos.some(g => /^Masters/.test(g.titulo)));
  assert.deepEqual(d.records.map(g => [g.nivel, g.extra]), [['mundial', ''], ['nacional', '']]);
  assert.equal(d.records[0].filas[0].previo, 150);
  assert.ok(d.hayPendientes);
  // solo banca: sección propia, ordenada después del powerlifting
  assert.ok(d.podios.some(s => /Solo banca/.test(s.titulo)));
  assert.ok(/Powerlifting/.test(d.podios[0].titulo));
  for (const s of d.podios) for (const f of s.filas) assert.ok(f.oro && (!f.plata || f.oro.kg >= f.plata.kg) && (!f.bronce || f.plata.kg >= f.bronce.kg));
  // récords sacados de los intentos marcados cuando no hay tabla (nube)
  const m2 = meetDe(10); m2.atletas[1].intentos.S[1].rec = 'nacional';
  assert.equal(recordsDeIntentos(m2).length, 1);
  assert.equal(calcularInforme(m2).nRecords, 1);
  assert.equal(calcularInforme({ nombre: 'Vacío', atletas: [] }).cifras.atletas, 0, 'meet sin atletas no rompe');
}

/* ---------- maquetación y paginación ---------- */
const textoDe = async b => { const s = Buffer.from(b).toString('latin1'); return [...s.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(x => (/FlateDecode/.test(s.slice(Math.max(0, x.index - 60), x.index)) ? inflateSync(Buffer.from(x[1], 'latin1')).toString('latin1') : x[1])).join('\n'); };
const paginasDe = b => Number(/\/Count (\d+) /.exec(Buffer.from(b).toString('latin1'))[1]);
{
  const bytes = {};
  for (const n of [8, 80, 300]) {
    const t0 = Date.now();
    bytes[n] = await informePdf(meetDe(n, { masterEdad: true }), { records: [] });
    assert.ok(Buffer.from(bytes[n].slice(0, 5)).toString() === '%PDF-', `${n} atletas: cabecera`);
    assert.ok(Date.now() - t0 < 5000, `${n} atletas: rápido`);
    if (process.env.INFORME_SALIDA) writeFileSync(`${process.env.INFORME_SALIDA}-${n}.pdf`, bytes[n]);
  }
  assert.ok(paginasDe(bytes[8]) < paginasDe(bytes[80]) && paginasDe(bytes[80]) <= paginasDe(bytes[300]) && paginasDe(bytes[8]) < paginasDe(bytes[300]), 'más atletas, más páginas');
  const txt = await textoDe(bytes[80]);
  for (const esperado of ['RESULTADOS OFICIALES', 'World Cup Series Colombia 2026', 'Medell\\355n', 'El torneo en n\\372meros', 'Atletas por pa\\355s', 'Podios', 'Parte 1 de', 'GRACIAS POR SER PARTE']) assert.ok(txt.includes(esperado), `el PDF dice «${esperado}»`);
  // pie de página en cada hoja con contenido
  assert.ok((txt.match(/WRPF \\267 World Cup Series Colombia 2026 \\267 Medell\\355n/g) || []).length >= paginasDe(bytes[80]) - 2);
  // traductor
  const en = await textoDe(await informePdf(meetDe(8), { records: [] }, { t: (s, p) => (s === 'RESULTADOS OFICIALES' ? 'OFFICIAL RESULTS' : s.replace(/\{(\w+)\}/g, (_, k) => p?.[k] ?? '')) }));
  assert.ok(en.includes('OFFICIAL RESULTS'));
  // maquetar devuelve el documento con páginas A4 horizontales
  assert.equal(maquetarInforme(meetDe(8)).paginas[0].w.toFixed(2), '841.89');
}
console.log('informe-oficial ok');
