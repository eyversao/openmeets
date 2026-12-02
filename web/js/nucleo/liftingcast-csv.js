/* ============================================================
   OPENMEETS — CSV en el formato de LiftingCast (lógica pura, sin DOM)
   Divisiones, atletas y récords: importar con vista previa, exportar y plantillas.
   Los encabezados se reconocen con o sin mayúsculas ni espacios, así que sirve lo que baja LiftingCast, WRPF o VettaPro.
   ============================================================ */

import { filasCSV, normalizarRecord, ordenarRecords, COLUMNAS_CSV } from './records.js';
import { nuevoAtleta } from './competencia.js';
import { codigoDivision, codigoCategoria, nuevaDivision, enDivision } from './divisiones.js';

const plano = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const celda = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
export const aCSV = (cab, filas) => `﻿${[cab, ...filas].map(f => f.map(celda).join(',')).join('\r\n')}\r\n`;

/** CSV → [{ _linea, <encabezado simplificado>: valor }]. */
function objetos(texto) {
  const filas = filasCSV(texto);
  const cab = (filas.shift() || []).map(plano);
  return filas.map((f, i) => ({ f, i })).filter(({ f }) => f.some(x => x.trim()))
    .map(({ f, i }) => ({ _linea: i + 2, ...Object.fromEntries(cab.map((k, j) => [k, (f[j] ?? '').trim()])) }));
}
const pick = (o, ...claves) => { for (const k of claves) if (o[k]) return o[k]; return ''; };
const esMujer = g => /^(f|w|mujer|female|women|fem)/i.test(g || '');
const esRaw = re => !re || /^(raw|classic|cl[aá]sic)/i.test(re);
/** Equipamiento de LiftingCast ↔ OpenMeets: Raw, Raw With Wraps, Single Ply, Multi Ply (otro «equipado»: el viejo, según la federación). */
const leerEq = re => (/wrap/i.test(re) ? 'wraps' : esRaw(re) ? 'raw' : /multi/i.test(re) ? 'multi' : /single|1[- ]?ply/i.test(re) ? 'single' : 'equipado');
const escribirEq = v => ({ raw: 'Raw', wraps: 'Raw With Wraps', single: 'Single Ply', multi: 'Multi Ply', equipado: 'Single Ply' })[v] || 'Raw';
const LIFTS = { S: 'Squat', B: 'Bench', D: 'Deadlift' };
const eventosDeTexto = t => { const s = plano(t); if (!s || /sbd|powerlifting|full|squatbenchdeadlift|completo/.test(s)) return 'SBD'; const e = ['S', 'B', 'D'].filter(l => new RegExp(l === 'S' ? 'squat|sentadilla' : l === 'B' ? 'bench|banca|push' : 'dead|muerto|pull').test(s)).join(''); return e || 'SBD'; };
const isoDe = t => { const s = String(t || '').trim(); const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s) || /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return ''; const [d, mo, y] = m[1].length === 4 ? [m[3], m[2], m[1]] : [m[1], m[2], m[3]]; const f = new Date(Number(y), Number(mo) - 1, Number(d)); return f.getFullYear() === Number(y) && f.getMonth() === Number(mo) - 1 && f.getDate() === Number(d) ? `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}` : ''; };
const ddmmyyyy = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

/* ---------- Divisiones ---------- */

export const COLS_DIVISIONES = ['name', 'gender', 'rawOrEquipped', 'lifts', 'scoreBy', 'weightClassName', 'maxWeight', 'divisionCode', 'hideOnBoard'];
export const PLANTILLA_DIVISIONES = aCSV(COLS_DIVISIONES, [["Men's Raw Open", 'Male', 'Raw', 'Squat,Bench,Deadlift', 'DOTS', 'All', 999, 'O', 'FALSE'], ["Women's Raw Master 1 (40-49) Bench Only", 'Female', 'Raw', 'Bench', 'Total', 'All', 999, 'M1', 'TRUE']]);

const liftsATexto = ev => [...ev].map(l => LIFTS[l]).join(',');

/** Divisiones del meet → CSV de LiftingCast (una fila por división; sin clases de peso, «All»). */
export const divisionesACSV = divs => aCSV(COLS_DIVISIONES, divs.flatMap(d => (d.sexo ? [d.sexo] : ['M', 'F']).map(sx => [d.nombre, sx === 'F' ? 'Female' : 'Male', escribirEq(d.modalidad), liftsATexto(d.eventos || 'SBD'), 'DOTS', 'All', 999, d.codigo.split('-')[0], d.oculta ? 'TRUE' : 'FALSE'])));

/**
 * CSV de divisiones de LiftingCast → { filas: divisiones (formato del meet), errores }. Varias filas de una misma división (una por clase de peso) se juntan;
 * si trae las dos filas, Male y Female, la división es de ambos sexos. Las clases de peso no se guardan (OpenMeets clasifica por la clase de cada atleta).
 * `existentes` evita repetir códigos.
 */
export function leerDivisionesCSV(texto, existentes = []) {
  const por = new Map(), errores = [], usados = new Set(existentes.map(d => d.codigo));
  for (const o of objetos(texto)) {
    const nombre = pick(o, 'name', 'nombre');
    if (!nombre) { errores.push({ linea: o._linea, texto: 'Falta el nombre' }); continue; }
    const gen = pick(o, 'gender', 'sexo') ? (esMujer(pick(o, 'gender', 'sexo')) ? 'F' : 'M') : '';
    const d = por.get(nombre) || { nombre, sexos: new Set(), o };
    if (gen) d.sexos.add(gen);
    por.set(nombre, d);
  }
  const filas = [...por.values()].map(({ nombre, sexos, o }) => {
    const modalidad = leerEq(pick(o, 'raworequipped', 're', 'equipo'));
    const eventos = eventosDeTexto(pick(o, 'lifts', 'eventos'));
    const cat = pick(o, 'divisioncode', 'codigo') || codigoCategoria(nombre), sexo = sexos.size === 1 ? [...sexos][0] : undefined;
    const base = codigoDivision({ cat, modalidad, eventos, sexo });
    let codigo = base, n = 1;
    while (usados.has(codigo)) codigo = `${base}-${++n}`;
    usados.add(codigo);
    return nuevaDivision({ codigo, nombre, sexo, modalidad, eventos, oculta: /^(true|yes|si|1)/i.test(pick(o, 'hideonboard', 'ocultar')) });
  });
  return { filas, errores };
}

/* ---------- Atletas ---------- */

export const COLS_ATLETAS = ['Name', 'Team', 'Lot', 'Platform', 'Session', 'Flight', 'Birth Date', 'Member #', 'State', 'Country', 'Gender', 'R/E', 'Awards Divisions'];
export const PLANTILLA_ATLETAS = aCSV(COLS_ATLETAS, [['Laura Díaz', 'Club Ejemplo', 1, 'Tarima 1', 1, 'A', '12/05/1998', 'WRPF-000123', 'Antioquia', 'Colombia', 'Female', 'Raw', "Women's Raw Open"]]);

/** Atletas del meet → CSV de LiftingCast. «Awards Divisions» lleva los nombres de sus divisiones separados por « | ». */
export const atletasACSV = (atletas, divisiones = []) => aCSV(COLS_ATLETAS, atletas.map(a => [a.nombre, a.club, a.lote, a.plataforma, a.sesion, a.grupo, ddmmyyyy(a.nacimiento), '', '', a.pais, a.sexo === 'F' ? 'Female' : 'Male',
  escribirEq(a.equipamiento), divisiones.filter(d => enDivision(a, d)).map(d => d.nombre).join(' | ')]));

/**
 * CSV de atletas de LiftingCast → vista previa con el mismo formato que `analizarCSV` (filas { n, atleta, errores, avisos, omitir }),
 * así sirve la misma ventana y `prepararImportacion`. «Awards Divisions» se enlaza por nombre con el catálogo del meet.
 */
export function analizarAtletasLiftingCast(texto, { plataformas = [], existentes = [], divisiones = [] } = {}) {
  const vistos = new Set(existentes.map(a => plano(a.nombre))), nuevasPlat = new Set(), filas = [];
  const porNombre = new Map(divisiones.map(d => [plano(d.nombre), d.codigo]));
  const objs = objetos(texto);
  if (objs.length && !('name' in objs[0] || 'nombre' in objs[0])) return { filas: [], ok: 0, conErrores: 0, omitidas: 0, plataformasNuevas: [], error: 'No encuentro la columna «Name». Descarga la plantilla de LiftingCast para ver el formato.' };
  for (const o of objs) {
    const errores = [], avisos = [];
    const nombre = pick(o, 'name', 'nombre').replace(/\s+/g, ' ');
    if (!nombre) errores.push('Falta el nombre');
    const gen = pick(o, 'gender', 'sexo');
    if (!gen) errores.push('Falta el sexo (M o F)');
    const nacTxt = pick(o, 'birthdate', 'nacimiento'), nacimiento = isoDe(nacTxt);
    if (nacTxt && !nacimiento) avisos.push(`Fecha de nacimiento «${nacTxt}» no entendida: se ignora`);
    const plat = pick(o, 'platform', 'plataforma') || plataformas[0] || 'Tarima 1';
    if (pick(o, 'platform', 'plataforma') && plataformas.length && !plataformas.includes(plat)) { avisos.push(`La tarima «${plat}» no existe en el meet: se añadirá`); nuevasPlat.add(plat); }
    const extra = [];
    for (const n of pick(o, 'awardsdivisions', 'divisions', 'divisiones').split(/\s*\|\s*/).filter(Boolean)) {
      const c = porNombre.get(plano(n));
      if (c) extra.push(c); else if (!/^overall/i.test(n)) avisos.push(`La división «${n}» no está en el catálogo: se ignora`);
    }
    const omitir = !!nombre && vistos.has(plano(nombre));
    if (omitir) avisos.push('Ya hay un atleta con ese nombre: se omite');
    if (nombre) vistos.add(plano(nombre));
    let atleta = null;
    if (!errores.length) {
      atleta = nuevoAtleta({ nombre, sexo: esMujer(gen) ? 'F' : 'M', club: pick(o, 'team', 'club'), equipamiento: leerEq(pick(o, 're', 'raworequipped')), plataforma: plat, sesion: pick(o, 'session', 'sesion') || '1', grupo: (pick(o, 'flight', 'grupo') || 'A').toUpperCase(), lote: Number(pick(o, 'lot', 'lote')) || null, nacimiento: nacimiento || null });
      const pais = pick(o, 'country', 'pais'); if (pais) atleta.pais = pais;
      if (extra.length) atleta.divisionesExtra = [...new Set(extra)];
    }
    filas.push({ n: o._linea, atleta, errores, avisos, omitir });
  }
  const usables = filas.filter(f => f.atleta && !f.omitir);
  return { filas, ok: usables.length, conErrores: filas.filter(f => f.errores.length).length, omitidas: filas.filter(f => f.omitir).length, plataformasNuevas: [...nuevasPlat] };
}

/* ---------- Récords ---------- */

export const COLS_RECORDS = ['Gender', 'EquipmentLevel', 'drugTested', 'divisionCode', 'weightClass', 'competitionType', 'lift', 'location', 'recordWeight'];
export const PLANTILLA_RECORDS = aCSV(COLS_RECORDS, [['Female', 'Raw', 'No', 'O', '63', 'Powerlifting', 'Squat', 'WRPF Colombia', 235.5]]);

const LEV_LC = { squat: 'S', bench: 'B', deadlift: 'D', total: 'total' };
const LEV_TXT = { S: 'Squat', B: 'Bench', D: 'Deadlift', total: 'Total' };

/** Récords del meet → CSV de LiftingCast. */
export const recordsACSV = lista => aCSV(COLS_RECORDS, ordenarRecords(lista).map(r => [r.sexo === 'F' ? 'Female' : 'Male', escribirEq(r.equipamiento), '', r.division, String(r.clase || '').replace(/^-/, '').replace(/^\+(.*)$/, '$1+'), 'Powerlifting', LEV_TXT[r.lev], r.lugar, r.kg]));

/**
 * CSV de récords de LiftingCast → CSV en el formato propio de OpenMeets (COLUMNAS_CSV), listo para `/api/records/importar` (que también simula).
 * LiftingCast no trae nombre del atleta ni fecha: van «(LiftingCast)» y vacía. `opciones.federacion` es la federación de la tabla (por defecto «LiftingCast»).
 * @returns {{ csv: string, filas: number, errores: {linea, error}[] }}
 */
export function recordsLiftingCastACSV(texto, { federacion = 'LiftingCast' } = {}) {
  const filas = [], errores = [];
  for (const o of objetos(texto)) {
    const lev = LEV_LC[plano(pick(o, 'lift'))], kg = Number(pick(o, 'recordweight', 'weight').replace(',', '.'));
    const f = { federacion, nivel: 'otro', nivel_texto: pick(o, 'location') || 'LiftingCast', sexo: esMujer(pick(o, 'gender')) ? 'F' : 'M', division: pick(o, 'divisioncode') || 'Open',
      equipamiento: leerEq(pick(o, 'equipmentlevel')), clase: pick(o, 'weightclass').replace(/^(\d[\d.]*)\+$/, '+$1').replace(/^(\d)/, '-$1'), levantamiento: lev, kg, atleta: '(LiftingCast)', fecha: '', meet: '', lugar: pick(o, 'location'), fuente: '', homologado: 'si' };
    const v = normalizarRecord({ ...f, nivelTexto: f.nivel_texto, lev });
    if (!v.ok) { errores.push({ linea: o._linea, error: v.error }); continue; }
    filas.push(COLUMNAS_CSV.map(c => f[c] ?? ''));
  }
  return { csv: aCSV(COLUMNAS_CSV, filas), filas: filas.length, errores };
}
