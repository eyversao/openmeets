/* ============================================================
   OPENMEETS — Avisos a seguidores (puro, sin DOM): cuántos intentos faltan para un atleta y qué cambió entre dos vistas.
   ============================================================ */

import * as C from './competencia.js';

const LEV_SW = { sq: 'S', bp: 'B', dl: 'D' }; // intentos de LiftingCast

/** Intentos que faltan para que salga el atleta: 0 = en tarima, null = no está en la cola (terminó o su flight no ha empezado). */
export function intentosFaltan(meet, a) {
  const v = meet?.vivo?.[a.plataforma];
  if (!v?.lev) return null;
  if (v.actual?.aid === a.id) return 0;
  const grupo = C.delGrupo(meet.atletas || [], { plataforma: a.plataforma, sesion: v.sesion, grupo: v.grupo });
  const i = C.cola(grupo, v.lev).orden.findIndex(x => x.a.id === a.id);
  return i < 0 ? null : i;
}

/** Lo que importa de un atleta de un meet de OpenMeets: { nombre, faltan, enTarima, intentos[{k,lev,n,kg,r,rec}], termino, final }. */
export function vistaSeguido(meet, a) {
  const faltan = intentosFaltan(meet, a);
  const intentos = (a.levantes || C.ORDEN_LEV).flatMap(lev => (a.intentos?.[lev] || []).slice(0, 3).map((i, n) => ({ k: `${lev}${n}`, lev, n, kg: Number(i.kg) || 0, r: i.r ?? null, rec: C.etiquetaRecord(i.rec, i.recTexto) })));
  const termino = C.atletaTermino(a);
  return { nombre: a.nombre, faltan, enTarima: faltan === 0, intentos, termino, final: termino ? C.tarjetaFinal(a, meet.atletas || [], meet.formula || 'GL') : null };
}

/** Lo mismo desde el resumen de LiftingCast (sin récords ni puesto). */
export function vistaSeguidoLC(a) {
  const intentos = Object.entries(LEV_SW).flatMap(([k, lev]) => (a.lev?.[k] || []).map((i, n) => ({ k: `${lev}${n}`, lev, n, kg: Number(i.kg) || 0, r: i.r === 1 ? 1 : i.r === -1 ? -1 : null, rec: '' })));
  return { nombre: a.nombre, faltan: a.faltan ?? null, enTarima: a.faltan === 0, intentos, termino: false, final: null };
}

/** Qué avisar: «faltan N intentos» (varios N), llamado a tarima y resultados. */
export const AVISOS_DEFECTO = { faltan: [3, 1], tarima: true, resultado: true };

/** Lista de N desde un texto («3, 1»): enteros de 1 a 20, sin repetir, de mayor a menor, hasta 4. */
export const parseFaltan = txt => [...new Set(String(txt ?? '').split(/[^0-9]+/).filter(Boolean).map(Number).filter(n => n >= 1 && n <= 20))].sort((a, b) => b - a).slice(0, 4);

/** Configuración saneada (lo que venga de localStorage o de un formulario). */
export function configAvisos(c) {
  const faltan = Array.isArray(c?.faltan) ? parseFaltan(c.faltan.join(' ')) : AVISOS_DEFECTO.faltan;
  return { faltan, tarima: c?.tarima !== false, resultado: c?.resultado !== false };
}

// `ronda` = intentos con resultado: al cambiar (otro levantamiento) se vuelven a armar los avisos de «faltan» y de tarima.
const estadoDe = (v, ya = []) => { const res = Object.fromEntries(v.intentos.filter(i => i.r === 1 || i.r === -1).map(i => [i.k, i.r])); return { faltan: v.faltan, enTarima: v.enTarima, res, final: v.termino, ronda: Object.keys(res).length, ya }; };

/**
 * Compara con el estado anterior y devuelve { estado, avisos: [{ clave, texto, datos, sonido }] } (texto = plantilla para t()).
 * Sin estado anterior solo fija la línea base: no avisa de lo que ya había pasado. Cada aviso suena una vez por levantamiento.
 * Un atleta por llamada: con varios seguidos, guarda un estado por atleta.
 */
export function avisosSeguido(prev, v, cfg = AVISOS_DEFECTO) {
  const cf = configAvisos(cfg), avisos = [];
  const base = estadoDe(v);
  const ya = new Set(prev && prev.ronda === base.ronda ? prev.ya : prev?.enTarima && v.enTarima ? ['t'] : []);
  const cruzados = v.faltan > 0 ? cf.faltan.filter(n => v.faltan <= n) : [];
  const d = { nombre: v.nombre };
  if (prev) {
    if (cruzados.length && !cruzados.every(n => ya.has(`f${n}`))) avisos.push({ clave: 'faltan', sonido: 'faltan', texto: v.faltan === 1 ? 'A {nombre} le falta 1 intento para salir' : 'A {nombre} le faltan {n} intentos para salir', datos: { ...d, n: v.faltan } });
    if (cf.tarima && v.enTarima && !ya.has('t')) avisos.push({ clave: 'tarima', sonido: 'tarima', texto: '{nombre} está en la tarima', datos: d });
  }
  cruzados.forEach(n => ya.add(`f${n}`));
  if (v.enTarima) { ya.add('t'); cf.faltan.forEach(n => ya.add(`f${n}`)); }
  const estado = { ...base, ya: [...ya] };
  if (!prev || !cf.resultado) return { estado, avisos };
  for (const i of v.intentos) {
    if (!estado.res[i.k] || prev.res[i.k]) continue;
    const datos = { ...d, lev: C.LEVANTES[i.lev], kg: i.kg, n: i.n + 1 };
    avisos.push({ clave: 'resultado', sonido: i.r === 1 ? 'valido' : 'nulo', texto: i.r === 1 ? '{nombre}: {lev}, intento {n} de {kg} kg, válido' : '{nombre}: {lev}, intento {n} de {kg} kg, nulo', datos });
    if (i.r === 1 && i.rec) avisos.push({ clave: 'record', sonido: null, texto: '{nombre}: {rec} en {lev} con {kg} kg', datos: { ...datos, rec: i.rec } });
  }
  if (v.termino && !prev.final) {
    const f = v.final;
    avisos.push(f?.puesto ? { clave: 'final', sonido: 'valido', texto: '{nombre} terminó: puesto {puesto} de {de} con {total} kg', datos: { ...d, puesto: f.puesto, de: f.de, total: f.total } } : { clave: 'final', sonido: 'valido', texto: '{nombre} terminó sus intentos', datos: d });
  }
  return { estado, avisos };
}
