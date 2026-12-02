// API: equipamiento fino y modalidades (mismo resultado en el servidor de Node y en el de Rust): atletas, récords por evento, resultados y OpenPowerlifting.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from './_servidor.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'om-eq-'));
const web = join(tmp, 'web'); mkdirSync(web);
writeFileSync(join(web, 'index.html'), '<title>OM</title>');
const app = crearApp({ datos: join(tmp, 'datos'), web, espera: 20 });
const puerto = await app.escuchar(0, '127.0.0.1');
const base0 = `http://127.0.0.1:${puerto}`;
const pedir = async (ruta, { metodo = 'GET', cuerpo } = {}) => {
  const r = await fetch(base0 + ruta, { method: metodo, headers: cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
  const texto = await r.text(); let json = null; try { json = JSON.parse(texto); } catch { /* texto */ }
  return { estado: r.status, json, texto };
};
const ok = (kg, r = 1) => ({ kg, r, rec: false, alFinal: false });
const atleta = (id, o = {}) => ({ id, nombre: id, sexo: 'M', club: 'C', division: 'Open', equipamiento: 'raw', peso: 82, clase: '-83', plataforma: 'Tarima 1', sesion: '1', grupo: 'A', lote: 1, rack: { S: 4, B: 2 },
  intentos: { S: [ok(200)], B: [ok(140)], D: [ok(240)] }, ...o });

try {
  const m = (await pedir('/api/meets', { metodo: 'POST', cuerpo: { nombre: 'Copa Equipo', fecha: '2026-09-01', federacion: 'IPL' } })).json;
  const base = `/api/meets/${m.id}`;
  const poner = async a => { const r = await pedir(`${base}/atletas/${a.id}`, { metodo: 'PUT', cuerpo: a }); assert.equal(r.estado, 200, r.texto); return (await pedir(base)).json.atletas.find(x => x.id === a.id); };
  const w = await poner(atleta('wraps1', { equipamiento: 'wraps' }));
  assert.equal(w.equipamiento, 'wraps');
  assert.equal((await poner(atleta('viejo', { equipamiento: 'equipado' }))).equipamiento, 'equipado', 'el valor viejo se conserva');
  assert.equal((await poner(atleta('raro', { equipamiento: 'xx' }))).equipamiento, 'raw');
  const bd = await poner(atleta('pp', { equipamiento: 'multi', levantes: ['D', 'B', 'D'], intentos: { S: [], B: [ok(180)], D: [ok(250)] } }));
  assert.deepEqual(bd.levantes, ['B', 'D']);
  assert.equal('levantes' in (await poner(atleta('vacio', { levantes: [] }))), false);
  await poner(atleta('solob', { levantes: ['B'], intentos: { S: [], B: [ok(190)], D: [] } }));

  // resultados: categorías separadas por equipamiento y modalidad
  const csv = (await pedir(`${base}/resultados.csv`)).texto;
  for (const x of ['Wraps', 'Multi-ply', 'Solo banca', 'Push-pull (banca y peso muerto)']) assert.ok(csv.includes(x), `falta ${x}`);
  assert.ok(csv.includes('Open · Hombres −83 kg"') || csv.includes('Open · Hombres −83 kg,'), 'raw completo sin sufijo');

  // OpenPowerlifting
  const filas = (await pedir(`${base}/openpowerlifting.csv`)).texto.trim().split('\r\n').slice(1).map(l => l.split(','));
  const por = id => filas.find(f => f[0] === id);
  assert.deepEqual([por('wraps1')[2], por('wraps1')[3]], ['SBD', 'Wraps']);
  assert.deepEqual([por('pp')[2], por('pp')[3]], ['BD', 'Multi-ply']);
  assert.deepEqual([por('viejo')[2], por('viejo')[3]], ['SBD', 'Multi-ply'], 'equipado viejo en la IPL = multi');
  assert.equal(por('solob')[2], 'B');

  // récords: el de «solo banca» es otro que el de banca en SBD
  const rec = { federacion: 'IPL', nivel: 'mundial', sexo: 'M', division: 'Open', equipamiento: 'wraps', clase: '-83', lev: 'B', kg: 150, atleta: 'X' };
  let r = await pedir('/api/records', { metodo: 'POST', cuerpo: rec });
  assert.equal(r.estado, 201); assert.equal(r.json.record.evento, 'SBD'); assert.equal(r.json.record.equipamiento, 'wraps');
  assert.equal((await pedir('/api/records', { metodo: 'POST', cuerpo: { ...rec, evento: 'B' } })).estado, 201, 'otro evento = otro récord');
  assert.equal((await pedir('/api/records', { metodo: 'POST', cuerpo: { ...rec, equipamiento: 'raw' } })).estado, 201, 'otro equipamiento = otro récord');
  assert.equal((await pedir('/api/records', { metodo: 'POST', cuerpo: rec })).estado, 409, 'misma clave');
  assert.equal((await pedir('/api/records', { metodo: 'POST', cuerpo: { ...rec, evento: 'ZZ' } })).estado, 400);
  assert.equal((await pedir('/api/records?evento=B')).json.records.length, 1);
  assert.equal((await pedir('/api/records?equipamiento=wraps')).json.records.length, 2);

  // inscripción pública: categoría y modalidad
  await pedir(`${base}/inscripciones/config`, { metodo: 'PUT', cuerpo: { abiertas: true, equipamiento: ['raw'] } });
  const form = { nombre: 'Luis Gómez', sexo: 'M', nacimiento: '1995-05-05', division: 'Open', equipamiento: 'wraps', levantes: ['B', 'D'], pesoEstimado: 82, contacto: 'luis@correo.co', acepto: true };
  r = await pedir(`${base}/inscripciones`, { metodo: 'POST', cuerpo: form });
  assert.equal(r.estado, 201, r.texto); { const it = (await pedir(`${base}/inscripciones`)).json.items?.[0] || (await pedir(`${base}/inscripciones`)).json[0]; assert.equal(it.equipamiento, 'wraps'); assert.deepEqual(it.levantes, ['B', 'D']); }
  assert.equal((await pedir(`${base}/inscripciones`, { metodo: 'POST', cuerpo: { ...form, nombre: 'Otro Nombre', equipamiento: 'multi' } })).estado, 400, 'el meet solo admite raw y wraps');
  console.log('equipamiento-api: ok');
} finally {
  await app.cerrar();
}
