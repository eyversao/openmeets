/* ============================================================
   OPENMEETS — Divisiones de premiación (lógica pura, sin DOM)
   Catálogo del meet (`meet.divisiones`), generador (edad × Raw/Equipado × SBD/B/D), asignación automática
   a los atletas (`divisionesExtra`) y resultados por división con la clasificación de siempre.
   Un atleta tiene una división principal (`division`, la de siempre) y las extra (`divisionesExtra`: códigos).
   ============================================================ */

import { divisionesDe, equipoValido, equipoCat, esEquipado, equipoTxt } from './federaciones.js';
import { rangoEdad, edadEn } from './inscripcion.js';
import { clasificacion, eventosDe } from './competencia.js';

export const EVENTOS_GEN = ['SBD', 'B', 'D', 'BD'];
export const NOMBRE_EVENTO = { SBD: 'Completo', B: 'Solo banca', D: 'Solo peso muerto', BD: 'Push-pull', S: 'Solo sentadilla' };
export const MAX_DIVISIONES = 200;

const ROMANOS = { I: 1, II: 2, III: 3, IV: 4, V: 5 };

/** Código corto de una categoría de edad: Open → O, Master 1 / Master II → M1, Junior 20-23 → Junior20-23. */
export function codigoCategoria(nombre) {
  const n = String(nombre ?? '').trim();
  if (/^open$/i.test(n)) return 'O';
  const m = /m[aá]ster\s*(\d|iv|v?i{0,3})\b/i.exec(n);
  if (m) return `M${/^\d$/.test(m[1]) ? m[1] : ROMANOS[m[1].toUpperCase()] || ''}`;
  return n.replace(/[^A-Za-z0-9-]+/g, '').slice(0, 14) || 'X';
}

/** Código de la división: `M1-R-SBD` (más `-M` o `-F` si la división es solo de un sexo). */
export const codigoDivision = ({ cat, modalidad = 'raw', eventos = 'SBD', sexo }) => `${cat}-${{ wraps: 'W', single: 'S', multi: 'M', equipado: 'E' }[modalidad] || 'R'}-${eventos}${sexo ? `-${sexo}` : ''}`;

/** Una división del catálogo, limpia y con el mismo formato que valida el servidor. */
export function nuevaDivision(o = {}) {
  const d = {
    codigo: String(o.codigo ?? '').trim().slice(0, 24), nombre: String(o.nombre ?? '').trim().slice(0, 80),
    modalidad: equipoValido(o.modalidad),
    eventos: /^S?B?D?$/.test(o.eventos) && o.eventos ? o.eventos : 'SBD',
  };
  if (o.sexo === 'F' || o.sexo === 'M') d.sexo = o.sexo;
  for (const k of ['edadMin', 'edadMax']) if (Number.isFinite(Number(o[k])) && o[k] !== '' && o[k] !== null && o[k] !== undefined) d[k] = Math.max(0, Math.min(120, Math.round(Number(o[k]))));
  if (o.oculta) d.oculta = true;
  return d;
}

/**
 * Divisiones nuevas para el meet. opciones: { fed, categorias: [nombres de edad], modalidades: ['raw','wraps','single','multi'], eventos: ['SBD','B','D'] }.
 * Devuelve { nuevas, duplicadas }: las duplicadas ya existen (mismo código) y no se agregan.
 */
export function generarDivisiones({ fed = 'IPF', categorias, modalidades = ['raw'], eventos = ['SBD'] } = {}, existentes = []) {
  const cats = divisionesDe(fed).filter(c => !categorias || categorias.includes(c.nombre));
  const vistos = new Set(existentes.map(d => d.codigo));
  const nuevas = [], duplicadas = [];
  for (const c of cats) for (const modalidad of modalidades) for (const ev of eventos) {
    const r = rangoEdad(c.edad);
    const d = nuevaDivision({
      codigo: codigoDivision({ cat: codigoCategoria(c.nombre), modalidad, eventos: ev }),
      nombre: `${c.nombre}${c.edad ? ` (${c.edad})` : ''} · ${equipoTxt(modalidad, fed)} · ${ev}`,
      modalidad, eventos: ev, edadMin: r ? r[0] : undefined, edadMax: r && r[1] < 200 ? r[1] : undefined,
    });
    if (vistos.has(d.codigo)) duplicadas.push(d); else { vistos.add(d.codigo); nuevas.push(d); }
  }
  return { nuevas, duplicadas };
}

/** Eventos del atleta como cadena en orden SBD: ['B'] → 'B' (viene de competencia.js). */
export { eventosDe };

/** ¿Está el atleta en esa división? Lo explícito: su división principal o una extra. */
export const enDivision = (a, d) => a.division === d.codigo || (a.divisionesExtra || []).includes(d.codigo);

/** ¿Cumple los criterios de la división (sexo, modalidad, eventos, edad el día del meet)? Sin edad conocida no entra a una división con tramo de edad. */
export function encaja(a, d, fecha) {
  if (d.sexo && d.sexo !== (a.sexo === 'F' ? 'F' : 'M')) return false;
  if (d.modalidad && !(d.modalidad === 'equipado' ? esEquipado(a.equipamiento) : equipoCat(a.equipamiento) === d.modalidad)) return false; // raw y wraps no se mezclan
  if (eventosDe(a) !== (d.eventos || 'SBD')) return false;
  if (d.edadMin == null && d.edadMax == null) return true;
  const e = edadEn(a.nacimiento, fecha);
  return e !== null && (d.edadMin == null || e >= d.edadMin) && (d.edadMax == null || e <= d.edadMax);
}

/**
 * Vista previa de la asignación automática: [{ a, antes, despues }] solo de quienes cambian.
 * Une lo que ya tienen con lo que encaja (no quita nada que el organizador puso a mano).
 */
export function sugerirAsignacion(atletas, divisiones, fecha) {
  return atletas.filter(a => a.estado !== 'no_presentado').map(a => {
    const antes = a.divisionesExtra || [];
    const despues = [...new Set([...antes, ...divisiones.filter(d => encaja(a, d, fecha) && a.division !== d.codigo).map(d => d.codigo)])];
    return { a, antes, despues };
  }).filter(x => x.despues.length !== x.antes.length);
}

/**
 * Grupos de clasificación por división (mismo formato que `clasificacion`: { nombre, filas }).
 * Cuenta la principal y las extra. Las ocultas solo salen con `oculta: true` (acta, organizador); el público no las ve.
 */
export function gruposPorDivision(meet, { oculta = false } = {}) {
  const atletas = meet.atletas || [];
  return (meet.divisiones || []).filter(d => oculta || !d.oculta).flatMap(d => {
    const lista = atletas.filter(a => a.intentos && enDivision(a, d)).map(a => ({ ...a, division: d.nombre }));
    return clasificacion(lista);
  });
}

/** Nombre legible de un código (o el mismo código si no está en el catálogo). */
export const nombreDe = (divisiones, codigo) => (divisiones || []).find(d => d.codigo === codigo)?.nombre || codigo;
