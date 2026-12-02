/* ============================================================
   OPENMEETS — Calentamiento en vivo (puro, sin DOM): orden de salida de la ronda con intentos y tiempo estimado por atleta,
   flights en cola con su hora de inicio, y seguimiento de atletas. Todo estimado con el ritmo real del meet (`ritmoDe`).
   Los tiempos son ms absolutos calculados desde `ahora`; la pantalla resta el reloj para la cuenta atrás.
   ============================================================ */

import * as C from './competencia.js';
import { comboDe } from './comborack.js';
import { flightActual } from './pantallas.js';
import { horarios, ritmoDe } from './horarios.js';

const lote = a => Number(a.lote) || 9999;
const pendiente = i => !!i && i.r == null && !(i.kg !== null && Number(i.kg) === 0);

/** Intentos pendientes del levantamiento en orden de salida: por ronda, «al final», peso (sin declarar al final) y lote. */
export function secuencia(lista, lev) {
  const sec = [];
  for (const a of lista) {
    if (C.inactivo(a) || !(a.levantes || C.ORDEN_LEV).includes(lev)) continue;
    (a.intentos?.[lev] || []).forEach((i, n) => { if (pendiente(i) && (n < 3 || i.kg > 0)) sec.push({ a, lev, n, kg: i.kg > 0 ? Number(i.kg) : null, fin: i.alFinal ? 1 : 0 }); });
  }
  return sec.sort((x, y) => x.n - y.n || x.fin - y.fin || (x.kg ?? 1e9) - (y.kg ?? 1e9) || lote(x.a) - lote(y.a));
}

/** Intentos que faltan antes de cada elemento de la secuencia: 0 en tarima, 1 siguiente. Sin nadie en tarima, el primero es el 0 (le toca). */
export function faltanEn(sec, actualId, actualN = null) {
  const p = actualId ? sec.findIndex(x => x.a.id === actualId && (actualN == null || x.n === actualN)) : -1;
  const base = p >= 0 ? p : actualId ? -1 : 0; // el actual ya juzgado sigue en pantalla: el primero de la cola es «siguiente»
  return sec.map((_, i) => Math.max(0, i - base));
}

/** Minutos «con criterio»: <10 min de uno en uno, hasta 1 h de cinco en cinco, luego «1 h 10 min». Nunca segundos. */
export function duracionTxt(ms) {
  const m = ms / 60000;
  if (m < 0.75) return '<1 min';
  const r = m < 10 ? Math.round(m) : Math.round(m / 5) * 5;
  return r < 60 ? `${r} min` : `${Math.floor(r / 60)} h${r % 60 ? ` ${r % 60} min` : ''}`;
}
/** Cuenta atrás «12:30» (mm:ss; con horas «1:05:09»). Negativo = 00:00. */
export function cuentaTxt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), p = n => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`;
}
export const horaTxt = ms => new Date(ms).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false });

const filaDe = (x, lev, faltan, ahora, ritmo) => ({
  id: x.a.id, nombre: x.a.nombre, kg: x.kg, n: x.n, rack: x.a.rack?.[lev] || '', combo: comboDe(x.a, lev),
  faltan, salida: ahora + faltan * ritmo * 1000,
});

/** Flights que siguen al actual en su plataforma (con intentos pendientes), con hora de inicio estimada. */
function flightsEnCola(h, plataforma, sesion, flight) {
  // shortcut: sesiones sin plataforma definida se toman todas juntas; subir a filtrar por atletas si un meet mezcla tarimas en una sesión.
  const mias = h.flights.filter(f => f.plataforma === plataforma), lista = mias.length ? mias : h.flights;
  const k = lista.findIndex(f => f.sesion === String(sesion) && f.flight === flight);
  return { actual: lista[k] || null, cola: lista.slice(k + 1).filter(f => f.pend > 0) };
}

/**
 * Qué mostrar en una plataforma: el flight en tarima con su orden de salida y los que siguen en cola.
 * `vivos` = { [plataforma]: vivo }. Tiempos en ms absolutos desde `ahora`.
 */
export function tablero(meet, vivos, plataforma, { ahora = Date.now(), ritmo = ritmoDe(meet), h = horarios(meet, { ahora, ritmo }) } = {}) {
  const vivo = vivos?.[plataforma] || meet?.vivo?.[plataforma] || null;
  const f = flightActual(meet, vivo, plataforma);
  const lista = C.delGrupo(meet?.atletas || [], { plataforma, sesion: f.sesion, grupo: f.grupo });
  const secDe = lev => secuencia(lista, lev);
  let lev = vivo?.lev && C.ORDEN_LEV.includes(vivo.lev) ? vivo.lev : 'S', sec = secDe(lev);
  if (!sec.length) { const otro = C.ORDEN_LEV.find(l => secDe(l).length); if (otro) { lev = otro; sec = secDe(lev); } }
  const actualId = vivo?.actual?.aid || null;
  const faltan = faltanEn(sec, actualId, vivo?.actual?.n);
  const ronda = sec.length ? sec[0].n : null;
  const orden = sec.map((x, i) => ({ x, i })).filter(({ x }) => x.n === ronda).map(({ x, i }) => ({ ...filaDe(x, lev, faltan[i], ahora, ritmo), sinPeso: x.kg == null }));
  const hechos = ronda == null ? [] : lista.filter(a => !C.inactivo(a) && (a.levantes || C.ORDEN_LEV).includes(lev)).map(a => ({ a, i: a.intentos?.[lev]?.[ronda] }))
    .filter(({ i }) => i && (i.r === 1 || i.r === -1)).sort((x, y) => lote(x.a) - lote(y.a))
    .map(({ a, i }) => ({ id: a.id, nombre: a.nombre, kg: Number(i.kg) || 0, n: ronda, r: i.r, rack: a.rack?.[lev] || '' }));
  const enTarima = orden.find(o => o.faltan === 0 && actualId && o.id === actualId) || null;
  const { actual: fh, cola } = flightsEnCola(h, plataforma, f.sesion, f.grupo);
  const pend = fh ? fh.pend : sec.length;
  return {
    plataforma, sesion: f.sesion, flight: f.grupo, lev, ronda, ritmo, enTarima, orden, hechos,
    ultimo: pend === 1, pend,
    cola: cola.map(c => ({ sesion: c.sesion, flight: c.flight, atletas: (meet.atletas || []).filter(a => String(a.sesion) === c.sesion && (a.grupo || '') === c.flight && !C.inactivo(a)).length, pend: c.pend, inicio: c.inicio, fin: c.fin })),
    termina: fh?.fin ?? null,
  };
}

/** Intento que le toca a un atleta (levantamiento, número, peso) o null si ya no tiene. */
const proximoIntento = a => {
  for (const lev of a.levantes || C.ORDEN_LEV) { const n = (a.intentos?.[lev] || []).slice(0, 3).findIndex(pendiente); if (n >= 0) return { lev, n, kg: Number(a.intentos[lev][n].kg) || null }; }
  return null;
};

/**
 * Atletas seguidos: su próximo intento y cuánto falta. estado: 'tarima' | 'siguiente' | 'faltan' (en la cola de su flight) |
 * 'flight' (su flight aún no sale: `salida` por horarios, null si no hay estimación) | 'termino'.
 */
export function seguidos(meet, vivos, ids, { ahora = Date.now(), ritmo = ritmoDe(meet), h = horarios(meet, { ahora, ritmo }) } = {}) {
  return ids.map(id => (meet?.atletas || []).find(a => a.id === id)).filter(Boolean).map(a => {
    const base = { id: a.id, nombre: a.nombre, plataforma: a.plataforma || '', sesion: String(a.sesion || ''), flight: a.grupo || '' };
    const p = !C.inactivo(a) && !C.atletaTermino(a) ? proximoIntento(a) : null;
    if (!p) return { ...base, estado: 'termino' };
    const vivo = vivos?.[a.plataforma] || meet?.vivo?.[a.plataforma] || null;
    const f = flightActual(meet, vivo, a.plataforma);
    const res = { ...base, ...p, rack: a.rack?.[p.lev] || '', combo: comboDe(a, p.lev), faltan: null, salida: null };
    if (f.sesion === base.sesion && f.grupo === base.flight) {
      const lista = C.delGrupo(meet.atletas, { plataforma: a.plataforma, sesion: f.sesion, grupo: f.grupo });
      const lev = vivo?.lev && C.ORDEN_LEV.includes(vivo.lev) && secuencia(lista, vivo.lev).length ? vivo.lev : p.lev;
      const sec = secuencia(lista, lev), i = sec.findIndex(x => x.a.id === a.id);
      if (lev === p.lev && i >= 0) {
        const fa = faltanEn(sec, vivo?.actual?.aid || null, vivo?.actual?.n)[i];
        return { ...res, estado: fa === 0 ? 'tarima' : fa === 1 ? 'siguiente' : 'faltan', faltan: fa, salida: ahora + fa * ritmo * 1000 };
      }
    }
    return { ...res, estado: 'flight', salida: h.atletas[a.id]?.inicio ?? null };
  });
}
