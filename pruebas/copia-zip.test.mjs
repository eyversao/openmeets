// Copia ZIP del meet antes de borrarlo: qué archivos reúne, que omite lo que no existe y que corta (sin borrar) si falla la red.
import assert from 'node:assert/strict';
import { reunirCopia, zipDeCopia } from '../web/js/vistas/organizar/copia-zip.js';

const enc = s => new TextEncoder().encode(s);
const meet = { id: 'copa', nombre: 'Copa', atletas: [
  { id: 'a1', nombre: 'Ana', foto: '/api/meets/copa/foto/a1?v=abcd1234' },
  { id: 'a2', nombre: 'Beto', foto: 'https://x.test/f.png' }, // externa: solo enlace en el JSON
  { id: 'a3', nombre: 'Cami' },
] };
const err = estado => Object.assign(new Error('x'), { estado });
const deps = (over = {}) => ({
  exportar: async () => meet,
  json: async r => { if (r.endsWith('/repeticiones')) return { ok: true, repeticiones: [{ clave: 'a1_S_0', tipo: 'video/webm' }, { clave: 'a1_B_1', tipo: 'video/mp4' }] }; if (r.endsWith('/inscripciones')) return { ok: true, config: { abiertas: false }, items: [{ id: 'in-1', nombre: 'Luis' }] }; throw err(404); },
  binario: async r => { if (r.includes('/foto/a1')) return { bytes: enc('PNG'), tipo: 'image/png' }; if (r.includes('/repeticion/')) return { bytes: enc('VID'), tipo: 'video/webm' }; if (r.endsWith('/informe.pdf')) return { bytes: enc('%PDF-'), tipo: 'application/pdf' }; throw err(404); },
  texto: async () => '﻿Código\r\n',
  ...over,
});

const { archivos, resumen } = await reunirCopia('copa', deps());
assert.deepEqual(archivos.map(a => a.nombre), ['meet.json', 'fotos/a1.png', 'repeticiones/a1_S_0.webm', 'repeticiones/a1_B_1.mp4', 'informe-oficial.pdf', 'inscripciones.json', 'inscripciones.csv']);
assert.deepEqual(resumen, { fotos: 1, clips: 2, informe: true, inscripciones: 1 });
assert.equal(JSON.parse(new TextDecoder().decode(archivos[0].datos)).id, 'copa', 'meet.json es el JSON completo del meet');

// sin nada de lo opcional (meet nuevo, o la nube): solo el JSON
const solo = await reunirCopia('copa', deps({ json: async () => { throw err(404); }, binario: async () => { throw err(404); }, texto: async () => { throw err(404); } }));
assert.deepEqual(solo.archivos.map(a => a.nombre), ['meet.json']);
assert.deepEqual(solo.resumen, { fotos: 0, clips: 0, informe: false, inscripciones: 0 });
assert.equal((await reunirCopia('copa', deps({ json: async () => { throw err(501); } }))).resumen.clips, 0, '501: este servidor no guarda clips');

// un fallo real (sin red, 500) corta: nunca se borra con una copia a medias
await assert.rejects(reunirCopia('copa', deps({ binario: async () => { throw err(0); } })), e => e.estado === 0);
await assert.rejects(reunirCopia('copa', deps({ exportar: async () => { throw err(403); } })), e => e.estado === 403);
await assert.rejects(reunirCopia('copa', deps({ json: async r => { if (r.endsWith('/repeticiones')) throw err(500); return {}; } })), e => e.estado === 500);

const blob = zipDeCopia(archivos);
assert.equal(blob.type, 'application/zip');
const b = new Uint8Array(await blob.arrayBuffer());
assert.equal(String.fromCharCode(b[0], b[1], b[2], b[3]), 'PK\u0003\u0004', 'el blob es un ZIP');
console.log('copia-zip: ok');
