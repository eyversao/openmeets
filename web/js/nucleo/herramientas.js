/* ============================================================
   OPENMEETS — Herramientas del organizador (puro, sin DOM): papelería imprimible, estadísticas, medallas,
   antidopaje, revisor de problemas y libras. Portado de la idea de VettaPro (papeleria.js) sin Firebase.
   ============================================================ */

import * as C from './competencia.js';
import { sesionesDe, flightsDeSesion, categoriaCorrecta, MAX_FLIGHT } from './programa.js';
import { qrTrazo } from './qr.js';
import { clasesDe, divisionesDe, perfilDe, equipoEn, equipoTxt, equipoCat } from './federaciones.js';
import { pasoRecord } from './declaraciones.js';

/* ---------- Libras ---------- */
export const LB = 2.20462262185;
export const aLibras = kg => Math.round(Number(kg) * LB * 10) / 10;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = x => String(Math.round(Number(x) * 100) / 100).replace('.', ',');
const porLote = (x, y) => (Number(x.lote) || 9999) - (Number(y.lote) || 9999) || String(x.nombre).localeCompare(String(y.nombre), 'es');
const catTxt = a => [a.division, a.sexo === 'F' ? 'F' : 'M', a.clase].filter(Boolean).join(' · ');

/** Atletas de una sesión y flight (vacío = todos), sin retirados ni no presentados, por lote. */
export const enAlcance = (meet, sesion = '', grupo = '') => C.delGrupo(meet.atletas || [], { sesion, grupo }).filter(a => !C.inactivo(a)).sort(porLote);

/* ---------- Papelería ---------- */
export const HOJAS = [
  ['checkin', 'Check-in'], ['equipo', 'Revisión de equipo'], ['pesaje', 'Orden de pesaje'], ['racks', 'Racks'],
  ['tarjetas', 'Tarjetas de intento'], ['jurado', 'Hoja del jurado'], ['premiacion', 'Premiación'],
];
const CSS = `body{font:12px/1.35 system-ui,sans-serif;color:#000;margin:0;padding:12px}h1{font-size:16px;margin:0 0 2px}h2{font-size:13px;margin:14px 0 4px}p{margin:0 0 8px;color:#444}
table{border-collapse:collapse;width:100%;margin-bottom:10px}th,td{border:1px solid #444;padding:4px 6px;text-align:left;height:20px}th{background:#eee}
.tarj{display:inline-block;vertical-align:top;width:48%;margin:0 1% 10px 0;border:1.5px solid #000;padding:6px;box-sizing:border-box;break-inside:avoid}
.tarj table{margin:4px 0}.tarj svg{width:64px;height:64px;float:right}.n{width:30px;text-align:center}
@media print{body{padding:0}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}@page{margin:10mm}}`;

function qrSvg(texto) {
  try { const { tam, d } = qrTrazo(texto, { margen: 1 }); return `<svg viewBox="0 0 ${tam} ${tam}" shape-rendering="crispEdges"><path d="${d}"/></svg>`; } catch { return ''; }
}
const tabla = (cab, filas) => `<table><thead><tr>${cab.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${filas.map(f => `<tr>${f.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const blanco = n => Array(n).fill('');

/**
 * Hoja imprimible como documento HTML completo. `t` traduce los textos; `base` es el origen para los QR.
 * opciones: { tipo, sesion, grupo, top }
 */
export function hojaHtml(meet, { tipo = 'checkin', sesion = '', grupo = '', top = 3 } = {}, t = x => x, base = '') {
  const lista = enAlcance(meet, sesion, grupo);
  const alcance = [sesion ? `${t('Sesión')} ${sesion}` : '', grupo ? `${t('Flight')} ${grupo}` : ''].filter(Boolean).join(' · ');
  const nombreHoja = t((HOJAS.find(h => h[0] === tipo) || HOJAS[0])[1]);
  let cuerpo = '';
  const porFlight = (fn) => {
    const claves = [...new Set(lista.map(a => `${a.sesion || ''}|${a.grupo || ''}`))].sort();
    return claves.map(k => { const [s, g] = k.split('|'); const l = lista.filter(a => `${a.sesion || ''}|${a.grupo || ''}` === k); return `<h2>${esc([s ? `${t('Sesión')} ${s}` : '', g ? `${t('Flight')} ${g}` : ''].filter(Boolean).join(' · ') || t('Sin flight'))}</h2>${fn(l)}`; }).join('');
  };
  if (tipo === 'checkin') cuerpo = porFlight(l => tabla([t('Nombre'), t('N.º de socio'), t('Socio vigente'), t('Documento'), t('Nacimiento'), t('Edad'), t('Responsabilidad'), t('Camiseta')], l.map(a => [a.nombre, '', '☐', '☐', a.nacimiento || '', a.nacimiento ? String(new Date().getFullYear() - Number(a.nacimiento.slice(0, 4))) : '', '☐', ''])));
  else if (tipo === 'equipo') cuerpo = porFlight(l => tabla([t('Nombre'), t('Flight'), t('Lote'), t('Observaciones'), t('Firma')], l.map(a => [a.nombre, a.grupo || '', a.lote ?? '', '', ''])));
  else if (tipo === 'pesaje') cuerpo = porFlight(l => tabla([t('Lote'), t('Nombre'), t('Categoría'), t('Plataforma'), t('Peso corporal'), t('Equipo')], l.map(a => [a.lote ?? '', a.nombre, catTxt(a), a.plataforma || '', C.pesoDe(a) ? num(C.pesoDe(a)) : '', ''])));
  else if (tipo === 'racks') cuerpo = porFlight(l => tabla([t('Nombre'), t('Rack sentadilla'), t('Sentadilla dentro/fuera'), t('Rack banca'), t('Seguros banca'), t('Bloques de pie'), t('Firma')], l.map(a => [a.nombre, a.rack?.S ?? '', '', a.rack?.B ?? '', '', '', ''])));
  else if (tipo === 'jurado') cuerpo = porFlight(l => tabla([t('Nombre'), t('Lote'), t('Peso corporal'), t('Categoría'), t('Rack S'), t('Rack B'), ...['S', 'B', 'D'].flatMap(x => [1, 2, 3].map(n => `${x}${n}`))], l.map(a => [a.nombre, a.lote ?? '', C.pesoDe(a) ? num(C.pesoDe(a)) : '', a.clase || '', a.rack?.S ?? '', a.rack?.B ?? '', ...blanco(9)])));
  else if (tipo === 'tarjetas') {
    cuerpo = lista.flatMap(a => (a.levantes || C.ORDEN_LEV).map(lev => {
      const filas = [0, 1, 2].map(n => { const i = a.intentos?.[lev]?.[n]; return [n + 1, i?.kg ? num(i.kg) : '', '', '']; });
      return `<div class="tarj">${qrSvg(`${base}/meets/${encodeURIComponent(meet.id)}/atleta/${encodeURIComponent(a.id)}`)}<b>${esc(a.nombre)}</b><br>${esc(t(C.LEVANTES[lev]))} · ${esc(catTxt(a))}<br>${esc(t('Lote'))} ${esc(a.lote ?? '')} · ${esc(t('Flight'))} ${esc(a.grupo || '')} · ${esc(t('Rack'))} ${esc(a.rack?.[lev] ?? '')}${tabla(['#', 'kg', t('Cambio'), t('Resultado')], filas)}</div>`;
    })).join('');
  } else if (tipo === 'premiacion') {
    cuerpo = C.clasificacion(lista).map(g => `<h2>${esc(g.nombre)}</h2>${tabla([t('Puesto'), t('Nombre'), t('Total'), t('Firma')], g.filas.filter(f => f.puesto && f.puesto <= top).map(f => [f.puesto, f.a.nombre, num(f.total), '']))}`).join('');
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(nombreHoja)}</title><style>${CSS}</style></head><body><h1>${esc(meet.nombre)} · ${esc(nombreHoja)}</h1><p>${esc([meet.fecha, alcance].filter(Boolean).join(' · '))}</p>${cuerpo || `<p>${esc(t('No hay atletas en esta selección.'))}</p>`}</body></html>`;
}

/* ---------- Estadísticas ---------- */
const LEV_DE_TEXTO = { sentadilla: 'S', banca: 'B', 'peso muerto': 'D' };
const PAUSA_MAX = 20 * 60000; // un hueco mayor es un descanso, no un intento lento (shortcut: fijo, subir a opción si hace falta)

/** Intentos hechos y restantes por plataforma y sesión, y ritmo medido en las decisiones de la actividad. */
export function estadisticas(meet, ahora = Date.now()) {
  const atletas = (meet.atletas || []).filter(a => !C.inactivo(a));
  const grupos = new Map();
  for (const a of atletas) {
    const k = `${a.plataforma || ''}|${a.sesion || ''}`;
    const g = grupos.get(k) || { plataforma: a.plataforma || '', sesion: a.sesion || '', hechos: 0, restantes: 0, atletas: 0 };
    g.atletas++;
    for (const lev of a.levantes || C.ORDEN_LEV) for (const i of (a.intentos?.[lev] || []).slice(0, 3)) {
      if (i.r !== null && i.r !== undefined) g.hechos++; else if (!(i.kg !== null && Number(i.kg) === 0)) g.restantes++;
    }
    grupos.set(k, g);
  }
  // Decisiones con hora: «Nombre: sentadilla 2 · 100 kg · válido» (marca en meet.actividad). Una por intento: gana la última.
  const porNombre = new Map(atletas.map(a => [a.nombre, a]));
  const vistos = new Map();
  for (const x of meet.actividad || []) {
    const m = /^(.*): (sentadilla|banca|peso muerto) (\d) · .* · (válido|nulo)$/.exec(x.texto || '');
    if (m && porNombre.has(m[1])) vistos.set(`${m[1]}|${LEV_DE_TEXTO[m[2]]}|${m[3]}`, { ts: x.ts, nombre: m[1], plataforma: porNombre.get(m[1]).plataforma || '' });
  }
  const porPlat = new Map();
  for (const e of vistos.values()) { if (!porPlat.has(e.plataforma)) porPlat.set(e.plataforma, []); porPlat.get(e.plataforma).push(e); }
  const ritmo = new Map();
  for (const [p, l] of porPlat) {
    l.sort((a, b) => a.ts - b.ts);
    const huecos = [];
    for (let i = 1; i < l.length; i++) { const d = l[i].ts - l[i - 1].ts; if (d > 0 && d <= PAUSA_MAX) huecos.push({ ms: d, nombre: l[i].nombre }); }
    const medio = huecos.length ? huecos.reduce((s, h) => s + h.ms, 0) / huecos.length : null;
    const rapido = huecos.length ? huecos.reduce((m, h) => (h.ms < m.ms ? h : m)) : null;
    const lento = huecos.length ? huecos.reduce((m, h) => (h.ms > m.ms ? h : m)) : null;
    const restantes = [...grupos.values()].filter(g => g.plataforma === p).reduce((s, g) => s + g.restantes, 0);
    ritmo.set(p, { n: huecos.length, medio, rapido, lento, fin: medio && restantes ? ahora + medio * restantes : null, primera: l[0].ts, ultima: l[l.length - 1].ts });
  }
  return { grupos: [...grupos.values()].sort((a, b) => a.plataforma.localeCompare(b.plataforma) || String(a.sesion).localeCompare(String(b.sesion), 'es', { numeric: true })), ritmo };
}

/* ---------- Medallas ---------- */
/** Medallas por categoría: oro si hay 1+ atletas, plata 2+, bronce 3+. Total por división. */
export function medallas(meet) {
  const grupos = C.clasificacion((meet.atletas || []).filter(a => !C.inactivo(a))).map(g => {
    const n = g.filas.length;
    return { nombre: g.nombre, division: g.nombre.split(' · ')[0], atletas: n, oro: n >= 1 ? 1 : 0, plata: n >= 2 ? 1 : 0, bronce: n >= 3 ? 1 : 0 };
  });
  const divisiones = {};
  for (const g of grupos) { const d = (divisiones[g.division] ||= { oro: 0, plata: 0, bronce: 0 }); d.oro += g.oro; d.plata += g.plata; d.bronce += g.bronce; }
  const total = grupos.reduce((s, g) => ({ oro: s.oro + g.oro, plata: s.plata + g.plata, bronce: s.bronce + g.bronce }), { oro: 0, plata: 0, bronce: 0 });
  return { grupos, divisiones, total };
}

/* ---------- Antidopaje ---------- */
/** Azar reproducible: la misma semilla da el mismo sorteo. */
export function azar(semilla) {
  let h = 2166136261;
  for (const c of String(semilla)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Lista sugerida: el 10 % con más DOTS y otro 10 % al azar del resto. Sin retirados ni no presentados. */
export function antidopaje(meet, semilla, pct = 0.1) {
  const elegibles = (meet.atletas || []).filter(a => !C.inactivo(a));
  const n = Math.ceil(elegibles.length * pct);
  const conDots = elegibles.map(a => ({ a, dots: C.puntos(a, 'DOTS') })).sort((x, y) => y.dots - x.dots || x.a.id.localeCompare(y.a.id));
  const top = conDots.filter(x => x.dots > 0).slice(0, n);
  const resto = conDots.filter(x => !top.includes(x)).sort((x, y) => x.a.id.localeCompare(y.a.id));
  const rnd = azar(semilla);
  for (let i = resto.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [resto[i], resto[j]] = [resto[j], resto[i]]; }
  return { top: top.map(x => ({ a: x.a, dots: x.dots })), azar: resto.slice(0, n).map(x => ({ a: x.a, dots: x.dots })), n, elegibles: elegibles.length };
}

/* ---------- Revisor de problemas ---------- */
/** Avisos del meet: [{ clave, texto, datos, tab }] (texto = plantilla en español para traducir con t(texto, datos)). */
export function problemas(meet, clasePara = (s, p, d) => C.claseDe(s, p, d, meet.federacion || 'IPF')) {
  const out = [];
  const poner = (clave, texto, datos, tab) => out.push({ clave, texto, datos, tab });
  const activos = (meet.atletas || []).filter(a => !C.inactivo(a));
  const plats = meet.plataformas?.length ? meet.plataformas : ['Tarima 1'];
  const lotes = new Map();
  for (const a of activos) {
    const n = { nombre: a.nombre };
    if (!C.pesoDe(a)) poner('sin-peso', '{nombre}: sin peso corporal', n, 'pesaje');
    else { const c = categoriaCorrecta(a, C.pesoDe(a), clasePara); if (c) poner('categoria', '{nombre}: pesa {peso} kg y su categoría inscrita es {antes}, la que corresponde es {clase}', { ...n, peso: num(C.pesoDe(a)), antes: c.antes, clase: c.clase }, 'pesaje'); }
    const sin = (a.levantes || C.ORDEN_LEV).filter(l => !(a.intentos?.[l]?.[0]?.kg > 0) && a.intentos?.[l]?.[0]?.r === null);
    if (sin.length) poner('sin-primero', '{nombre}: sin primer intento en {levs}', { ...n, levs: sin.join(', ') }, 'atletas');
    if (!a.sesion || !a.grupo) poner('sin-flight', '{nombre}: sin sesión o flight', n, 'flights');
    if (a.plataforma && !plats.includes(a.plataforma)) poner('plataforma', '{nombre}: la plataforma «{plataforma}» no existe en el meet', { ...n, plataforma: a.plataforma }, 'atletas');
    if (a.lote > 0) { const k = `${a.plataforma}|${a.sesion}|${a.grupo}|${a.lote}`; lotes.set(k, [...(lotes.get(k) || []), a.nombre]); }
    for (const lev of a.levantes || C.ORDEN_LEV) for (let i = 1; i < 3; i++) {
      const it = a.intentos?.[lev]?.[i];
      if (it?.kg > 0 && it.kg < C.pesoMinimo(a, lev, i)) poner('baja', '{nombre}: el intento {n} de {lev} ({kg} kg) baja de lo permitido ({min} kg)', { ...n, n: i + 1, lev, kg: num(it.kg), min: num(C.pesoMinimo(a, lev, i)) }, 'mesa');
    }
  }
  for (const [k, l] of lotes) if (l.length > 1) poner('lote', 'Lote {lote} repetido en el mismo flight: {nombres}', { lote: k.split('|')[3], nombres: l.join(', ') }, 'flights');
  problemasReglamento(meet, activos, poner);
  const max = meet.maxFlight || MAX_FLIGHT;
  for (const s of sesionesDe(meet)) for (const f of flightsDeSesion(meet.atletas || [], s.id, max)) if (f.llenos) poner('flight-lleno', 'Sesión {sesion}, flight {flight}: {n} atletas, más que el máximo de {max}', { sesion: s.id, flight: f.flight || '—', n: f.atletas.length, max }, 'flights');
  return out;
}

/* ---------- Reglas de la IPF y la WRPF ---------- */
const FEDS_REGLAS = ['IPF', 'IPL', 'WRPF', 'USPA', 'USAPL'];
const normClase = c => String(c ?? '').replace(/kg/gi, '').replace(',', '.').replace(/\s/g, '');
/** Edad el día del meet; según el perfil de la federación, por año calendario (IPF) o por cumpleaños. null sin fecha de nacimiento o de meet. */
export function edadParaDivision(nacimiento, fechaMeet, fed) {
  const n = /^(\d{4})-(\d{2})-(\d{2})/.exec(nacimiento || ''), f = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaMeet || '');
  if (!n || !f) return null;
  const anios = Number(f[1]) - Number(n[1]);
  return perfilDe(fed).edad === 'calendario' || (Number(f[2]) > Number(n[2]) || (Number(f[2]) === Number(n[2]) && Number(f[3]) >= Number(n[3]))) ? anios : anios - 1;
}
/** ¿La edad cabe en la división? «Open» no tiene tope: solo pide la edad mínima de la federación. */
export function edadEnDivision(edad, division, fed) {
  const divs = divisionesDe(fed), d = divs.find(x => x.nombre === division && x.edad);
  if (!d || edad === null) return true;
  const [lo, hi] = d.edad.split(/[-+]/).map(Number);
  const minimo = division === 'Open' ? Math.min(...divs.filter(x => x.edad).map(x => parseInt(x.edad, 10))) : lo;
  return edad >= minimo && (division === 'Open' || d.edad.endsWith('+') || edad <= hi);
}

/** Reglas de federación (las que tienen reglamento leído: ver `confirmado` en federaciones.js): categorías, equipamiento, edades, incrementos, 4.º intento, racks y pesaje. */
function problemasReglamento(meet, activos, poner) {
  const fed = meet.federacion;
  if (!FEDS_REGLAS.includes(fed)) return;
  const empezo = activos.some(a => ['S', 'B', 'D'].some(l => (a.intentos?.[l] || []).some(i => i.r === 1 || i.r === -1)));
  const permitido = meet.inscripciones?.equipamiento;
  for (const a of activos) {
    const n = { nombre: a.nombre };
    if (a.clase && !clasesDe(fed, a.sexo, a.division).map(normClase).includes(normClase(a.clase))) poner('clase-invalida', '{nombre}: la categoría {clase} kg no existe en {fed} para {sexo} en {division}', { ...n, clase: a.clase, fed, sexo: a.sexo === 'F' ? 'mujeres' : 'hombres', division: a.division || 'Open' }, 'atletas');
    if (Array.isArray(permitido) && permitido.length && !permitido.some(f => equipoEn(f, a.equipamiento))) poner('equipamiento', '{nombre}: el meet no admite el equipamiento {equipo}', { ...n, equipo: equipoTxt(a.equipamiento, fed) }, 'atletas');
    else if (!perfilDe(fed).equipos.some(([v]) => v === equipoCat(a.equipamiento, fed))) poner('equipamiento-fed', '{nombre}: {fed} no tiene la categoría {equipo}', { ...n, fed, equipo: equipoTxt(a.equipamiento, fed) }, 'atletas');
    const edad = edadParaDivision(a.nacimiento, meet.fecha, fed);
    if (edad !== null && !edadEnDivision(edad, a.division, fed)) poner('edad', '{nombre}: tiene {edad} años y la división {division} de {fed} no la admite', { ...n, edad, division: a.division, fed }, 'atletas');
    for (const l of a.levantes || C.ORDEN_LEV) {
      if ((l === 'S' || l === 'B') && !a.rack?.[l]) poner('rack', '{nombre}: falta la altura del rack de {lev}', { ...n, lev: C.LEVANTES[l].toLowerCase() }, 'atletas');
      if (perfilDe(fed).cuarto === false && (a.intentos?.[l] || []).length > 3) poner('cuarto', '{nombre}: {fed} no admite 4.º intento en {lev}', { ...n, fed, lev: C.LEVANTES[l].toLowerCase() }, 'mesa');
      (a.intentos?.[l] || []).slice(0, 3).forEach((i, k) => { if (i.kg > 0 && Math.abs(i.kg / 2.5 - Math.round(i.kg / 2.5)) > 1e-6 && !(C.recValido(i.rec) && Math.abs(i.kg / pasoRecord(fed) - Math.round(i.kg / pasoRecord(fed))) < 1e-6)) poner('incremento', '{nombre}: {lev} {n} pide {kg} kg y no es múltiplo de 2,5 (solo vale en un intento de récord, de {paso} en {paso} kg)', { ...n, lev: C.LEVANTES[l].toLowerCase(), n: k + 1, kg: num(i.kg), paso: num(pasoRecord(fed)) }, 'atletas'); });
    }
    if (empezo && !C.pesoDe(a) && !(a.levantes || C.ORDEN_LEV).some(l => (a.intentos?.[l] || []).some(i => i.r !== null))) poner('sin-pesaje', '{nombre}: el meet ya empezó y no tiene pesaje', n, 'pesaje');
  }
}

/* ---------- Mesa: subtotal en vivo ---------- */
/** Subtotal (suma de mejores válidas hasta ahora) de un atleta; 0 si la opción está apagada. */
export const subtotalEnVivo = (meet, a) => (meet?.runningTotal && a ? C.total(a) : 0);
