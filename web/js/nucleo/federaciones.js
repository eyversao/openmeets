/* ============================================================
   OPENMEETS — Categorías de peso y de edad de cada federación
   Cada federación tiene las suyas: no se mezclan. Datos de sus reglamentos
   (campo `fuente`). Cambian pocas veces; al cambiar, se edita aquí.
   Clases: '-59' = hasta 59 kg · '+120' = más de 120 kg.
   ============================================================ */

const M5 = ['-52', '-56', '-60', '-67.5', '-75', '-82.5', '-90', '-100', '-110', '-125', '-140', '+140']; // hombres: WRPF, USAPL, WPC, GPC, IPL
const F_DEL_90 = ['-44', '-48', '-52', '-56', '-60', '-67.5', '-75', '-82.5', '-90', '+90'];
const F_DEL_110 = ['-44', '-48', '-52', '-56', '-60', '-67.5', '-75', '-82.5', '-90', '-100', '-110', '+110'];

const d = (nombre, edad) => ({ nombre, edad });
const maestros5 = [d('Master 40-44', '40-44'), d('Master 45-49', '45-49'), d('Master 50-54', '50-54'), d('Master 55-59', '55-59'), d('Master 60-64', '60-64'), d('Master 65-69', '65-69'), d('Master 70-74', '70-74'), d('Master 75-79', '75-79'), d('Master 80+', '80+')];
const maestros85 = [...maestros5.slice(0, 8), d('Master 80-84', '80-84'), d('Master 85+', '85+')];
const teen3 = [d('Teen 13-15', '13-15'), d('Teen 16-17', '16-17'), d('Teen 18-19', '18-19')];

const IPF = {
  fuente: 'Reglamento técnico de la IPF, vigente desde el 01/03/2026',
  nota: 'La edad cuenta por año calendario: eres Sub-Junior desde que cumples 14 hasta el 31 de diciembre del año en que cumples 18; Junior y Máster, de enero a diciembre.',
  pesos: { M: ['-59', '-66', '-74', '-83', '-93', '-105', '-120', '+120'], F: ['-47', '-52', '-57', '-63', '-69', '-76', '-84', '+84'] },
  // Una clase más liviana solo para Sub-Junior y Junior.
  juvenil: { divisiones: ['Sub-Junior', 'Junior'], M: ['-53'], F: ['-43'] },
  divisiones: [d('Sub-Junior', '14-18'), d('Junior', '19-23'), d('Open', '19+'), d('Master 1', '40-49'), d('Master 2', '50-59'), d('Master 3', '60-69'), d('Master 4', '70+')],
};

export const CATEGORIAS = {
  IPF,
  IPL: {
    fuente: 'Reglamento técnico de la IPL 2025 v1, Part 1 Items 1.2 y 1.3 (internationalpowerliftingleague.com/wp-content/uploads/2025/06/2025-IPL-RULEBOOK-V2.docx.pdf)',
    nota: 'La edad cuenta el día de la competencia; mínimo 15 años y sin tope. Máster por bandas de 5 años hasta 85+.',
    pesos: { M: M5, F: F_DEL_110 },
    divisiones: [d('Junior 15-19', '15-19'), d('Junior 20-23', '20-23'), d('Open', '15+'), ...maestros85],
  },
  USPA: {
    fuente: 'Reglamento técnico de la USPA, julio de 2023, Items 1.2 y 1.3 (uspa.net/wp-content/uploads/2023/07/JULY-3-2023-USPA-RULEBOOK.pdf)',
    nota: 'La edad cuenta el día de la competencia; mínimo 13 años. Submaster (35-39) y Máster por bandas de 5 años hasta 85+.',
    pesos: { M: M5, F: F_DEL_110 },
    divisiones: [d('Junior 13-15', '13-15'), d('Junior 16-17', '16-17'), d('Junior 18-19', '18-19'), d('Junior 20-23', '20-23'), d('Open', '13+'), d('Submaster 35-39', '35-39'), ...maestros85],
  },
  WRPF: {
    fuente: 'Reglamento técnico de la WRPF, versión del 05/10/2026 (apartados 1.3, 1.4, 1.9, 5 y 6.3)',
    nota: 'La edad cuenta el día de la competencia. Sub-Junior es de 17 a 19 años (incluye al que cumple 18) y Teenage, de 14 a 16.',
    pesos: { M: M5, F: F_DEL_90 },
    divisiones: [d('Teenage', '14-16'), d('Sub-Junior', '17-19'), d('Junior', '20-23'), d('Open', '24-39'), d('Master 1', '40-49'), d('Master 2', '50-59'), d('Master 3', '60-69'), d('Master 4', '70-79'), d('Master 5', '80+')],
  },
  WPC: {
    fuente: 'Reglamento de la WPC, edición 2024 (revisada en julio de 2024)',
    nota: 'La edad cuenta el día de la competencia. Sub Master (33-39) es solo para récords: compite en Open.',
    pesos: { M: M5, F: F_DEL_110 },
    divisiones: [...teen3, d('Junior', '20-23'), d('Open', '13+'), ...maestros5],
  },
  USAPL: {
    fuente: 'Reglamento de USA Powerlifting, versión 2026.2 (09/02/2026)',
    nota: 'La edad cuenta desde el día del cumpleaños. Open es para todo el que tenga 14 años o más, además de su división de edad. Además existen Master 6 (90-99) y Master 7 (100-109).',
    pesos: { M: M5, F: ['-44', '-48', '-52', '-56', '-60', '-65', '-70', '-75', '-82.5', '-90', '-100', '+100'] },
    divisiones: [d('Teen 1', '14-15'), d('Teen 2', '16-17'), d('Teen 3', '18-19'), d('Junior', '20-23'), d('Open', '14+'), d('Master 1', '40-49'), d('Master 2', '50-59'), d('Master 3', '60-69'), d('Master 4', '70-79'), d('Master 5', '80-89')],
  },
  GPC: {
    fuente: 'Reglamento de la GPC (edición de Australia, febrero de 2025)',
    nota: 'La edad cuenta el primer día del campeonato. Sub Master (33-39) es solo para récords: compite en Open.',
    pesos: { M: M5, F: F_DEL_110 },
    divisiones: [...teen3, d('Junior', '20-23'), d('Open', '24-39'), ...maestros5],
  },
  FCLP: {
    fuente: 'Federación Colombiana de Levantamiento de Potencia: usa las divisiones de la IPF (Sub-junior, Junior, Open, Master I-IV) en su ranking',
    nota: 'Divisiones como las de la IPF; confirma con el reglamento de tu campeonato.',
    pesos: IPF.pesos, juvenil: IPF.juvenil, divisiones: IPF.divisiones,
  },
};

/** Competencias sin reglamento propio (locales, amateur, otras): todas las clases, ordenadas, y las divisiones de la IPF. */
const orden = (a, b) => (a[0] === '+') - (b[0] === '+') || parseFloat(a.slice(1)) - parseFloat(b.slice(1));
const unir = sexo => [...new Set(Object.values(CATEGORIAS).flatMap(f => [...f.pesos[sexo], ...(f.juvenil?.[sexo] || [])]))].sort(orden);
for (const nombre of ['Local', 'Amateur', 'Otra']) {
  CATEGORIAS[nombre] = { fuente: 'Sin reglamento fijo: elige la clase que use tu campeonato', nota: '', pesos: { M: unir('M'), F: unir('F') }, divisiones: IPF.divisiones.map(x => d(x.nombre, '')) };
}

export const FEDERACIONES = Object.keys(CATEGORIAS);

/* ---------- Perfil de reglas de cada federación ----------
   edad: 'calendario' (año de nacimiento) | 'cumple' (el día del meet) · equipos: [valor guardado, nombre] de las categorías que admite: 'raw' | 'wraps' (raw con vendas de rodilla) | 'single' | 'multi'
   jueces: 'IPF' (tarjetas de falla) | 'otra' (solo luces blanca/roja) · cuarto: true admite 4.º intento de récord, false no, null sin confirmar
   pasoRecord: salto mínimo (kg) en un intento de récord · formula: la de puntos por defecto · pesaje: horas máximas de antelación (null = sin confirmar)
   control: 'testeada' | 'ambas' (hay divisiones con y sin antidopaje) | '' sin confirmar · opl: nombre del equipado en OpenPowerlifting
   eventos: modalidades del reglamento · confirmado: true si lo leí en el reglamento oficial citado en `fuente` (si no, es el uso habitual). */
const TODOS = [['raw', 'Raw'], ['wraps', 'Raw con vendas (Wraps)'], ['single', 'Single-ply'], ['multi', 'Multi-ply']];
const TODOS_IPL = [['raw', 'Raw'], ['wraps', 'Classic Raw (con vendas)'], ['single', 'Single Ply'], ['multi', 'Multi Ply']];
const PERFILES = {
  IPF: { confirmado: true, edad: 'calendario', equipos: [['raw', 'Classic (raw)'], ['single', 'Equipped (single-ply)']], jueces: 'IPF', cuarto: true, pasoRecord: 0.5, formula: 'GL', pesaje: 2, control: 'testeada', opl: 'Single-ply', eventos: ['SBD', 'B', 'D'] },
  FCLP: { confirmado: false, edad: 'calendario', equipos: [['raw', 'Classic (raw)'], ['single', 'Equipado (single-ply)']], jueces: 'IPF', cuarto: true, pasoRecord: 0.5, formula: 'GL', pesaje: 2, control: 'testeada', opl: 'Single-ply', eventos: ['SBD', 'B', 'D'] },
  IPL: { confirmado: true, edad: 'cumple', equipos: TODOS_IPL, jueces: 'otra', cuarto: true, pasoRecord: 0.5, formula: 'DOTS', pesaje: 24, control: 'ambas', opl: 'Multi-ply', eventos: ['SBD', 'B', 'D', 'BD'] },
  USPA: { confirmado: true, edad: 'cumple', equipos: TODOS_IPL, jueces: 'otra', cuarto: true, pasoRecord: 0.5, formula: 'DOTS', pesaje: 24, control: 'ambas', opl: 'Multi-ply', eventos: ['SBD', 'B', 'D', 'BD'] },
  WRPF: { confirmado: true, edad: 'cumple', equipos: [['raw', 'Raw (rodilleras de neopreno)'], ['wraps', 'Classic (con vendas)'], ['single', 'Single-ply'], ['multi', 'Multi-ply']], jueces: 'otra', cuarto: true, pasoRecord: 0.5, formula: 'Wilks', pesaje: 24, control: 'ambas', opl: 'Multi-ply', eventos: ['SBD', 'B', 'D'] },
  USAPL: { confirmado: true, edad: 'cumple', equipos: [['raw', 'Raw'], ['wraps', 'Raw con vendas'], ['single', 'Equipped single-ply'], ['multi', 'Equipped multi-ply']], jueces: 'IPF', cuarto: null, pasoRecord: 0.5, formula: 'DOTS', pesaje: 2, control: '', opl: 'Multi-ply', eventos: ['SBD', 'B', 'D'] },
  WPC: { confirmado: true, edad: 'cumple', equipos: TODOS, jueces: 'otra', cuarto: true, pasoRecord: 0.5, formula: 'GL', pesaje: 24, control: '', opl: 'Multi-ply', eventos: ['SBD', 'B', 'D'] },
  GPC: { confirmado: false, edad: 'cumple', equipos: TODOS, jueces: 'otra', cuarto: null, pasoRecord: 2.5, formula: 'GL', pesaje: null, control: '', opl: 'Multi-ply', eventos: ['SBD', 'B', 'D'] },
};
const PERFIL_GENERICO = { confirmado: false, edad: 'cumple', equipos: TODOS, jueces: 'IPF', cuarto: null, pasoRecord: 2.5, formula: 'GL', pesaje: null, control: '', opl: 'Multi-ply', eventos: ['SBD', 'B', 'D'] };
export const FORMULAS = ['GL', 'DOTS', 'Wilks', 'Wilks 2020'];
export const perfilDe = fed => PERFILES[fed] || PERFIL_GENERICO;
/* ---------- Equipamiento del atleta ----------
   Se guarda 'raw' | 'wraps' | 'single' | 'multi'. El 'equipado' de antes sigue valiendo (no se reescribe): es 'single' en IPF y FCLP y 'multi' en las demás. */
export const EQUIPOS = ['raw', 'wraps', 'single', 'multi'];
export const EQUIPO_TXT = { raw: 'Raw', wraps: 'Wraps', single: 'Single-ply', multi: 'Multi-ply' };
const esSingleFed = fed => /^(IPF|FCLP)$/i.test(String(fed ?? ''));
/** Categoría real de un valor guardado; 'equipado' viejo según la federación. Cualquier otra cosa es 'raw'. */
export const equipoCat = (v, fed = '') => (EQUIPOS.includes(v) ? v : v === 'equipado' ? (esSingleFed(fed) ? 'single' : 'multi') : 'raw');
/** ¿Lleva traje (single o multi)? No necesita federación: 'equipado' viejo también lo es. */
export const esEquipado = v => v === 'equipado' || v === 'single' || v === 'multi';
/** Valor que aceptan los validadores: las 4 categorías o 'equipado' (viejo). '' si no vale. */
export const equipoValido = v => (EQUIPOS.includes(v) || v === 'equipado' ? v : '');
/** ¿Un filtro (regla de barra, inscripción: 'raw' | 'equipado' | categoría) admite este equipamiento? 'raw' admite también wraps; 'equipado', single y multi. */
export const equipoEn = (filtro, valor) => filtro === valor || (filtro === 'raw' && equipoCat(valor) === 'wraps') || (filtro === 'equipado' && esEquipado(valor));
/** Categoría desde un texto libre (CSV): multi → multi; single / ply → single; wraps, vendas o «classic raw» → wraps; «equipado» a secas → 'equipado' (viejo, según la federación); lo demás raw. */
export function equipoDeTexto(t) {
  const s = String(t ?? '').toLowerCase();
  if (/sin ?equip|no ?equip|unequip/.test(s)) return 'raw';
  if (/multi/.test(s)) return 'multi';
  if (/single|1[- ]?ply/.test(s)) return 'single';
  if (/wrap|venda|classic ?raw/.test(s)) return 'wraps';
  return /equip/.test(s) ? 'equipado' : 'raw';
}
/** Nombre de la categoría como lo llama esa federación (si no la tiene, el genérico). */
export const nombreEquipo = (fed, valor) => { const c = equipoCat(valor, fed); return (perfilDe(fed).equipos.find(e => e[0] === c) || [0, EQUIPO_TXT[c]])[1]; };
/** Nombre corto para etiquetas: «Raw», «Wraps», «Single-ply», «Multi-ply» ('equipado' viejo sin federación: «Equipado»). */
export const equipoTxt = (valor, fed = '') => (valor === 'equipado' && !fed ? 'Equipado' : EQUIPO_TXT[equipoCat(valor, fed)]);
/** Categorías que el meet ofrece: las de la federación, filtradas por lo que admite la inscripción (lista con 'raw' / 'equipado' o categorías; vacía = todas). */
export const equiposOfrecidos = (fed, permitido = []) => perfilDe(fed).equipos.filter(([v]) => !Array.isArray(permitido) || !permitido.length || permitido.some(f => equipoEn(f, v)));
export const equiposDe = fed => perfilDe(fed).equipos.map(([valor, texto]) => ({ valor, texto }));
export const categoriasDe = fed => CATEGORIAS[fed] || CATEGORIAS.Otra;
const sx = s => (s === 'F' ? 'F' : 'M');

/** Clases de peso de esa federación para ese sexo; Sub-Junior y Junior de la IPF suman la más liviana. */
export function clasesDe(fed, sexo, division = 'Open') {
  const c = categoriasDe(fed);
  return c.juvenil?.divisiones.includes(division) ? [...c.juvenil[sx(sexo)], ...c.pesos[sx(sexo)]] : c.pesos[sx(sexo)];
}

/** Todas las clases que la federación puede tener (para ordenar tablas, sin importar la división). */
export const todasLasClases = (fed, sexo) => { const c = categoriasDe(fed); return [...(c.juvenil?.[sx(sexo)] || []), ...c.pesos[sx(sexo)]]; };

export const divisionesDe = fed => categoriasDe(fed).divisiones;
export const etiquetaDivision = x => (x.edad ? `${x.nombre} (${x.edad})` : x.nombre);

/** La clase más cercana por encima del peso corporal (la última, si pasa de todas). */
export function claseMasCercana(fed, sexo, bw, division = 'Open') {
  const l = clasesDe(fed, sexo, division);
  if (!(Number(bw) > 0)) return l[Math.floor(l.length / 2)];
  return l.find(c => c[0] === '-' && Number(bw) <= Number(c.slice(1))) || l[l.length - 1];
}
