/* ============================================================
   OPENMEETS — Maquetación del informe oficial en PDF (A4 horizontal, vectorial)
   Recibe lo que calcula `informe-oficial.js` y lo dibuja con `pdf.js`: portada, cifras, países, mejores, rankings con barras,
   los más pesados, campeones, récords y podios, con las tablas paginadas solas (de 8 a 300 atletas) y pie con número de página.
   Marca: azul noche, azul acero y hielo; titulares en cursiva serif (Times-Italic, el PDF no incrusta fuentes) y sans para los datos.
   ============================================================ */

import { crearPdf, ancho, partir } from './pdf.js';
import { calcularInforme, modalidadDe } from './informe-oficial.js';
import { NOMBRE_LEV_REC } from './records.js';

const C = { noche: '#0A0E13', noche2: '#0F1722', acero: '#8FB4E3', aceroOsc: '#1F3A5F', hielo: '#C9DAF0', fondo: '#F4F7FB', blanco: '#FFFFFF', texto: '#0F1722', suave: '#5B6B80', linea: '#DCE5F0', fila: '#E9EFF7', oro: '#C9A227', plata: '#8E9AA8', bronce: '#A8692E', acento: '#4F86C6' };
const W = 841.89, H = 595.28, M = 48, TOP = 124, BASE = H - 62;
const NIVELES = { mundial: 'Récords mundiales batidos', ibero: 'Récords iberoamericanos batidos', regional: 'Récords regionales batidos', otro: 'Otros récords batidos', nacional: 'Récords nacionales batidos' };

const sinT = (s, p) => String(s).replace(/\{(\w+)\}/g, (_, k) => p?.[k] ?? '');
const fmt = n => new Intl.NumberFormat('es', { maximumFractionDigits: 2 }).format(Math.round(Number(n) * 100) / 100);
const kg = n => `${fmt(n)} kg`;
const pts = n => new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const mes = (d, o) => new Intl.DateTimeFormat('es', { timeZone: 'UTC', ...o }).format(d);
function fechas(a, b) {
  const d1 = Date.parse(a), d2 = Date.parse(b || a);
  if (!Number.isFinite(d1)) return '';
  const x = new Date(d1), y = new Date(Number.isFinite(d2) ? d2 : d1);
  if (+x === +y) return mes(x, { day: 'numeric', month: 'long', year: 'numeric' });
  if (x.getUTCFullYear() === y.getUTCFullYear() && x.getUTCMonth() === y.getUTCMonth()) return `${x.getUTCDate()} – ${mes(y, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  return `${mes(x, { day: 'numeric', month: 'long' })} – ${mes(y, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

/** Documento PDF del informe, listo para `bytes()`. `ext`: { records, inscripciones }; `opciones.t`: traductor (texto, params). */
export function maquetarInforme(meet, ext = {}, { t = sinT, fecha = new Date() } = {}) {
  const T = (s, p) => sinT(t(s, p), p);
  const d = calcularInforme(meet, ext), m = d.meta, ci = d.cifras;
  const lugar = [m.sede, m.ciudad, m.pais].filter(Boolean).join(' · ');
  const pie = [m.federacion, m.nombre, m.ciudad].filter(Boolean).join(' · ');
  const doc = crearPdf({ titulo: `${m.nombre} — ${T('Resultados oficiales')}`, autor: m.organizador || m.federacion || 'OpenMeets', asunto: pie, fecha });
  const toc = []; // [{ titulo, pagina }]
  const conPie = [];

  /* ---------- piezas ---------- */
  const nueva = (titulo, sub, seccion) => {
    const p = doc.pagina();
    p.rect(0, 0, W, H, { relleno: C.fondo });
    p.rect(M, 40, 34, 4, { relleno: C.acento, radio: 2 });
    p.texto(titulo, M, 80, { f: 'TI', size: 32, color: C.noche2, max: W - 2 * M });
    if (sub) p.texto(sub, M, 102, { size: 10.5, color: C.suave, max: W - 2 * M });
    conPie.push(p);
    if (seccion) toc.push({ titulo: seccion, pagina: doc.paginas.length });
    return p;
  };
  const tarjeta = (p, x, y, w, h, { fondo = C.blanco, borde = C.linea } = {}) => p.rect(x, y, w, h, { relleno: fondo, borde, grosor: 0.8, radio: 10 });
  const rotulo = (p, s, x, y, o = {}) => p.texto(String(s).toUpperCase(), x, y, { f: 'HB', size: 7.5, color: C.suave, espacio: 1.1, ...o });
  const medalla = (p, cx, cy, r, color, n) => { p.circulo(cx, cy, r, { relleno: color }); p.texto(String(n), cx, cy + r * 0.36, { f: 'HB', size: r * 1.05, color: C.blanco, align: 'center' }); };
  /** Reparte filas con alto propio en páginas: [[fila…]…]. */
  const paginar = (filas, alto, disponible) => {
    const out = [[]]; let usado = 0;
    for (const f of filas) { const h = alto(f); if (usado + h > disponible && out[out.length - 1].length) { out.push([]); usado = 0; } out[out.length - 1].push(f); usado += h; }
    return out;
  };
  const textoCelda = c => (c && typeof c === 'object' ? c.t : c) ?? '';

  /**
   * Tabla paginada. cols: [{ h, w (fracción), align, b (negrita), fill (color de la cabecera), color }]; filas: [[celda]]; una celda es texto u { t, c (color) }.
   * Cada página lleva «Parte i de N» en el subtítulo.
   */
  function tabla({ titulo, sub, seccion, cols, filas, nota, vacio }) {
    const total = W - 2 * M, ws = cols.map(c => c.w * total);
    const lineas = (f, i) => Math.min(2, Math.max(1, ...f.map((c, j) => partir(textoCelda(c), cols[j].b ? 'HB' : 'H', 9.5, ws[j] - 16).length)));
    const alto = f => (lineas(f) > 1 ? 32 : 21);
    const paginas = paginar(filas, alto, BASE - TOP - 28 - (nota ? 18 : 0));
    paginas.forEach((grupo, pi) => {
      const subP = paginas.length > 1 ? [sub, T('Parte {i} de {n}', { i: pi + 1, n: paginas.length })].filter(Boolean).join(' · ') : sub;
      const p = nueva(titulo, subP, pi === 0 ? seccion : null);
      let x = M;
      cols.forEach((c, j) => { p.rect(x, TOP, ws[j], 26, { relleno: c.fill || C.noche2 }); p.texto(c.h, c.align === 'right' ? x + ws[j] - 8 : x + 8, TOP + 17, { f: 'HB', size: 9, color: C.blanco, align: c.align || 'left', max: ws[j] - 16 }); x += ws[j]; });
      let y = TOP + 26;
      grupo.forEach((f, i) => {
        const h = alto(f);
        p.rect(M, y, total, h, { relleno: i % 2 ? C.fila : C.blanco });
        let cx = M;
        f.forEach((c, j) => {
          const f2 = cols[j].b ? 'HB' : 'H', color = (c && c.c) || cols[j].color || C.texto, ls = partir(textoCelda(c), f2, 9.5, ws[j] - 16).slice(0, 2);
          if (ls.length === 2 && partir(textoCelda(c), f2, 9.5, ws[j] - 16).length > 2) ls[1] = `${ls[1]}…`;
          ls.forEach((l, k) => p.texto(l, cols[j].align === 'right' ? cx + ws[j] - 8 : cx + 8, y + (h > 21 ? 14 : 14.5) + k * 11, { f: f2, size: 9.5, color, align: cols[j].align || 'left', max: ws[j] - 12 }));
          cx += ws[j];
        });
        y += h;
      });
      if (nota) p.texto(nota, M, y + 16, { size: 8.5, color: C.suave, max: total });
    });
    if (!filas.length && vacio) nueva(titulo, sub, seccion).texto(vacio, M, TOP + 20, { size: 11, color: C.suave });
  }

  /* ---------- portada ---------- */
  {
    const p = doc.pagina();
    p.rect(0, 0, W, H, { relleno: C.noche });
    for (let i = 0; i < 6; i++) p.circulo(W - 150, 190, 70 + i * 52, { borde: i % 2 ? '#14233A' : '#1B3150', grosor: 1.1 });
    p.circulo(W - 150, 190, 54, { relleno: C.aceroOsc });
    p.circulo(W - 150, 190, 28, { relleno: C.acero });
    p.rect(0, 0, 14, H, { relleno: C.acero });
    p.texto(T('RESULTADOS OFICIALES'), 64, 150, { f: 'HB', size: 11, color: C.acero, espacio: 3 });
    const tit = partir(m.nombre || T('Meet de powerlifting'), 'TI', 54, W - 330).slice(0, 4);
    const sz = tit.length > 3 ? 40 : tit.length > 2 ? 46 : 54;
    tit.forEach((l, i) => p.texto(l, 62, 214 + i * (sz + 6), { f: 'TI', size: sz, color: C.hielo, max: W - 300 }));
    let y = 214 + tit.length * (sz + 6) + 14;
    p.rect(64, y - 8, 60, 3, { relleno: C.acero, radio: 1.5 });
    for (const l of [m.federacion, lugar, fechas(m.fecha, m.fechaFin)].filter(Boolean)) { p.texto(l, 64, (y += 26), { size: 14, color: C.blanco, max: W - 330 }); }
    p.texto([T('Puntaje: fórmula {f}', { f: m.formula }), T('Fuente: OpenMeets')].join(' · '), 64, H - 48, { size: 9.5, color: '#7F93AD' });
  }
  const pTOC = nueva(T('Contenido'), '', null); // se llena al final, con los números de página
  conPie.pop();

  /* ---------- el torneo en números ---------- */
  {
    const p = nueva(T('El torneo en números'), T('{a} inscripciones, {b} atletas en tarima y {c} días de competencia', { a: ci.inscritos, b: ci.atletas, c: ci.dias }), T('El torneo en números'));
    const cifras = [[ci.inscritos, 'Inscripciones'], [ci.atletas, 'Atletas en tarima'], ci.paises ? [ci.paises, 'Países'] : [ci.dias, 'Días de competencia'], [ci.entradas, 'Entradas'], [ci.categorias, 'Categorías'], [d.nRecords, 'Récords batidos'], [ci.retirados, 'Retirados o no presentados'], [ci.sinTotal, 'Sin total']];
    const cw = (W - 2 * M - 3 * 18) / 4, ch = 150;
    cifras.forEach(([v, et], i) => {
      const x = M + (i % 4) * (cw + 18), y = TOP + 10 + Math.floor(i / 4) * (ch + 18);
      tarjeta(p, x, y, cw, ch, i === 1 ? { fondo: C.noche2, borde: C.noche2 } : {});
      p.texto(fmt(v), x + 20, y + 82, { f: 'TI', size: 54, color: i === 1 ? C.hielo : C.noche2 });
      partir(T(et).toUpperCase(), 'HB', 7.5, cw - 60).forEach((l, k) => rotulo(p, l, x + 20, y + 118 + k * 11, { color: i === 1 ? C.acero : C.suave }));
      p.rect(x + 20, y + 22, 22, 3, { relleno: i === 1 ? C.acero : C.acento, radio: 1.5 });
    });
  }

  /* ---------- atletas por país ---------- */
  if (d.paises.lista.length) {
    const lista = d.paises.lista.filter(x => x !== d.paises.anfitrion);
    const sub = T('{a} de {b} atletas inscritos compitieron (pesaron y subieron a la tarima) · {n} países', { a: ci.atletas, b: d.paises.inscritos, n: ci.paises });
    const cw = (W - 2 * M - 5 * 12) / 6, chh = 82;
    const paginas = [];
    let i = 0;
    for (let pi = 0; i < lista.length || pi === 0; pi++) { const cap = pi === 0 && d.paises.anfitrion ? 12 : 24; paginas.push(lista.slice(i, i + cap)); i += cap; }
    paginas.forEach((grupo, pi) => {
      const p = nueva(T('Atletas por país'), paginas.length > 1 ? `${sub} · ${T('Parte {i} de {n}', { i: pi + 1, n: paginas.length })}` : sub, pi === 0 ? T('Atletas por país') : null);
      let y0 = TOP;
      if (pi === 0 && d.paises.anfitrion) {
        const a = d.paises.anfitrion, w = W - 2 * M;
        tarjeta(p, M, y0, w, 92, { fondo: C.noche2, borde: C.noche2 });
        p.texto(fmt(a.compitieron), M + 28, y0 + 64, { f: 'TI', size: 56, color: C.hielo });
        rotulo(p, T('País anfitrión'), M + 150, y0 + 34, { color: C.acero });
        p.texto(a.pais, M + 150, y0 + 62, { f: 'HB', size: 20, color: C.blanco, max: w - 190 });
        p.texto(T('de {n} inscritos', { n: a.inscritos }), M + 150, y0 + 80, { size: 10, color: C.hielo });
        y0 += 110;
      }
      grupo.forEach((a, k) => {
        const x = M + (k % 6) * (cw + 12), y = y0 + Math.floor(k / 6) * (chh + 12);
        tarjeta(p, x, y, cw, chh);
        p.texto(fmt(a.compitieron), x + 14, y + 40, { f: 'TI', size: 32, color: C.noche2 });
        p.texto(a.pais, x + 14, y + 58, { f: 'HB', size: 9, color: C.texto, max: cw - 24 });
        p.texto(T('de {n} inscritos', { n: a.inscritos }), x + 14, y + 71, { size: 8, color: C.suave, max: cw - 24 });
      });
    });
  }

  /* ---------- mejores levantadores ---------- */
  const dato = x => [`${kg(x.a.peso ?? x.a.bw ?? 0)} ${T('de peso corporal')}`, x.a.division || 'Open', x.a.clase ? `${String(x.a.clase).replace(/^-/, '−')} kg` : ''].filter(Boolean);
  if (d.mejores.length) {
    const p = nueva(T('Mejores levantadores del torneo'), T('Mayor puntaje {f} en powerlifting, por sexo y modalidad', { f: m.formula }), T('Mejores levantadores'));
    d.mejores.slice(0, 4).forEach((x, i) => {
      const cw = (W - 2 * M - 18) / 2, ch = 190, X = M + (i % 2) * (cw + 18), Y = TOP + 6 + Math.floor(i / 2) * (ch + 16);
      tarjeta(p, X, Y, cw, ch);
      medalla(p, X + 34, Y + 36, 18, C.oro, 1);
      rotulo(p, x.titulo, X + 64, Y + 31, { color: C.acento });
      p.texto(x.a.nombre, X + 64, Y + 54, { f: 'HB', size: 17, color: C.texto, max: cw - 90 });
      p.texto(x.a.club || '', X + 64, Y + 70, { size: 9.5, color: C.suave, max: cw - 90 });
      p.texto(pts(x.valor), X + 26, Y + 132, { f: 'TI', size: 58, color: C.noche2 });
      p.texto(`${m.formula} · ${kg(x.total)} ${T('de total')}`, X + 30 + ancho(pts(x.valor), 'TI', 58) + 6, Y + 132, { size: 10.5, color: C.suave, max: cw - 60 - ancho(pts(x.valor), 'TI', 58) });
      p.texto(dato(x).join(' · '), X + 26, Y + 162, { size: 10, color: C.suave, max: cw - 50 });
    });
  }

  /* ---------- top 10 por fórmula ---------- */
  d.rankings.forEach((r, ri) => {
    const p = nueva(`Top 10 ${m.formula} · ${r.titulo}`, T('Ranking absoluto de {n} atletas de powerlifting, cada uno una sola vez · {f}{c}', { n: r.n, f: m.formula, c: ' ' + T('sin coeficiente de edad') }), ri === 0 ? T('Top 10 por fórmula') : null);
    const max = r.lista[0].valor, x0 = M + 188, bw = 310, rh = 34;
    r.lista.forEach((x, i) => {
      const y = TOP + 8 + i * rh;
      p.texto(x.a.nombre, x0 - 12, y + 19, { size: 10, color: C.texto, align: 'right', max: 176 });
      p.rect(x0, y + 5, Math.max(6, bw * x.valor / max), 20, { relleno: i === 0 ? C.acento : C.aceroOsc, radio: 4 });
      p.texto(pts(x.valor), x0 + Math.max(6, bw * x.valor / max) + 8, y + 19.5, { f: 'HB', size: 10.5, color: C.texto });
    });
    const cx = M + 566, cw = W - M - cx, cy = TOP + 6;
    tarjeta(p, cx, cy, cw, 300);
    rotulo(p, T('Líder'), cx + 20, cy + 30, { color: C.acento });
    p.texto(r.lider.a.nombre, cx + 20, cy + 56, { f: 'HB', size: 15, color: C.texto, max: cw - 36 });
    p.texto(fmt(r.lider.total), cx + 20, cy + 128, { f: 'TI', size: 62, color: C.noche2 });
    p.texto(T('kg de total'), cx + 22, cy + 150, { size: 10, color: C.suave });
    partir(dato(r.lider).join(' · '), 'H', 9.5, cw - 40).forEach((l, i) => p.texto(l, cx + 20, cy + 182 + i * 13, { size: 9.5, color: C.suave }));
    if (r.ventaja !== null) partir(T('Ventaja sobre el 2.º: {v} puntos', { v: pts(r.ventaja) }), 'HB', 9.5, cw - 40).forEach((l, i) => p.texto(l, cx + 20, cy + 238 + i * 13, { f: 'HB', size: 9.5, color: C.texto }));
  });

  /* ---------- los levantamientos más pesados ---------- */
  if (d.pesados.length) {
    const p = nueva(T('Los levantamientos más pesados'), T('Mejor levantamiento válido del torneo en cada movimiento'), T('Levantamientos más pesados'));
    const cw = (W - 2 * M - 24) / 2, ch = 84;
    d.pesados.slice(0, 2).forEach((s, ci2) => {
      const X = M + ci2 * (cw + 24);
      rotulo(p, s.sexo === 'F' ? T('Mujeres') : T('Hombres'), X, TOP + 6, { color: C.acento, size: 9 });
      [['S', 'Sentadilla'], ['B', 'Press banca'], ['D', 'Peso muerto'], ['total', 'Total']].forEach(([k, et], i) => {
        const x = s[k], Y = TOP + 18 + i * (ch + 10);
        tarjeta(p, X, Y, cw, ch, k === 'total' ? { fondo: C.noche2, borde: C.noche2 } : {});
        rotulo(p, T(et), X + 20, Y + 28, { color: k === 'total' ? C.acero : C.suave });
        if (!x) { p.texto('—', X + 20, Y + 62, { f: 'TI', size: 34, color: C.suave }); return; }
        p.texto(kg(x.kg), X + 20, Y + 66, { f: 'TI', size: 38, color: k === 'total' ? C.hielo : C.noche2 });
        p.texto(x.a.nombre, X + 190, Y + 38, { f: 'HB', size: 12, color: k === 'total' ? C.blanco : C.texto, max: cw - 205 });
        p.texto(`${kg(x.a.peso ?? 0)} · ${modalidadDe(x.a, m.federacion)}`, X + 190, Y + 56, { size: 9.5, color: k === 'total' ? C.hielo : C.suave, max: cw - 205 });
      });
    });
  }

  /* ---------- campeones absolutos ---------- */
  d.campeones.forEach((c, i) => {
    const sub = T('Powerlifting, puntos {f} por grupo de edad y modalidad', { f: m.formula }) + (m.masterCoef ? ' · ' + T('Masters: puntos × coeficiente de edad (McCulloch)') : '');
    tabla({
      titulo: `${T('Campeones absolutos')} · ${c.sexo === 'F' ? T('Mujeres') : T('Hombres')}`, sub, seccion: i === 0 ? T('Campeones absolutos') : null,
      cols: [{ h: T('Absoluto'), w: 0.19, b: true }, { h: T('1.º Campeón'), w: 0.27, b: true, fill: C.oro }, { h: T('2.º'), w: 0.27, fill: C.plata }, { h: T('3.º'), w: 0.27, fill: C.bronce }],
      filas: c.grupos.map(g => [g.titulo, ...[0, 1, 2].map(k => (g.top[k] ? `${g.top[k].a.nombre} · ${pts(g.top[k].valor)}` : '—'))]),
    });
  });

  /* ---------- récords batidos ---------- */
  d.records.forEach((g, i) => {
    tabla({
      titulo: g.nivel === 'otro' && g.extra ? `${T('Récords')} ${g.extra}` : T(NIVELES[g.nivel] || NIVELES.otro), sub: T('Marca nueva y el récord al que superó'), seccion: i === 0 ? T('Récords batidos') : null,
      nota: d.hayPendientes ? `* ${T('Pendiente de homologar.')} ${T('Los récords quedan sujetos a la homologación de {f}.', { f: m.federacion || T('la federación') })}` : '',
      cols: [{ h: T('Atleta'), w: 0.22, b: true }, { h: T('País'), w: 0.12 }, { h: T('Categoría'), w: 0.34 }, { h: T('Récord'), w: 0.32 }],
      filas: g.filas.map(r => [r.atleta, r.pais || '—', r.categoria, `${T(NOMBRE_LEV_REC[r.lev] || r.lev)} ${kg(r.kg)}${r.previo ? ` · ${T('anterior')} ${kg(r.previo)}` : ''}${r.homologado ? '' : ' *'}`]),
    });
  });

  /* ---------- podios por categoría ---------- */
  d.podios.forEach((s, i) => {
    const nom = a => (a ? `${a.a.nombre} · ${kg(a.kg)}` : '—');
    tabla({
      titulo: `${T('Podios')} · ${s.titulo}`, sub: '', seccion: i === 0 ? T('Podios por categoría') : null,
      cols: [{ h: T('División'), w: 0.15, b: true }, { h: T('Peso'), w: 0.09 }, { h: T('1.º Oro'), w: 0.26, b: true, fill: C.oro }, { h: T('2.º Plata'), w: 0.25, fill: C.plata }, { h: T('3.º Bronce'), w: 0.25, fill: C.bronce }],
      filas: s.filas.map(f => [f.division, f.clase, nom(f.oro), nom(f.plata), nom(f.bronce)]),
    });
  });

  /* ---------- gracias ---------- */
  {
    const p = doc.pagina();
    p.rect(0, 0, W, H, { relleno: C.noche });
    for (let i = 0; i < 5; i++) p.circulo(W - 90, H - 60, 60 + i * 50, { borde: i % 2 ? '#14233A' : '#1B3150', grosor: 1.1 });
    p.rect(0, 0, 14, H, { relleno: C.acero });
    toc.push({ titulo: T('Gracias'), pagina: doc.paginas.length });
    p.texto(T('GRACIAS POR SER PARTE'), 64, 190, { f: 'HB', size: 11, color: C.acero, espacio: 3 });
    partir(T('¡Felicitaciones a todos los atletas!'), 'TI', 48, W - 300).forEach((l, i) => p.texto(l, 62, 252 + i * 54, { f: 'TI', size: 48, color: C.hielo }));
    p.texto(pie, 64, 372, { size: 12, color: C.blanco, max: W - 200 });
    p.texto([T('{n} inscripciones', { n: ci.inscritos }), T('{n} atletas', { n: ci.atletas }), ci.paises ? T('{n} países', { n: ci.paises }) : '', T('{n} días de competencia', { n: ci.dias })].filter(Boolean).join(' · '), 64, 394, { size: 11, color: C.hielo, max: W - 200 });
  }

  /* ---------- contenido y pies ---------- */
  {
    pTOC.texto(T('Qué hay en este informe'), M, 102, { size: 10.5, color: C.suave });
    toc.forEach((e, i) => {
      const y = TOP + 18 + i * 30;
      pTOC.texto(e.titulo, M, y, { f: 'TI', size: 20, color: C.noche2, max: 420 });
      const w = ancho(e.titulo, 'TI', 20);
      pTOC.linea(M + Math.min(w, 420) + 10, y - 3, W - M - 40, y - 3, { color: C.linea, grosor: 0.8 });
      pTOC.texto(String(e.pagina), W - M, y, { f: 'HB', size: 12, color: C.acento, align: 'right' });
    });
    conPie.push(pTOC);
    const orden = new Map(doc.paginas.map((p, i) => [p, i + 1]));
    for (const p of conPie) {
      p.linea(M, H - 44, W - M, H - 44, { color: C.linea, grosor: 0.8 });
      p.texto(pie, M, H - 26, { size: 8.5, color: C.suave, max: W - 2 * M - 40 });
      p.texto(String(orden.get(p)), W - M, H - 26, { f: 'HB', size: 9, color: C.noche2, align: 'right' });
    }
  }
  return doc;
}

/** El informe en bytes PDF. */
export const informePdf = async (meet, ext, opciones) => maquetarInforme(meet, ext, opciones).bytes({ comprimir: opciones?.comprimir !== false });
