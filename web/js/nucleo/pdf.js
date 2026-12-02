/* ============================================================
   OPENMEETS — Generador de PDF vectorial propio (sin dependencias; navegador y Node)
   Páginas de cualquier tamaño, texto con las fuentes estándar del PDF (Helvetica, Helvetica-Bold y Times-Italic, en WinAnsi:
   salen bien tildes, ñ y comillas), rectángulos (con esquinas redondeadas), círculos, líneas y compresión Flate si hay CompressionStream.
   Coordenadas con el origen ARRIBA a la izquierda (y crece hacia abajo), en puntos (1 pt = 1/72 in).
   shortcut: sin fuentes incrustadas; lo que WinAnsi no tiene (cirílico, chino…) sale como «?», se cambia a TrueType incrustado si hace falta.
   ============================================================ */

/** Anchos (1/1000 em) de los códigos 32..255 de WinAnsi (cp1252), de los AFM oficiales de Adobe. */
const ANCHOS = {
  H: '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500',
  HB: '278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556',
  TI: '250,333,420,500,500,833,778,214,333,333,500,675,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,675,675,675,500,920,611,611,667,722,611,611,722,722,333,444,667,556,833,667,722,611,722,611,500,556,722,611,833,611,556,556,389,278,389,422,500,333,500,500,444,500,444,278,500,500,278,278,444,278,722,500,500,500,500,389,389,278,500,444,667,444,444,389,400,275,400,541,761,500,0,333,500,556,889,500,500,333,1000,500,333,944,0,556,0,0,333,333,556,556,350,500,889,333,980,389,333,667,0,389,556,250,389,500,500,500,500,275,500,333,760,276,500,675,333,760,333,400,675,300,300,333,500,523,250,333,300,310,500,750,750,750,500,611,611,611,611,611,611,889,667,611,611,611,611,333,333,333,333,722,667,722,722,722,722,722,675,722,722,722,722,722,556,611,500,500,500,500,500,500,500,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,675,500,500,500,500,500,444,500,444',
};
const FUENTES = { H: ['Helvetica', ANCHOS.H.split(',').map(Number)], HB: ['Helvetica-Bold', ANCHOS.HB.split(',').map(Number)], TI: ['Times-Italic', ANCHOS.TI.split(',').map(Number)] };

const ESPECIAL = { 0x20AC: 128, 0x201A: 130, 0x0192: 131, 0x201E: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x02C6: 136, 0x2030: 137, 0x0160: 138, 0x2039: 139, 0x0152: 140, 0x017D: 142, 0x2018: 145, 0x2019: 146, 0x201C: 147, 0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x02DC: 152, 0x2122: 153, 0x0161: 154, 0x203A: 155, 0x0153: 156, 0x017E: 158, 0x0178: 159 };

/** Código WinAnsi de un carácter (null si no existe). */
const codigoDe = cp => (cp >= 32 && cp < 127) || (cp >= 160 && cp < 256) ? cp : ESPECIAL[cp] ?? (cp === 0x2212 ? 45 : null);
/** Texto → bytes WinAnsi. Lo que no existe pierde su tilde (ő → o) y, si aun así no cabe, sale «?». */
export function codificar(s) {
  const out = [];
  for (const ch of String(s ?? '')) {
    let c = codigoDe(ch.codePointAt(0));
    if (c === null) { const base = ch.normalize('NFD')[0]; c = codigoDe(base.codePointAt(0)) ?? (ch.codePointAt(0) < 32 || /\s/.test(ch) ? 32 : 63); }
    out.push(c);
  }
  return out;
}
/** Ancho en puntos de un texto con una fuente ('H' | 'HB' | 'TI') y tamaño. */
export const ancho = (s, f, size) => codificar(s).reduce((t, c) => t + FUENTES[f][1][c - 32], 0) * size / 1000;

/** Texto entre paréntesis del PDF, solo ASCII: lo que no lo es va en octal. */
const literal = bytes => `(${bytes.map(c => (c === 40 || c === 41 || c === 92 ? `\\${String.fromCharCode(c)}` : c < 32 || c > 126 ? `\\${c.toString(8).padStart(3, '0')}` : String.fromCharCode(c))).join('')})`;

const n2 = v => (Math.round(v * 100) / 100).toString();
/** '#RRGGBB' | '#RGB' | [r,g,b] (0..1) → 'r g b'. */
function rgb(c) {
  if (Array.isArray(c)) return c.map(n2).join(' ');
  let h = String(c).replace('#', '');
  if (h.length === 3) h = [...h].map(x => x + x).join('');
  const v = parseInt(h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(x => n2(x / 255)).join(' ');
}

class Pagina {
  constructor(w, h) { this.w = w; this.h = h; this.ops = []; this.usa = new Set(); }
  /** Rectángulo. opciones: relleno, borde, grosor, radio (esquinas redondeadas). */
  rect(x, y, w, h, { relleno, borde, grosor = 1, radio = 0 } = {}) {
    if (!relleno && !borde) return this;
    const Y = this.h - y - h, o = this.ops;
    if (relleno) o.push(`${rgb(relleno)} rg`);
    if (borde) o.push(`${rgb(borde)} RG ${n2(grosor)} w`);
    const r = Math.min(radio, w / 2, h / 2);
    if (r > 0) {
      const k = r * 0.5523, X = x + w, T = Y + h;
      o.push(`${n2(x + r)} ${n2(Y)} m ${n2(X - r)} ${n2(Y)} l ${n2(X - r + k)} ${n2(Y)} ${n2(X)} ${n2(Y + r - k)} ${n2(X)} ${n2(Y + r)} c ${n2(X)} ${n2(T - r)} l ${n2(X)} ${n2(T - r + k)} ${n2(X - r + k)} ${n2(T)} ${n2(X - r)} ${n2(T)} c ${n2(x + r)} ${n2(T)} l ${n2(x + r - k)} ${n2(T)} ${n2(x)} ${n2(T - r + k)} ${n2(x)} ${n2(T - r)} c ${n2(x)} ${n2(Y + r)} l ${n2(x)} ${n2(Y + r - k)} ${n2(x + r - k)} ${n2(Y)} ${n2(x + r)} ${n2(Y)} c h`);
    } else o.push(`${n2(x)} ${n2(Y)} ${n2(w)} ${n2(h)} re`);
    o.push(relleno && borde ? 'B' : relleno ? 'f' : 'S');
    return this;
  }
  circulo(cx, cy, r, { relleno, borde, grosor = 1 } = {}) {
    if (!relleno && !borde) return this;
    const Y = this.h - cy, k = r * 0.5523, o = this.ops;
    if (relleno) o.push(`${rgb(relleno)} rg`);
    if (borde) o.push(`${rgb(borde)} RG ${n2(grosor)} w`);
    o.push(`${n2(cx + r)} ${n2(Y)} m ${n2(cx + r)} ${n2(Y + k)} ${n2(cx + k)} ${n2(Y + r)} ${n2(cx)} ${n2(Y + r)} c ${n2(cx - k)} ${n2(Y + r)} ${n2(cx - r)} ${n2(Y + k)} ${n2(cx - r)} ${n2(Y)} c ${n2(cx - r)} ${n2(Y - k)} ${n2(cx - k)} ${n2(Y - r)} ${n2(cx)} ${n2(Y - r)} c ${n2(cx + k)} ${n2(Y - r)} ${n2(cx + r)} ${n2(Y - k)} ${n2(cx + r)} ${n2(Y)} c h ${relleno && borde ? 'B' : relleno ? 'f' : 'S'}`);
    return this;
  }
  linea(x1, y1, x2, y2, { color = '#000', grosor = 1 } = {}) {
    this.ops.push(`${rgb(color)} RG ${n2(grosor)} w ${n2(x1)} ${n2(this.h - y1)} m ${n2(x2)} ${n2(this.h - y2)} l S`);
    return this;
  }
  /**
   * Texto con la línea base en `y`. opciones: f ('H' | 'HB' | 'TI'), size, color, align ('left' | 'center' | 'right'), max (ancho máximo: recorta con «…»),
   * espacio (separación extra entre letras, para rótulos en mayúsculas). Devuelve el ancho dibujado.
   */
  texto(s, x, y, { f = 'H', size = 10, color = '#000', align = 'left', max = 0, espacio = 0 } = {}) {
    let txt = String(s ?? '');
    if (!txt) return 0;
    const med = t => ancho(t, f, size) + espacio * [...t].length;
    if (max > 0 && med(txt) > max) { while (txt.length > 1 && med(`${txt}…`) > max) txt = txt.slice(0, -1); txt = `${txt.trimEnd()}…`; }
    const w = med(txt), X = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    this.usa.add(f);
    this.ops.push(`BT ${rgb(color)} rg /${f} ${n2(size)} Tf ${n2(espacio)} Tc ${n2(X)} ${n2(this.h - y)} Td ${literal(codificar(txt))} Tj ET`);
    return w;
  }
}

/** Parte un texto en líneas de como mucho `max` puntos (por palabras; una palabra más larga se corta). */
export function partir(s, f, size, max) {
  const lineas = []; let linea = '';
  for (const pal of String(s ?? '').split(/\s+/).filter(Boolean)) {
    const prueba = linea ? `${linea} ${pal}` : pal;
    if (ancho(prueba, f, size) <= max) { linea = prueba; continue; }
    if (linea) lineas.push(linea);
    linea = pal;
  }
  if (linea) lineas.push(linea);
  return lineas;
}

const enc = new TextEncoder();
const unir = trozos => { const u = new Uint8Array(trozos.reduce((s, t) => s + t.length, 0)); let o = 0; for (const t of trozos) { u.set(t, o); o += t.length; } return u; };
async function deflar(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate'), w = cs.writable.getWriter();
    w.write(u8); w.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
  } catch { return null; }
}
const hexUtf16 = s => `<FEFF${[...String(s ?? '')].map(c => { const p = c.codePointAt(0); return p > 0xffff ? [0xd800 + ((p - 0x10000) >> 10), 0xdc00 + ((p - 0x10000) & 0x3ff)] : [p]; }).flat().map(u => u.toString(16).padStart(4, '0')).join('')}>`;

/** Documento nuevo. `bytes()` devuelve el PDF completo (Uint8Array). */
export function crearPdf({ titulo = '', autor = '', asunto = '', creador = 'OpenMeets', ancho: W = 841.89, alto: H = 595.28, fecha = new Date() } = {}) {
  const paginas = [];
  return {
    paginas,
    pagina(w = W, h = H) { const p = new Pagina(w, h); paginas.push(p); return p; },
    async bytes({ comprimir = true } = {}) {
      const objs = []; // objs[i] = trozos del objeto i + 1
      const fuentes = Object.keys(FUENTES), nPag = paginas.length;
      // 1 catálogo · 2 páginas · 3 info · 4.. fuentes · luego (página, contenido) por página
      const idFuente = Object.fromEntries(fuentes.map((f, i) => [f, 4 + i]));
      const primera = 4 + fuentes.length;
      objs[0] = [enc.encode('<< /Type /Catalog /Pages 2 0 R /PageMode /UseNone >>')];
      objs[1] = [enc.encode(`<< /Type /Pages /Count ${nPag} /Kids [${paginas.map((_, i) => `${primera + i * 2} 0 R`).join(' ')}] >>`)];
      const d = fecha, p2 = v => String(v).padStart(2, '0');
      objs[2] = [enc.encode(`<< /Title ${hexUtf16(titulo)} /Author ${hexUtf16(autor)} /Subject ${hexUtf16(asunto)} /Creator ${hexUtf16(creador)} /Producer (OpenMeets) /CreationDate (D:${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z) >>`)];
      fuentes.forEach((f, i) => { objs[3 + i] = [enc.encode(`<< /Type /Font /Subtype /Type1 /BaseFont /${FUENTES[f][0]} /Encoding /WinAnsiEncoding >>`)]; });
      const recursos = `<< /Font << ${fuentes.map(f => `/${f} ${idFuente[f]} 0 R`).join(' ')} >> >>`;
      for (let i = 0; i < nPag; i++) {
        const p = paginas[i], n = primera + i * 2;
        objs[n - 1] = [enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(p.w)} ${n2(p.h)}] /Resources ${recursos} /Contents ${n + 1} 0 R >>`)];
        const crudo = enc.encode(p.ops.join('\n'));
        const z = comprimir ? await deflar(crudo) : null;
        const datos = z && z.length < crudo.length ? z : crudo;
        objs[n] = [enc.encode(`<< /Length ${datos.length}${datos === z ? ' /Filter /FlateDecode' : ''} >>\nstream\n`), datos, enc.encode('\nendstream')];
      }
      const trozos = [Uint8Array.from([...enc.encode('%PDF-1.4\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10])];
      let pos = trozos[0].length;
      const offsets = [];
      objs.forEach((o, i) => {
        offsets.push(pos);
        const t = [enc.encode(`${i + 1} 0 obj\n`), ...o, enc.encode('\nendobj\n')];
        for (const x of t) { trozos.push(x); pos += x.length; }
      });
      const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
      trozos.push(enc.encode(xref));
      return unir(trozos);
    },
  };
}
