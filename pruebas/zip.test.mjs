// ZIP «store» sin dependencias: lo que escribe web/js/nucleo/zip.js lo lee un lector independiente (directorio central + CRC) y, si hay Python, zipfile.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 as crcNode } from 'node:zlib';
import { crc32, crearZip, trozosZip } from '../web/js/nucleo/zip.js';

const enc = s => new TextEncoder().encode(s);
assert.equal(crc32(enc('123456789')), 0xcbf43926, 'valor de referencia del CRC-32');
if (crcNode) { const b = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 31) & 255)); assert.equal(crc32(b), crcNode(b)); }
assert.equal(crc32(new Uint8Array(0)), 0);

const aleatorio = Uint8Array.from({ length: 70000 }, (_, i) => (i * 7919 + (i >> 3)) & 255);
const archivos = [
  { nombre: 'meet.json', datos: enc('{"id":"copa","nombre":"Copa Ñandú ✓"}') },
  { nombre: 'fotos/at-ana.png', datos: aleatorio },
  { nombre: 'vacío.txt', datos: new Uint8Array(0) },
  { nombre: '/../informe oficial.pdf', datos: enc('%PDF-1.4 x') }, // el nombre se limpia
];
const zip = crearZip(archivos, new Date(2026, 11, 1, 10, 30, 20));
assert.equal(Buffer.concat(trozosZip(archivos)).length, zip.length, 'los trozos suman lo mismo que el ZIP entero');

// lector independiente: fin de directorio central → entradas → datos
const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
const fin = zip.length - 22;
assert.equal(v.getUint32(fin, true), 0x06054b50, 'firma de fin de directorio');
const n = v.getUint16(fin + 10, true), tamCentral = v.getUint32(fin + 12, true), inicioCentral = v.getUint32(fin + 16, true);
assert.equal(n, 4); assert.equal(inicioCentral + tamCentral, fin);
let p = inicioCentral; const leidos = {};
for (let i = 0; i < n; i++) {
  assert.equal(v.getUint32(p, true), 0x02014b50);
  const metodo = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), tam = v.getUint32(p + 24, true), ln = v.getUint16(p + 28, true), desde = v.getUint32(p + 42, true);
  const nombre = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + ln));
  assert.equal(metodo, 0, 'sin compresión');
  assert.equal(v.getUint32(desde, true), 0x04034b50, 'cabecera local');
  const lnL = v.getUint16(desde + 26, true), exL = v.getUint16(desde + 28, true);
  const datos = zip.subarray(desde + 30 + lnL + exL, desde + 30 + lnL + exL + tam);
  assert.equal(crc32(datos), crc, `CRC de ${nombre}`);
  leidos[nombre] = datos;
  p += 46 + ln;
}
assert.deepEqual(Object.keys(leidos), ['meet.json', 'fotos/at-ana.png', 'vacío.txt', 'informe oficial.pdf']);
assert.deepEqual(Buffer.from(leidos['fotos/at-ana.png']), Buffer.from(aleatorio));
assert.equal(new TextDecoder().decode(leidos['meet.json']), '{"id":"copa","nombre":"Copa Ñandú ✓"}');

// lector de verdad: zipfile de Python (si está) valida estructura y CRC de todo
const tmp = mkdtempSync(join(tmpdir(), 'om-zip-'));
try {
  writeFileSync(join(tmp, 'copia.zip'), zip);
  const py = spawnSync('python', ['-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(",".join(sorted(z.namelist())))', join(tmp, 'copia.zip')], { encoding: 'utf8' });
  if (py.status === 0) assert.equal(py.stdout.trim(), 'fotos/at-ana.png,informe oficial.pdf,meet.json,vacío.txt', 'zipfile de Python lo abre y valida los CRC');
  else console.log('zip: Python no disponible, se omite la comprobación con zipfile');
} finally { rmSync(tmp, { recursive: true, force: true }); }
assert.throws(() => trozosZip([{ nombre: '..', datos: new Uint8Array(1) }]), /nombre/);
console.log('zip: ok');
