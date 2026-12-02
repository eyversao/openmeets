// OpenMeets · dibujo vectorial del comborack (vista frontal con algo de profundidad): dos columnas con base y travesaño, J-hook arriba y soporte de seguridad
// (bandeja en «U») a media altura. Normal = bandejas horizontales · abatido = bandeja girada junto a la columna (resaltada) · personalizado = abatida con la pestaña hacia dentro.
// SVG propio con viewBox: escala nítido de 40 a 400 px. Color solo con tokens de marca (--tinta, --tinta-2, --senal-texto) y currentColor.
import { el } from '../util.js';

const ESTADO = { normal: ['up', 'up'], ambos: ['down', 'down'], izq: ['down', 'up'], der: ['up', 'down'], personalizado: ['in', 'in'] };
const S = 'var(--senal-texto)';
let n = 0;

// Columna izquierda (eje x=28); la derecha es su espejo.
function lado(e, p, chico) {
  const c = `url(#${p}c)`, a = `url(#${p}a)`, s = `url(#${p}s)`;
  const trazo = 'stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round"';
  const trS = `stroke="${S}" stroke-width="${chico ? 1.6 : 1.2}" vector-effect="non-scaling-stroke" stroke-linejoin="round"`;
  let o = `<path d="M12 92V86h32v6z" fill="${c}" ${trazo}/>`; // pie
  o += `<rect x="24.5" y="3" width="7" height="11" rx="1" fill="${c}" ${trazo}/><rect x="22" y="14" width="12" height="74" rx="1" fill="${c}" ${trazo}/>`; // mástil + columna
  if (!chico) for (let y = 20; y <= 80; y += 6) o += `<circle cx="28" cy="${y}" r="1.1" fill="var(--superficie)" opacity=".85"/>`;
  o += `<path d="M34 29h10v-6h-3.5v2.5H34z" fill="${a}" ${trazo}/>`; // J-hook con su pestaña
  if (e === 'up') {
    o += `<path d="M11 51h34l3 5H8z" fill="${a}" ${trazo}/><rect x="8" y="56" width="40" height="5" rx=".8" fill="${c}" ${trazo}/><path d="M8 56v-3.5M48 56v-3.5" ${trazo}/>`; // bandeja en U
    if (!chico) o += `<circle cx="28" cy="58.5" r="1.7" fill="var(--superficie)" ${trazo}/>`; // pasador
    return o;
  }
  const dentro = e === 'in', x = dentro ? 34 : 16;
  if (!chico) o += `<path d="M8 56h40" fill="none" stroke="${S}" stroke-width="1" stroke-dasharray="3 2.5" vector-effect="non-scaling-stroke" opacity=".55"/>`; // posición levantada
  o += `<path d="M${x} 50h6v32h-6z" fill="${s}" ${trS}/><circle cx="${x + 3}" cy="50" r="${chico ? 2.6 : 2.2}" fill="${S}"/>`; // soporte abatido + bisagra
  if (dentro) o += `<path d="M40 80h8v-5" fill="none" stroke="${S}" stroke-width="${chico ? 2.6 : 2.2}" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>`; // pestaña hacia dentro
  if (!chico) {
    const r = dentro ? ['M46 53Q51 65 44 74', '44 74 41.5 70.5 47 70.5'] : ['M10 53Q5 65 12 74', '12 74 14.5 70.5 9 70.5'];
    o += `<path d="${r[0]}" fill="none" ${trS} stroke-linecap="round"/><polygon points="${r[1]}" fill="${S}"/>`; // flecha de giro
  }
  return o;
}

/** imagenCombo('ambos', { tam, titulo }) — con `titulo` es una imagen con nombre; sin él es decorativa. */
export function imagenCombo(modo, { tam = 56, titulo = '' } = {}) {
  const [i, d] = ESTADO[modo] || ESTADO.normal;
  const p = `cr${++n}`, chico = tam < 60;
  const st = (id, de, a, x2, y2) => `<linearGradient id="${p}${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" style="stop-color:var(${de})"/><stop offset="1" style="stop-color:var(${a})"/></linearGradient>`;
  const defs = `<defs>${st('c', '--tinta-2', '--tinta', 1, 0)}${st('a', '--tinta-2', '--tinta-3', 0, 1)}${st('s', '--senal-texto', '--senal-texto', 1, 0).replace('offset="1" style="stop-color:var(--senal-texto)"', 'offset="1" style="stop-color:var(--senal-texto);stop-opacity:.55"')}</defs>`;
  const tit = titulo ? `<title>${String(titulo).replace(/[<&]/g, '')}</title>` : '';
  const html = `${tit}${defs}<rect x="44" y="88" width="32" height="4" rx=".8" fill="url(#${p}c)" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke"/>`
    + `<g>${lado(i, p, chico)}</g><g transform="translate(120 0) scale(-1 1)">${lado(d, p, chico)}</g>`;
  return el('svg.comborack-img', {
    viewBox: '0 0 120 100', width: tam, height: Math.round(tam * 100 / 120), html, preserveAspectRatio: 'xMidYMid meet', style: { color: 'var(--tinta)', flex: 'none' },
    role: titulo ? 'img' : null, 'aria-label': titulo || null, 'aria-hidden': titulo ? null : 'true', focusable: 'false',
  });
}
