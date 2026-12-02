/* ============================================================
   OPENMEETS — Registro de comandos y atajos (puro: se prueba en Node)
   - `crearRegistro()`: cada vista registra sus comandos al montarse (`registrar([...])` devuelve la función que los quita).
   - Búsqueda difusa (sin tildes, tolerante a errores) con índices para resaltar.
   - `tecla(evento, opts)`: atajos de una tecla, de dos («g» + letra) y con Ctrl/⌘; nunca dispara dentro de campos de texto salvo `enCampos`.
   - `interpretar(texto, ctx)`: lenguaje corto en español e inglés («peso lucía 62,5», «rack banca juan 4», «intento 2 juan 220», «válido»…).
     Solo describe qué se quiere hacer; quien lo ejecuta (la vista del meet) usa las mismas funciones que la interfaz.
   Comando: { id, grupo, titulo, sub?, palabras?: [], atajo?: 'g p' | ['s','espacio'], vista?, icono?, activo?: () => bool, enCampos?: bool|'input', repetir?, soloAyuda?, ejecutar }
   ============================================================ */

import { t, idioma } from '../i18n.js';

/* ---------- texto ---------- */

/** Minúsculas y sin tildes, letra a letra (misma longitud: sirve para resaltar sobre el original). */
export const norm = s => Array.from(String(s ?? '')).map(c => (c.normalize('NFD')[0] || c).toLowerCase()).join('');

function distancia(a, b) { // Damerau-Levenshtein (con transposición de letras vecinas)
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const d = Array.from({ length: m + 1 }, (_, i) => { const f = new Array(n + 1).fill(0); f[0] = i; return f; });
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
const rango = (i, n) => Array.from({ length: n }, (_, k) => i + k);
const esLetra = c => /[a-z0-9]/.test(c || '');

function palabrasDe(T) {
  const r = []; const re = /[a-z0-9]+/g; let m;
  while ((m = re.exec(T))) r.push({ w: m[0], ini: m.index });
  return r;
}

/** Mejor coincidencia de una palabra de la búsqueda dentro del texto: subcadena > error tipográfico > letras en orden. */
function mejorToken(q, T, ws) {
  const i = T.indexOf(q);
  if (i >= 0) {
    const ini = i === 0 || !esLetra(T[i - 1]);
    const entera = ini && !esLetra(T[i + q.length]);
    return { s: entera ? 120 : ini ? 100 : 60, idx: rango(i, q.length) };
  }
  if (q.length >= 4) {
    const tol = q.length >= 7 ? 2 : 1; let mejor = null;
    for (const { w, ini } of ws) {
      const d = Math.min(distancia(q, w), distancia(q, w.slice(0, q.length)));
      if (d <= tol && (!mejor || d < mejor.d)) mejor = { d, s: 50 - d * 10, idx: rango(ini, Math.min(w.length, q.length + 1)) };
    }
    if (mejor) return mejor;
  }
  if (q.length >= 2) { // letras en orden (p. ej. «mst» → «Mesa titular»)
    const idx = []; let p = 0;
    for (const c of q) { const k = T.indexOf(c, p); if (k < 0) return null; idx.push(k); p = k + 1; }
    const huecos = idx[idx.length - 1] - idx[0] + 1 - idx.length;
    if (huecos <= q.length * 2) return { s: Math.max(5, 25 - huecos), idx };
  }
  return null;
}

/** → { score, idx } o null. Todas las palabras de `q` deben aparecer (tildes y mayúsculas no importan). */
export function puntuar(q, texto) {
  const Q = norm(q).split(/\s+/).filter(Boolean);
  if (!Q.length) return { score: 1, idx: [] };
  const T = norm(texto), ws = palabrasDe(T);
  let score = 0; const idx = new Set();
  for (const w of Q) { const r = mejorToken(w, T, ws); if (!r) return null; score += r.s; r.idx.forEach(i => idx.add(i)); }
  const todo = Q.join(' ');
  if (T.startsWith(todo)) score += 60; else if (T.includes(todo)) score += 30;
  return { score: score - T.length * 0.05, idx: [...idx].sort((a, b) => a - b) };
}

/** Trozos de `texto` para pintar: [{ t, m }] con m = coincide. */
export function segmentos(texto, idx = []) {
  const cs = Array.from(String(texto ?? '')), on = new Set(idx), r = [];
  cs.forEach((c, i) => { const m = on.has(i); if (r.length && r[r.length - 1].m === m) r[r.length - 1].t += c; else r.push({ t: c, m }); });
  return r;
}

/* ---------- atajos de teclado ---------- */

const ALIAS_TECLA = { espacio: ' ', space: ' ', esc: 'escape', intro: 'enter', return: 'enter', up: 'arrowup', arriba: 'arrowup', down: 'arrowdown', abajo: 'arrowdown', left: 'arrowleft', right: 'arrowright', mas: '+', menos: '-' };
const NOMBRE_TECLA = { ' ': 'Espacio', enter: 'Enter', escape: 'Esc', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→' };

/** 'mod+k' → { key, mod, alt, shift }; «mod» es Ctrl, o ⌘ en Mac. */
export function leerToken(tok) {
  let s = String(tok).toLowerCase(), key;
  if (s === '+' || s.endsWith('++')) { key = '+'; s = s.slice(0, -1); } else { const i = s.lastIndexOf('+'); key = i >= 0 ? s.slice(i + 1) : s; s = i >= 0 ? s.slice(0, i) : ''; }
  const p = s.split('+').filter(Boolean);
  key = ALIAS_TECLA[key] ?? key;
  return { key, mod: p.includes('mod') || p.includes('ctrl') || p.includes('cmd'), alt: p.includes('alt'), shift: p.includes('shift') };
}
/** 'g p' → [[token, token]]; ['s','espacio'] → [[s],[espacio]]. */
export function alternativas(atajo) {
  return (Array.isArray(atajo) ? atajo : [atajo]).filter(Boolean).map(a => String(a).trim().split(/\s+/).map(leerToken));
}
const resumenEv = e => ({ key: String(e.key || '').toLowerCase(), mod: !!(e.ctrlKey || e.metaKey), alt: !!e.altKey, shift: !!e.shiftKey });
function coincide(ev, tk) {
  if (ev.key !== tk.key || ev.mod !== tk.mod || ev.alt !== tk.alt) return false;
  if (tk.shift) return ev.shift;
  return !ev.shift || !/^[a-z0-9]$/.test(ev.key);   // con símbolos (?, +, /) Mayús va implícita
}

/** Etiquetas para mostrar: [['G'],['P']] (secuencia) o [['Ctrl','K']]. En Mac, ⌘. */
export function partesAtajo(atajo, { mac = false } = {}) {
  const alt = alternativas(atajo)[0] || [];
  return alt.map(tk => [tk.mod ? (mac ? '⌘' : 'Ctrl') : null, tk.alt ? (mac ? '⌥' : 'Alt') : null, tk.shift ? (mac ? '⇧' : 'Mayús') : null, NOMBRE_TECLA[tk.key] || (tk.key.length === 1 ? tk.key.toUpperCase() : tk.key)].filter(Boolean));
}
/** Texto plano: «Ctrl K», «G luego P», «S / Espacio». */
export function textoAtajo(atajo, { mac = false } = {}) {
  return (Array.isArray(atajo) ? atajo : [atajo]).filter(Boolean).map(a => partesAtajo(a, { mac }).map(p => (mac ? p.join('') : p.join('+'))).join(' ')).join(' / ');
}

/* ---------- destinos de «ir a …» ---------- */

/** tab: pestaña del meet abierto; ruta: página de la app. */
export const DESTINOS = [
  { id: 'panel', tab: 'panel', texto: 'Panel', alias: ['panel', 'dashboard', 'resumen', 'vistazo'] },
  { id: 'datos', tab: 'datos', texto: 'Datos', alias: ['datos', 'data', 'details', 'detalles'] },
  { id: 'atletas', tab: 'atletas', ruta: '/atletas', texto: 'Atletas', alias: ['atletas', 'athletes', 'lifters'] },
  { id: 'divisiones', tab: 'divisiones', texto: 'Divisiones', alias: ['divisiones', 'divisions'] },
  { id: 'inscripciones', tab: 'inscripciones', texto: 'Inscripciones', alias: ['inscripciones', 'registrations', 'inscripcion'] },
  { id: 'flights', tab: 'flights', texto: 'Flights', alias: ['flights', 'grupos', 'groups'] },
  { id: 'puestos', tab: 'puestos', texto: 'Puestos', alias: ['puestos', 'stations', 'equipo', 'team'] },
  { id: 'pesaje', tab: 'pesaje', texto: 'Pesaje', alias: ['pesaje', 'pesar', 'weigh-in', 'weigh in', 'weighin'] },
  { id: 'calentamiento', tab: 'racks', texto: 'Calentamiento', alias: ['calentamiento', 'racks', 'warmup', 'warm-up', 'warm up'] },
  { id: 'mesa', tab: 'mesa', texto: 'Mesa', alias: ['mesa', 'table', 'control'] },
  { id: 'jueces', tab: 'jueces', texto: 'Jueces', alias: ['jueces', 'judges', 'referees'] },
  { id: 'transmision', tab: 'regie', texto: 'Transmisión', alias: ['transmision', 'regie', 'stream', 'broadcast', 'hud', 'obs'] },
  { id: 'central', tab: 'central', texto: 'Central', alias: ['central', 'supervisar'] },
  { id: 'resultados', tab: 'resultados', texto: 'Resultados', alias: ['resultados', 'results'] },
  { id: 'herramientas', tab: 'herramientas', texto: 'Herramientas', alias: ['herramientas', 'tools'] },
  { id: 'inicio', ruta: '/', texto: 'Inicio', alias: ['inicio', 'home', 'portada'] },
  { id: 'organizar', ruta: '/organizar', texto: 'Mis meets', alias: ['organizar', 'organize', 'meets', 'mis meets'] },
  { id: 'records', ruta: '/records', texto: 'Récords', alias: ['records', 'recordes', 'recs'] },
  { id: 'seguir', ruta: '/seguir', texto: 'Seguir', alias: ['seguir', 'follow', 'liftingcast'] },
  { id: 'ajustes', ruta: '/ajustes', texto: 'Ajustes', alias: ['ajustes', 'settings', 'config', 'configuracion', 'preferencias'] },
];
function destinoDe(texto) {
  const q = norm(texto).trim();
  const exacto = DESTINOS.find(d => d.alias.includes(q));
  if (exacto) return exacto;
  let mejor = null;
  for (const d of DESTINOS) for (const a of d.alias) { const p = puntuar(q, a); if (p && (!mejor || p.score > mejor.p)) mejor = { d, p: p.score }; }
  return mejor && mejor.p >= 100 ? mejor.d : null;
}

const ESCENAS_ALIAS = { atleta: ['atleta', 'tarima', 'lifter', 'athlete', 'vivo', 'live'], siguientes: ['siguientes', 'next', 'cola', 'upcoming'], clasif: ['clasificacion', 'clasif', 'ranking', 'standings', 'puestos'], podio: ['podio', 'podium'], mejor: ['mejor', 'mejor levantador', 'best', 'best lifter'], record: ['record', 'records'], pausa: ['pausa', 'descanso', 'break', 'pause'], patro: ['patrocinadores', 'sponsors', 'patro', 'logos'], oculto: ['oculto', 'ocultar', 'hide', 'limpia', 'limpiar', 'nada', 'none'] };

/* ---------- lenguaje corto ---------- */

const RELLENO = new Set(['de', 'del', 'a', 'para', 'of', 'for', 'to', 'the', 'el', 'la', 'al', 'kg', 'kgs', 'con', 'en', 'at', 'por', 'es', 'lb', 'lbs', 'un', 'una']);
const limpiarNombre = s => s.split(' ').filter(w => w && !RELLENO.has(w)).join(' ').replace(/[^\p{L}\p{N} '.-]/gu, '').trim();
const LEV_RE = [[/\b(?:peso muerto|dead ?lift|dl)\b/, 'D'], [/\b(?:sentadilla|squat|sent|sq)\b/, 'S'], [/\b(?:press banca|banca|bench press|bench|bp)\b/, 'B']];
const LEV_NOMBRE = { S: 'Sentadilla', B: 'Banca', D: 'Peso muerto' };
function sacarLev(s) {
  for (const [re, l] of LEV_RE) { const m = re.exec(s); if (m) return { lev: l, resto: `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() }; }
  return { lev: null, resto: s };
}
function sacarNumero(s) {
  const re = /(?:^|\s)(\d+(?:\.\d+)?)(\s*(?:kg|kgs|k))?(?=\s|$)/g; let m, u;
  while ((m = re.exec(s))) u = m;
  if (!u) return { n: null, resto: s };
  const ini = u.index + (u[0].startsWith(' ') ? 1 : 0);
  return { n: Number(u[1]), resto: `${s.slice(0, ini)} ${s.slice(u.index + u[0].length)}`.replace(/\s+/g, ' ').trim() };
}
const fmt = n => (idioma() === 'es' ? String(n).replace('.', ',') : String(n));
function leerTiempoCorto(s) {
  let m;
  if ((m = /^(\d{1,3}):(\d{2})$/.exec(s))) return Number(m[1]) * 60 + Number(m[2]);
  if ((m = /^(\d+(?:\.\d+)?)\s*(?:min|m|minutos?|minutes?|mins)$/.exec(s))) return Math.round(Number(m[1]) * 60);
  if ((m = /^(\d+)\s*(?:s|seg|segs|segundos?|sec|secs|seconds?)$/.exec(s))) return Number(m[1]);
  if (/^\d+$/.test(s)) return Number(s) <= 10 ? Number(s) * 60 : Number(s);
  return null;
}
const ORD = { primer: 1, primero: 1, first: 1, segundo: 2, second: 2, tercer: 3, tercero: 3, third: 3, cuarto: 4, fourth: 4 };

/** Atletas cuyo nombre coincide, de mejor a peor. */
export function buscarAtletas(q, atletas, max = 6) {
  return (atletas || []).map(a => ({ a, p: puntuar(q, a.nombre) })).filter(x => x.p).sort((x, y) => y.p.score - x.p.score).slice(0, max);
}
/** Un solo atleta si está claro; varios si hay duda (la paleta pide elegir). */
function resolverAtleta(q, atletas) {
  const r = buscarAtletas(q, atletas);
  if (r.length <= 1) return r.map(x => x.a);
  const exactos = r.filter(x => norm(x.a.nombre) === norm(q));
  if (exactos.length === 1) return [exactos[0].a];
  if (r[0].p.score - r[1].p.score >= 20) return [r[0].a];
  return r.map(x => x.a);
}

/** Resuelve el atleta de una orden y arma una intención por candidato. */
function conAtleta(accion, nombre, ctx, hacer) {
  if (!Array.isArray(ctx.atletas)) return [{ accion, texto: t('Abre un meet para usar esta orden.'), error: t('Abre un meet para usar esta orden.') }];
  const q = limpiarNombre(nombre);
  if (!q) return [{ accion, texto: t('Falta el nombre del atleta.'), error: t('Falta el nombre del atleta.') }];
  const lista = resolverAtleta(q, ctx.atletas);
  if (!lista.length) return [{ accion, texto: t('No encuentro a «{n}».', { n: q }), error: t('No encuentro a «{n}».', { n: q }) }];
  return lista.map(a => ({ accion, atleta: { id: a.id, nombre: a.nombre }, ambiguo: lista.length > 1, ...hacer(a) }));
}
const falta = (accion, msg) => [{ accion, texto: msg, error: msg }];

/**
 * Convierte una frase en intenciones [{ accion, texto, sub?, error?, atleta?, ambiguo?, ...datos }].
 * ctx = { atletas?: [{ id, nombre }], plataformas?: [], lev?: 'S'|'B'|'D' }. Sin atletas en ctx = no hay meet abierto.
 */
export function interpretar(texto, ctx = {}) {
  const s = norm(texto).replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  let m;
  const lev0 = ctx.lev || 'S';

  if (/^(?:valido|valida|bueno|buena|good|valid|white|blanca|good lift)$/.test(s)) return [{ accion: 'marca', r: 1, texto: t('Marcar el intento actual como válido') }];
  if (/^(?:nulo|nula|malo|mala|no lift|nolift|null|bad|red|roja|fail)$/.test(s)) return [{ accion: 'marca', r: -1, texto: t('Marcar el intento actual como nulo') }];

  if ((m = /^(?:grupo|group|flight)\s+([a-z0-9]{1,3})$/.exec(s))) return [{ accion: 'grupo', valor: m[1].toUpperCase(), texto: t('Mesa: grupo {g}', { g: m[1].toUpperCase() }) }];
  if ((m = /^(?:sesion|session)\s+([a-z0-9]{1,3})$/.exec(s))) return [{ accion: 'sesion', valor: m[1], texto: t('Mesa: sesión {s}', { s: m[1] }) }];
  if ((m = /^(?:levantamiento|levante|lev|lift|movement)\s+(.+)$/.exec(s))) {
    const l = sacarLev(m[1]).lev;
    return l ? [{ accion: 'lev', valor: l, texto: t('Mesa: levantamiento {l}', { l: t(LEV_NOMBRE[l]) }) }] : falta('lev', t('¿Qué levantamiento? Sentadilla, banca o peso muerto.'));
  }
  if ((m = /^(?:reloj|clock|timer|cronometro)\s+(.+)$/.exec(s))) {
    const x = m[1];
    if (/^(?:inicia|iniciar|start|play|corre|go)$/.test(x)) return [{ accion: 'reloj', modo: 'iniciar', texto: t('Reloj: iniciar') }];
    if (/^(?:pausa|pausar|pause)$/.test(x)) return [{ accion: 'reloj', modo: 'pausar', texto: t('Reloj: pausar') }];
    if (/^(?:para|parar|stop|reset|reinicia)$/.test(x)) return [{ accion: 'reloj', modo: 'parar', texto: t('Reloj: parar') }];
    const seg = leerTiempoCorto(x);
    if (seg === null || seg < 1 || seg > 5999) return falta('reloj', t('Escribe un tiempo como 3:00 o 90 s.'));
    return [{ accion: 'reloj', modo: 'fijar', seg, texto: t('Reloj: poner {tiempo}', { tiempo: `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}` }) }];
  }
  if (/^(?:auto|automatico|automatic)$/.test(s) || /^(?:modo |mode )(?:auto|automatico|automatic)$/.test(s)) return [{ accion: 'modo-regie', valor: 'auto', texto: t('Transmisión: modo AUTO') }];
  if (/^(?:manual|modo manual|manual mode)$/.test(s)) return [{ accion: 'modo-regie', valor: 'manual', texto: t('Transmisión: modo MANUAL') }];
  if ((m = /^(?:escena|scene)\s+(.+)$/.exec(s))) {
    let mejor = null;
    for (const [id, al] of Object.entries(ESCENAS_ALIAS)) for (const a of al) { const p = puntuar(m[1], a); if (p && (!mejor || p.score > mejor.p)) mejor = { id, p: p.score, a }; }
    if (!mejor || mejor.p < 60) return falta('escena', t('No conozco esa escena.'));
    return [{ accion: 'escena', valor: mejor.id, texto: t('Transmisión: escena «{e}»', { e: t(ESCENA_TEXTO[mejor.id]) }) }];
  }
  if ((m = /^(?:tarima|plataforma|platform|stage)\s+(.+)$/.exec(s))) {
    const pl = ctx.plataformas || [];
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : null;
    const hallada = n ? pl[n - 1] : pl.find(p => norm(p) === m[1] || norm(p).endsWith(` ${m[1]}`) || puntuar(m[1], p));
    if (!hallada) return falta('tarima', pl.length ? t('No existe esa tarima. Hay: {l}.', { l: pl.join(', ') }) : t('Abre un meet para usar esta orden.'));
    return [{ accion: 'tarima', valor: hallada, texto: t('Mesa: tarima {p}', { p: hallada }) }];
  }
  if ((m = /^(?:buscar|busca|search|find|encuentra)\s+(.+)$/.exec(s))) return [{ accion: 'buscar', valor: m[1], texto: t('Buscar «{q}»', { q: m[1] }) }];
  if ((m = /^(?:ir a|ir|ve a|vete a|abre|abrir|go to|goto|open|ver|show)\s+(?:la |el |a )?(.+)$/.exec(s))) {
    const d = destinoDe(m[1]);
    if (d) return [{ accion: 'ir', valor: d.id, texto: t('Ir a {d}', { d: t(d.texto) }) }];
  }
  if ((m = /^(?:tema|theme)\s+(.+)$/.exec(s)) || (m = /^(?:modo|mode)\s+(oscuro|claro|dark|light)$/.exec(s))) {
    const v = /osc|dark|noche|night/.test(m[1]) ? 'oscuro' : /clar|light|dia|day/.test(m[1]) ? 'claro' : /auto|sistema|system/.test(m[1]) ? 'auto' : null;
    if (v) return [{ accion: 'tema', valor: v, texto: t('Tema {v}', { v: t(v === 'oscuro' ? 'oscuro' : v === 'claro' ? 'claro' : 'automático') }) }];
  }
  if ((m = /^(?:idioma|language|lang|lenguaje)\s+(es|en|espanol|spanish|ingles|english)$/.exec(s))) {
    const v = /^(?:en|ingles|english)$/.test(m[1]) ? 'en' : 'es';
    return [{ accion: 'idioma', valor: v, texto: v === 'en' ? t('Idioma: English') : t('Idioma: Español') }];
  }
  if (/^(?:nuevo atleta|nueva atleta|nuevo|anadir atleta|agregar atleta|crear atleta|add athlete|new athlete|add lifter|new lifter)$/.test(s)) return [{ accion: 'nuevo-atleta', texto: t('Crear un atleta nuevo') }];
  if (/^(?:exportar|export|descargar|download|csv)(?: resultados| results| csv)?$/.test(s)) return [{ accion: 'exportar', texto: t('Descargar los resultados (CSV)') }];
  if (/^(?:informe|report|pdf)(?: oficial| official)?$/.test(s)) return [{ accion: 'informe', texto: t('Abrir el informe oficial (PDF)') }];

  /* ---- con atleta ---- */
  if ((m = /^(?:peso|weight|bw|bodyweight|peso corporal)\s+(.+)$/.exec(s)) && !/^(?:muerto|dead)/.test(m[1])) {
    const { n, resto } = sacarNumero(m[1]);
    if (n === null) return falta('peso', t('Falta el peso. Ejemplo: peso lucía 62,5'));
    return conAtleta('peso', resto, ctx, a => ({ valor: n, texto: t('Peso de {nombre}: {kg} kg', { nombre: a.nombre, kg: fmt(n) }), sub: t('Se guarda como en Pesaje y se asigna la categoría') }));
  }
  if ((m = /^rack\s+(.+)$/.exec(s))) {
    const { lev, resto: r1 } = sacarLev(m[1]);
    const { n, resto } = sacarNumero(r1);
    if (n === null) return falta('rack', t('Falta la altura. Ejemplo: rack andrés 13'));
    const l = lev || (lev0 === 'B' ? 'B' : 'S');
    return conAtleta('rack', resto, ctx, a => ({ lev: l, valor: n, texto: t('Rack de {nombre} ({l}): {n}', { nombre: a.nombre, l: t(LEV_NOMBRE[l]), n: fmt(n) }) }));
  }
  const intento = (n, resto0) => {
    const { lev, resto: r1 } = sacarLev(resto0);
    const { n: kgs, resto } = sacarNumero(r1);
    if (n < 1 || n > 3) return falta('intento', t('Solo hay 3 intentos.'));
    if (kgs === null) return falta('intento', t('Falta el peso. Ejemplo: intento 2 juan 220'));
    const l = lev || lev0;
    return conAtleta('intento', resto, ctx, a => ({ lev: l, n, valor: kgs, texto: t('{n}.º intento de {nombre} ({l}): {kg} kg', { n, nombre: a.nombre, l: t(LEV_NOMBRE[l]), kg: fmt(kgs) }) }));
  };
  if ((m = /^(?:apertura|opener|open|salida|primer intento|first attempt)\s+(.+)$/.exec(s))) {
    const { lev, resto: r1 } = sacarLev(m[1]);
    const { n: kgs, resto } = sacarNumero(r1);
    if (kgs === null) return falta('apertura', t('Falta el peso. Ejemplo: apertura sentadilla sofía 150'));
    const l = lev || lev0;
    return conAtleta('apertura', resto, ctx, a => ({ lev: l, n: 1, valor: kgs, texto: t('Apertura de {nombre} ({l}): {kg} kg', { nombre: a.nombre, l: t(LEV_NOMBRE[l]), kg: fmt(kgs) }) }));
  }
  if ((m = /^(?:intento|attempt|int|try)\s*(\d)\s+(.+)$/.exec(s))) return intento(Number(m[1]), m[2]);
  if ((m = /^(\d)\s*(?:\.\s*)?(?:º|°|o|er|do|ro|to|st|nd|rd|th)?\.?\s*(?:intento|attempt)?\s+(.+)$/.exec(s)) && sacarNumero(m[2]).n !== null) return intento(Number(m[1]), m[2]);
  if ((m = /^(primer|primero|segundo|tercer|tercero|cuarto|first|second|third|fourth)\s+(?:intento\s+|attempt\s+)?(.+)$/.exec(s))) return intento(ORD[m[1]], m[2]);
  return [];
}
const ESCENA_TEXTO = { atleta: 'Atleta en tarima', siguientes: 'Siguientes', clasif: 'Clasificación', podio: 'Podio de categoría', mejor: 'Mejor levantador', record: 'Récord', pausa: 'Pausa', patro: 'Patrocinadores', oculto: 'Ocultar todo' };

/* ---------- registro ---------- */

export const GRUPOS = ['rapida', 'ir', 'atletas', 'meets', 'acciones', 'ajustes'];
/** Textos en español (la interfaz los traduce con t()). */
export const ETIQUETA_GRUPO = { rapida: 'Modificación rápida', recientes: 'Recientes', ir: 'Ir a…', atletas: 'Atletas', meets: 'Meets', acciones: 'Acciones', ajustes: 'Ajustes' };
const MAX_POR_GRUPO = { atletas: 8, meets: 6 };

export function crearRegistro() {
  const comandos = new Set(), fuentes = new Set(), ordenes = new Set();
  let seq = [], seqTs = 0;
  const activo = c => { try { return c.activo ? c.activo() !== false : true; } catch { return false; } };

  const r = {
    /** Añade comandos; devuelve la función que los quita (la vista la llama al salir). */
    registrar(lista) {
      const l = (Array.isArray(lista) ? lista : [lista]).filter(Boolean);
      l.forEach(c => comandos.add(c));
      return () => l.forEach(c => comandos.delete(c));
    },
    /** `fn()` devuelve comandos calculados al abrir la paleta (atletas del meet, meets…). */
    registrarFuente(fn) { fuentes.add(fn); return () => fuentes.delete(fn); },
    /**
     * Órdenes del lenguaje corto: { contexto?: () => ctx, ejecutores: { [accion]: fn(intencion) }, disponible?: (intencion) => motivo|'' }.
     * Gana el último registrado que sepa ejecutar la acción.
     */
    registrarOrdenes(o) { ordenes.add(o); return () => ordenes.delete(o); },

    todos() {
      const l = [...comandos];
      for (const f of fuentes) { try { l.push(...(f() || [])); } catch (e) { console.warn('[openmeets] fuente de comandos', e); } }
      return l.filter(c => c && activo(c));
    },
    porId(id) { return r.todos().find(c => c.id === id) || null; },

    /** Frase → resultados ejecutables del grupo «rapida». */
    interpretar(texto) {
      const lista = [...ordenes];
      const ctx = Object.assign({}, ...lista.map(o => o.contexto?.() || {}));
      return interpretar(texto, ctx).map(i => {
        const dueno = [...lista].reverse().find(o => o.ejecutores?.[i.accion]);
        let error = i.error || '';
        if (!error && !dueno) error = t('Abre un meet para usar esta orden.');
        if (!error) error = dueno.disponible?.(i) || '';
        return { id: `rapida:${i.accion}:${i.atleta?.id || ''}:${i.valor ?? ''}:${i.n ?? ''}:${i.lev ?? ''}`, grupo: 'rapida', icono: 'rayo', titulo: i.texto, sub: error || i.sub || (i.ambiguo ? t('Elige a quién') : ''), error, ambiguo: !!i.ambiguo, intencion: i, ejecutar: error ? null : () => dueno.ejecutores[i.accion](i) };
      });
    },

    /** Resultados para la consulta: [{ cmd, score, idx, grupo }] en orden de pantalla. */
    buscar(q, { recientes = [] } = {}) {
      const todos = r.todos();
      const Q = String(q || '').trim();
      if (!Q) {
        const porId = new Map(todos.map(c => [c.id, c]));
        const rec = recientes.map(id => porId.get(id)).filter(Boolean).slice(0, 5).map(cmd => ({ cmd, score: 0, idx: [], grupo: 'recientes' }));
        const vistos = new Set(rec.map(x => x.cmd.id));
        const resto = todos.filter(c => !vistos.has(c.id) && ['ir', 'acciones', 'ajustes'].includes(c.grupo) && !c.soloAyuda);
        const por = { ir: 0, acciones: 0, ajustes: 0 };
        const mas = resto.filter(c => (por[c.grupo]++ < (c.grupo === 'ir' ? 7 : 4))).map(cmd => ({ cmd, score: 0, idx: [], grupo: cmd.grupo }));
        return [...rec, ...mas].sort((a, b) => (a.grupo === 'recientes' ? -1 : 0) - (b.grupo === 'recientes' ? -1 : 0) || GRUPOS.indexOf(a.grupo) - GRUPOS.indexOf(b.grupo));
      }
      const res = [];
      for (const cmd of todos) {
        if (cmd.soloAyuda) continue;
        const pt = puntuar(Q, cmd.titulo), pp = cmd.palabras?.length ? puntuar(Q, cmd.palabras.join(' ')) : null, ps = cmd.sub ? puntuar(Q, cmd.sub) : null;
        const cand = [pt && { score: pt.score, idx: pt.idx }, pp && { score: pp.score * 0.7, idx: [] }, ps && { score: ps.score * 0.4, idx: [] }].filter(Boolean);
        if (!cand.length) continue;
        const b = cand.reduce((x, y) => (y.score > x.score ? y : x));
        res.push({ cmd, score: b.score + (recientes.includes(cmd.id) ? 15 : 0) + (cmd.peso || 0), idx: b.idx, grupo: cmd.grupo });
      }
      const grupos = new Map();
      for (const x of res.sort((a, b) => b.score - a.score)) {
        const g = grupos.get(x.grupo) || grupos.set(x.grupo, []).get(x.grupo);
        if (g.length < (MAX_POR_GRUPO[x.grupo] || 5)) g.push(x);
      }
      return [...grupos.entries()].sort((a, b) => b[1][0].score - a[1][0].score || GRUPOS.indexOf(a[0]) - GRUPOS.indexOf(b[0])).flatMap(([, l]) => l);
    },

    /** Comandos activos con atajo (para la hoja «?»). */
    atajos() { return r.todos().filter(c => c.atajo); },
    /** ¿Alguna tecla inicial de secuencia («g») está cedida a un atajo de una sola tecla de la vista actual? */
    prefijosCedidos() {
      const cs = r.atajos(); const solas = cs.flatMap(c => alternativas(c.atajo).filter(a => a.length === 1).map(a => a[0]));
      return [...new Set(cs.flatMap(c => alternativas(c.atajo).filter(a => a.length > 1).map(a => a[0])).filter(p => solas.some(s => s.key === p.key && s.mod === p.mod && s.alt === p.alt)).map(p => p.key))];
    },

    /**
     * Procesa una tecla. → { comando, consumido }: `comando` es el que hay que ejecutar; `consumido`, que la tecla armó una secuencia («g» a la espera).
     * opts: { escribiendo: false|'input'|'otro', bloqueado: bool (hay un diálogo abierto), ahora, boton: bool (el foco está en un botón/enlace) }
     */
    tecla(e, { escribiendo = false, bloqueado = false, ahora = Date.now(), boton = false } = {}) {
      const ev = resumenEv(e);
      if (['shift', 'control', 'alt', 'meta', 'altgraph', 'capslock', 'dead'].includes(ev.key)) return { comando: null, consumido: false };
      if (ahora - seqTs > 1200) seq = [];
      const cs = r.atajos();
      const permitido = (c, a) => {
        if (bloqueado && !c.enModal) return false;
        if (e.repeat && !c.repetir) return false;
        const enCampos = c.enCampos ?? a[0].mod;
        if (escribiendo && !(enCampos === true || (enCampos === 'input' && escribiendo === 'input'))) return false;
        if (boton && a.length === 1 && (a[0].key === ' ' || a[0].key === 'enter')) return false;
        return true;
      };
      const intentar = previa => {
        const n = previa.length;
        let prefijo = false;
        for (const c of cs) {
          if (c.soloAyuda) continue;
          for (const a of alternativas(c.atajo)) {
            if (a.length < n + 1 || !permitido(c, a)) continue;
            if (!previa.every((p, i) => coincide(p, a[i])) || !coincide(ev, a[n])) continue;
            if (a.length === n + 1) return { comando: c, consumido: false };
            prefijo = true;
          }
        }
        if (prefijo && n === 0) {
          const cedido = cs.some(c => !c.soloAyuda && alternativas(c.atajo).some(a => a.length === 1 && coincide(ev, a[0]) && permitido(c, a)));
          if (cedido) prefijo = false;                                 // en la Mesa «G» es válido: no abre «g» + letra
        }
        return prefijo ? { comando: null, consumido: true, prefijo: true } : null;
      };
      let res = intentar(seq);
      if (!res && seq.length) { seq = []; res = intentar([]); }
      if (res?.prefijo) { seq.push(ev); seqTs = ahora; return { comando: null, consumido: true }; }
      seq = [];
      return res || { comando: null, consumido: false };
    },
  };
  return r;
}

/** El registro único de la aplicación. */
export const registro = crearRegistro();
