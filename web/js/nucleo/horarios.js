/* ============================================================
   OPENMEETS — Horarios estimados (puro): a qué hora empieza cada flight y cuándo le toca a cada atleta.
   Por plataforma, las sesiones van en orden; cada flight levanta S, B y D seguidos. Cada intento pendiente
   dura `ritmo` segundos (el real del meet si hay marcas `ts` en los intentos, si no 60 s).
   ============================================================ */

import * as C from './competencia.js';
import { estadisticas } from './herramientas.js';
import { sesionesDe, flightsDeSesion } from './programa.js';

export const RITMO_DEFECTO = 60;
const mediana = l => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Segundos por intento: mediana de los huecos entre intentos juzgados (`ts`), sin contar pausas de más de 5 min. Con menos de 5 huecos, `defecto`. */
export function ritmoDe(meet, defecto = RITMO_DEFECTO) {
  const marcas = [];
  for (const a of meet?.atletas || []) for (const l of C.ORDEN_LEV) for (const i of a.intentos?.[l] || []) if (i?.r != null && Number(i.ts) > 0) marcas.push(Number(i.ts));
  marcas.sort((a, b) => a - b);
  const huecos = marcas.slice(1).map((x, k) => (x - marcas[k]) / 1000).filter(s => s >= 10 && s <= 300);
  if (huecos.length >= 5) return Math.round(mediana(huecos));
  // Sin `ts` en los intentos: el ritmo real sale de la hora de cada decisión en la actividad del meet (la misma fuente que Estadísticas).
  const r = [...estadisticas(meet).ritmo.values()].filter(x => x.medio && x.n >= 5);
  const n = r.reduce((s, x) => s + x.n, 0);
  return n ? Math.max(10, Math.round(r.reduce((s, x) => s + x.medio * x.n, 0) / n / 1000)) : defecto;
}

const pendiente = i => !!i && i.r == null && !(Number(i.kg) === 0 && i.kg !== null);
const inicioPlan = s => { if (!s.fecha || !s.hora) return null; const d = new Date(`${s.fecha}T${s.hora}:00`); return Number.isNaN(d.getTime()) ? null : d.getTime(); };

/**
 * Pausas en ms (5 min entre levantamientos y flights, 15 min entre sesiones).
 * @returns {{ ritmo: number, flights: { sesion, plataforma, flight, inicio, fin, pend, bloques: { lev, inicio, fin, pend }[] }[],
 *   sesiones: Record<string, { inicio, fin }>, atletas: Record<string, { inicio, lev, flight, sesion }> }}
 *   Tiempos en ms. `flights` va en orden por plataforma; uno terminado trae pend 0 e inicio/fin null.
 *   `atletas`: cuándo le toca a cada uno su próximo intento (aprox., por orden de salida).
 */
export function horarios(meet, { ahora = Date.now(), ritmo = ritmoDe(meet), pausaLev = 300000, pausaFlight = 300000, pausaSesion = 900000 } = {}) {
  const ms = ritmo * 1000;
  const atletas = meet?.atletas || [];
  const res = { ritmo, flights: [], sesiones: {}, atletas: {} };
  const porPlat = new Map();
  for (const s of sesionesDe(meet)) { const k = s.plataforma || ''; if (!porPlat.has(k)) porPlat.set(k, []); porPlat.get(k).push(s); }
  for (const lista of porPlat.values()) {
    lista.sort((x, y) => (inicioPlan(x) ?? 9e15) - (inicioPlan(y) ?? 9e15) || String(x.id).localeCompare(String(y.id), 'es', { numeric: true }));
    let libre = ahora; // primer instante en que la plataforma queda libre
    for (const s of lista) {
      const fls = flightsDeSesion(atletas, s.id);
      const empezada = fls.some(f => f.atletas.some(a => C.ORDEN_LEV.some(l => (a.intentos?.[l] || []).some(i => i?.r != null))));
      let cursor = empezada ? ahora : Math.max(inicioPlan(s) ?? libre, libre, ahora);
      let ini = null, fin = null;
      for (const f of fls) {
        const levs = C.ORDEN_LEV.filter(l => f.atletas.some(a => (a.levantes || C.ORDEN_LEV).includes(l)));
        const e = { sesion: String(s.id), plataforma: s.plataforma || '', flight: f.flight, inicio: null, fin: null, pend: 0, bloques: [] };
        for (const lev of levs) {
          // Intentos pendientes del bloque en orden de salida: por intento, peso (sin declarar al final) y lote.
          const cola = [];
          for (const a of f.atletas) if ((a.levantes || C.ORDEN_LEV).includes(lev)) (a.intentos?.[lev] || []).slice(0, 3).forEach((i, k) => { if (pendiente(i)) cola.push({ a, k, kg: i.kg > 0 ? Number(i.kg) : 1e9, fin: i.alFinal ? 1 : 0 }); });
          cola.sort((x, y) => x.k - y.k || x.fin - y.fin || x.kg - y.kg || (Number(x.a.lote) || 9999) - (Number(y.a.lote) || 9999));
          if (!cola.length) { e.bloques.push({ lev, inicio: null, fin: null, pend: 0 }); continue; }
          const b = { lev, inicio: cursor, fin: cursor + cola.length * ms, pend: cola.length };
          cola.forEach((x, p) => { if (!res.atletas[x.a.id]) res.atletas[x.a.id] = { inicio: cursor + p * ms, lev, flight: f.flight, sesion: String(s.id) }; });
          e.bloques.push(b); e.pend += b.pend;
          e.inicio ??= b.inicio; e.fin = b.fin;
          cursor = b.fin + pausaLev;
        }
        if (e.pend) { ini ??= e.inicio; fin = e.fin; cursor += pausaFlight - pausaLev; }
        res.flights.push(e);
      }
      if (ini != null) { res.sesiones[String(s.id)] = { inicio: ini, fin }; libre = fin + pausaSesion; }
    }
  }
  return res;
}

/** El primer flight con intentos pendientes tras el que está en tarima (misma plataforma); si no se encuentra el actual, el primero pendiente. */
export function proximoFlight(h, { sesion, grupo } = {}) {
  const k = h.flights.findIndex(f => f.sesion === String(sesion) && f.flight === (grupo || ''));
  const lista = k < 0 ? h.flights : h.flights.filter(f => f.plataforma === h.flights[k].plataforma);
  const desde = k < 0 ? 0 : lista.indexOf(h.flights[k]) + 1;
  return lista.slice(desde).find(f => f.pend > 0) || null;
}
