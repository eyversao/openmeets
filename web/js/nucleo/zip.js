// OpenMeets · ZIP «store» (sin compresión) mínimo y sin dependencias: basta para la copia del meet (JSON, fotos, clips, PDF; casi todo ya va comprimido).
// shortcut: sin ZIP64, así que cada archivo y el total deben ser < 4 GB y haber < 65 535 archivos; los clips (≤ 300 × 40 MB) caben de sobra en la práctica.
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();

/** CRC-32 (el de ZIP/PNG) de unos bytes. */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const nombreSeguro = n => String(n).replace(/\\/g, '/').split('/').filter(x => x && x !== '.' && x !== '..').join('/');

/**
 * Trozos de un ZIP (Uint8Array[]) con los archivos `{ nombre, datos: Uint8Array }`: pásalos a `new Blob(trozos)` sin copiar los datos.
 * Los nombres van en UTF-8 y se limpian (sin «..» ni barra inicial).
 */
export function trozosZip(archivos, ahora = new Date()) {
  if (archivos.length > 65534) throw new Error('Demasiados archivos para un ZIP simple');
  const enc = new TextEncoder();
  const hora = ((ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1)) & 0xffff;
  const dia = ((Math.max(0, ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate()) & 0xffff;
  const trozos = [], central = [];
  let pos = 0;
  const cabecera = (tam, f) => { const b = new Uint8Array(tam); f(new DataView(b.buffer)); return b; };
  for (const a of archivos) {
    const nombre = enc.encode(nombreSeguro(a.nombre));
    if (!nombre.length) throw new Error('Un archivo no tiene nombre');
    const datos = a.datos;
    if (datos.length >= 0xffffffff || pos >= 0xffffffff) throw new Error('El ZIP es demasiado grande (máximo 4 GB)');
    const crc = crc32(datos);
    const local = cabecera(30, v => { v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint16(10, hora, true); v.setUint16(12, dia, true); v.setUint32(14, crc, true); v.setUint32(18, datos.length, true); v.setUint32(22, datos.length, true); v.setUint16(26, nombre.length, true); v.setUint16(28, 0, true); });
    central.push({ nombre, crc, tam: datos.length, desde: pos });
    trozos.push(local, nombre, datos);
    pos += local.length + nombre.length + datos.length;
  }
  const inicio = pos;
  for (const c of central) {
    const h = cabecera(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x0800, true); v.setUint16(10, 0, true); v.setUint16(12, hora, true); v.setUint16(14, dia, true); v.setUint32(16, c.crc, true); v.setUint32(20, c.tam, true); v.setUint32(24, c.tam, true); v.setUint16(28, c.nombre.length, true); v.setUint32(42, c.desde, true); });
    trozos.push(h, c.nombre);
    pos += h.length + c.nombre.length;
  }
  trozos.push(cabecera(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, central.length, true); v.setUint16(10, central.length, true); v.setUint32(12, pos - inicio, true); v.setUint32(16, inicio, true); }));
  return trozos;
}

/** El ZIP entero en un solo Uint8Array (para pruebas y archivos pequeños). */
export function crearZip(archivos, ahora) {
  const trozos = trozosZip(archivos, ahora);
  const out = new Uint8Array(trozos.reduce((n, t) => n + t.length, 0));
  let p = 0; for (const t of trozos) { out.set(t, p); p += t.length; }
  return out;
}
