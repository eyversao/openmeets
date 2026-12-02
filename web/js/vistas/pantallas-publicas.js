/* ============================================================
   OPENMEETS — Pantallas públicas del meet, sin marco y por el mismo canal en vivo que la pantalla de tarima:
   /meets/:id/cargadores · calentamiento · luces · board · roster · atleta/:aid
   Cada vista da `datos(T)` (puro, serializable) y `dibujar(datos)`; solo se repinta si los datos cambian.
   ============================================================ */

import { textoModo } from '../nucleo/comborack.js';
import { imagenCombo } from './comborack-img.js';
import { el, kg as fmtKg, puntos as fmtPuntos, lb } from '../util.js';
import { t } from '../i18n.js';
import { pildoraConexion, boton, errorEstado } from '../ui.js';
import * as C from '../nucleo/competencia.js';
import * as L from '../nucleo/luces-estado.js';
import * as P from '../nucleo/pantallas.js';
import { sesionesDe } from '../nucleo/programa.js';
import * as V from '../nucleo/calentamiento-vivo.js';
import { horarios, ritmoDe } from '../nucleo/horarios.js';
import { conectarTarima, bloqueLuces, bloqueResultado } from './pantalla.js';
import { cargaVisual } from './barra-visual.js';
import { vigilante, botonSeguir, botonMeGusta, panelAvisos, prepararFans } from './_avisos.js';
import { vistaTarima, cargaDiscos } from './pantalla-datos.js';
import { ventanaEnvivo } from './_ventana-envivo.js';
import { listarRepeticiones, urlRepeticion } from '../nucleo/repeticion.js';

const kgTxt = kg => String(Number(kg) || 0).replace('.', ',');
const kgU = kg => `${kgTxt(kg)} kg${lb(kg)}`;
const ruta = (id, sub = '') => `/meets/${encodeURIComponent(id)}${sub}`;
const nombreSesion = s => (s ? [s.nombre, s.hora].filter(Boolean).join(' · ') : '');

/** Marco común: cabecera con el nombre del meet, la plataforma y el estado de la conexión; el cuerpo se repinta si cambian los datos. */
function montar(ctx, { titulo, clase, datos, dibujar, plataformas = true, envivo = '' }) {
  const { id } = ctx.params;
  ctx.app.titulo(t(titulo));
  ctx.app.estilos('pantallas-publicas');
  const raiz = ctx.raiz;
  raiz.classList.add('evp', 'pp', clase);
  const zTitulo = el('div.pp-titulo'), cuerpo = el('main.pp-cuerpo', { 'aria-live': 'polite' });
  const pildora = pildoraConexion('reconectando');
  raiz.replaceChildren(el('header.pp-cab', {}, [zTitulo, el('div.pp-controles.no-imprimir', {}, [pildora])]), cuerpo);
  const ventana = envivo ? ventanaEnvivo({ clave: envivo, anfitrion: raiz }) : null; // mini reproductor de la transmisión del meet
  let firmaTit = '', firma = '';
  function pintar() {
    const meet = T.s.meet;
    if (T.s.error) { raiz.replaceChildren(el('div.tv-error', {}, errorEstado({ titulo: t('No encontramos este meet'), texto: t('El enlace puede estar mal escrito o el meet ya no existe.') }))); return; }
    pildora.poner(T.canal.estado());
    const p = T.plataforma(), plats = T.plataformas();
    const ft = JSON.stringify([meet?.nombre, p, plats, plataformas]);
    if (ft !== firmaTit) {
      firmaTit = ft;
      zTitulo.replaceChildren(el('h1.pp-meet', { text: meet?.nombre || 'OpenMeets' }), el('div.pp-sub', {}, [
        el('span.pp-vista', { text: t(titulo) }),
        plataformas && plats.length > 1 ? el('select', { 'aria-label': t('Plataforma'), onchange: e => { const u = new URL(location.href); u.searchParams.set('t', e.target.value); history.replaceState({}, '', u); T.elegir(e.target.value); } }, plats.map(x => el('option', { value: x, text: x, selected: x === p }))) : null,
      ]));
    }
    ventana?.poner(meet?.stream);
    if (!meet) { if (firma !== 'carga') { firma = 'carga'; cuerpo.replaceChildren(el('p.tv-espera', { text: t('Cargando el meet…') })); } return; }
    const d = datos(T, meet, ctx.consulta);
    const f = JSON.stringify(d);
    if (f !== firma) { firma = f; cuerpo.replaceChildren(...[].concat(dibujar(d, meet, { T, id, repintar: () => { firma = ''; pintar(); } })).filter(Boolean)); }
  }
  const T = conectarTarima(id, { plataforma: ctx.consulta.get('t') || '', alCambio: pintar });
  pintar();
  ctx.alSalir(() => { T.cerrar(); ventana?.destruir(); });
}

/* ---------- Cargadores ---------- */

/** Media pantalla de cargadores: kilos enormes a la izquierda y la barra cargada (con su franja de discos) a la derecha. */
function mitadCarga(x, meet, etiqueta, extra = null) {
  if (!x) return el('section.pp-mitad.vacia', {}, [el('small.pp-mitad-et', { text: etiqueta }), el('p.pp-mitad-espera', { text: t('Esperando al siguiente atleta') })]);
  const rack = [x.rack ? `${t('Rack')} ${x.rack}` : '', x.lev === 'S' && x.combo && textoModo(x.combo, t)].filter(Boolean).join(' · ');
  return el('section.pp-mitad', { class: extra ? 'cambia' : '' }, [
    el('div.pp-mitad-txt', {}, [
      el('small.pp-mitad-et', { text: etiqueta }),
      el('b.pp-mitad-kg.num', {}, [kgTxt(x.kg), el('span', { text: ' kg' })]),
      el('p.pp-mitad-quien', { text: [x.nombre, x.intento ? t('{n}.º intento', { n: x.intento }) : ''].filter(Boolean).join(' · ') }),
      rack ? el('p.pp-mitad-rack', {}, [rack, x.lev === 'S' && x.combo && x.combo.modo !== 'normal' ? imagenCombo(x.combo.modo, { tam: 40 }) : null]) : null,
      extra,
    ]),
    el('div.pp-mitad-barra', {}, cargaVisual(x.carga, { meet, grande: true })),
  ]);
}

export function cargadores(ctx) {
  montar(ctx, {
    titulo: 'Cargadores', clase: 'pp-carga', envivo: 'cargadores',
    datos: (T, meet, consulta) => {
      const plats = T.plataformas();
      // Dos tarimas a la vez y sin ?t= en el enlace: una mitad por tarima. Con ?t=: en tarima arriba y el siguiente abajo.
      if (plats.length > 1 && !new URL(location.href).searchParams.get('t')) return { dos: plats.slice(0, 2).map(p => { const v = T.s.vivos[p] || meet.vivo?.[p] || null, vt = vistaTarima(meet, v); return { p, x: vt.hayAtleta ? { nombre: vt.nombre, lev: vt.lev, intento: vt.intento, kg: vt.kg, rack: vt.rack, combo: vt.combo, carga: vt.carga } : null }; }) };
      const v = T.vivo(), vt = vistaTarima(meet, v), c = P.cargadores(meet, v);
      const sigA = c.siguiente && (meet.atletas || []).find(x => (c.siguiente.aid ? x.id === c.siguiente.aid : x.nombre === c.siguiente.nombre));
      return {
        actual: vt.hayAtleta ? { nombre: vt.nombre, lev: vt.lev, intento: vt.intento, kg: vt.kg, rack: vt.rack, combo: vt.combo, carga: vt.carga } : null,
        sig: c.siguiente && { nombre: c.siguiente.nombre, lev: vt.lev, intento: c.siguiente.n != null ? Number(c.siguiente.n) + 1 : null, kg: c.siguiente.kg, rack: c.siguiente.rack, combo: c.siguiente.combo, carga: cargaDiscos(c.siguiente.kg, meet, vt.lev, sigA) },
        cambiaPeso: c.cambiaPeso, cambiaRack: c.cambiaRack, dePeso: c.actual?.kg, deRack: c.actual?.rack,
      };
    },
    dibujar: (d, meet) => (d.dos
      ? d.dos.map(m => mitadCarga(m.x, meet, m.p))
      : [
        mitadCarga(d.actual, meet, t('En tarima')),
        mitadCarga(d.sig, meet, t('Sigue'), d.actual && d.sig && (d.cambiaPeso || d.cambiaRack) ? el('div.pp-cambia', { role: 'alert' }, [el('b', { text: t('Cambia') }), el('span', { text: [d.cambiaPeso ? `${kgTxt(d.dePeso)} → ${kgU(d.sig.kg)}` : '', d.cambiaRack ? `${t('Rack')} ${d.deRack || '—'} → ${d.sig.rack || '—'}` : ''].filter(Boolean).join(' · ') })]) : null),
      ]),
  });
}

/* ---------- Calentamiento (estilo LiftingCast: en tarima, en cola y atletas seguidos) ---------- */

const cuentaViva = (hasta, fmt, vacio = '') => el('b.num.cal-vivo', { 'data-hasta': hasta, 'data-fmt': fmt, 'data-vacio': vacio, text: '' });
/** Cada segundo: refresca las cuentas atrás (mm:ss) y los «~N min» a partir de la hora estimada absoluta. */
function pulsoCuentas(raiz) {
  const refrescar = () => raiz.querySelectorAll('[data-hasta]').forEach(n => {
    const ms = Number(n.dataset.hasta) - Date.now();
    const txt = ms <= 0 && n.dataset.vacio ? n.dataset.vacio : n.dataset.fmt === 'min' ? `~${V.duracionTxt(Math.max(0, ms))}` : V.cuentaTxt(ms);
    if (n.textContent !== txt) n.textContent = txt;
  });
  const id = setInterval(refrescar, 1000), obs = new MutationObserver(refrescar); // el observador pinta al instante lo recién dibujado
  obs.observe(raiz, { childList: true, subtree: true });
  return () => { clearInterval(id); obs.disconnect(); };
}
const claveSeguir = id => `openmeets.calentamiento.seguir.${id}`;
const leerSeguidos = id => { try { const l = JSON.parse(localStorage.getItem(claveSeguir(id)) || '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string').slice(0, 8) : []; } catch { return []; } };
const guardarSeguidos = (id, l) => { try { localStorage.setItem(claveSeguir(id), JSON.stringify(l)); } catch { /* sin almacenamiento: solo esta visita */ } };
const intentosTxt = n => (n === 1 ? t('1 intento') : t('{n} intentos', { n }));
const detalle = (x, lev) => [t('{n}.º intento', { n: x.n + 1 }), x.rack ? `${t('Rack')} ${x.rack}` : '', lev === 'S' && x.combo && textoModo(x.combo, t)].filter(Boolean).join(' · ');

/** Estado de salida de un atleta: «¡A tarima!», «Siguiente» o «sale en ~N intentos · ~M min» (vivo). */
function estadoSalida(x) {
  if (x.faltan === 0) return el('div.cal-sale.es-tarima', {}, [el('b', { text: t('¡A tarima!') })]);
  if (x.faltan === 1) return el('div.cal-sale.es-siguiente', {}, [el('b', { text: t('Siguiente') })]);
  return el('div.cal-sale', {}, [el('small', { text: t('sale en ~{n}', { n: intentosTxt(x.faltan) }) }), cuentaViva(x.salida, 'min')]);
}

function tarjetaSeguido(x, quitar) {
  const principal = {
    tarima: el('p.cal-seg-aviso', {}, [el('b', { text: t('¡A tarima!') })]),
    siguiente: el('p.cal-seg-aviso', {}, [el('b', { text: t('Siguiente') })]),
    faltan: el('p.cal-seg-tiempo', {}, [el('small', { text: t('Sale en ~{n}', { n: intentosTxt(x.faltan) }) }), cuentaViva(x.salida, 'cuenta')]),
    flight: x.salida ? el('p.cal-seg-tiempo', {}, [el('small', { text: t('Su flight {f} empieza en', { f: x.flight }) }), cuentaViva(x.salida, 'cuenta', t('Por empezar'))]) : el('p.cal-seg-tiempo', {}, [el('small', { text: t('Flight {f}: aún sin hora estimada', { f: x.flight }) })]),
    termino: el('p.cal-seg-tiempo', {}, [el('small', { text: t('Terminó sus intentos') })]),
  }[x.estado];
  return el('li.cal-seg', { class: `es-${x.estado}` }, [
    el('div.cal-seg-cab', {}, [el('b', { text: x.nombre }), el('button.cal-quitar', { type: 'button', 'aria-label': t('Dejar de seguir a {nombre}', { nombre: x.nombre }), onclick: quitar, text: '×' })]),
    x.estado === 'termino' ? null : el('p.cal-seg-peso', {}, [el('b.num', { text: x.kg ? kgTxt(x.kg) : '—' }), el('small', { text: ` kg · ${t(C.LEVANTES[x.lev])} · ${detalle(x, x.lev)}` })]),
    principal,
  ]);
}

export function calentamiento(ctx) {
  const id = ctx.params.id;
  let ids = leerSeguidos(id), ancla = { clave: '', ahora: Date.now() };
  ctx.alSalir(pulsoCuentas(ctx.raiz));
  montar(ctx, {
    titulo: 'Calentamiento', clase: 'pp-calv', envivo: 'calentamiento',
    datos: (T, meet) => {
      const vivos = T.s.vivos || {}, p = T.plataforma();
      // La hora de referencia solo se renueva cuando cambia algo del meet: entre cambios, la pantalla resta el reloj (cuenta atrás).
      const clave = JSON.stringify([ids, p, Object.entries(vivos).map(([k, v]) => [k, v?.lev, v?.sesion, v?.grupo, v?.actual?.aid, v?.actual?.n]), (meet.atletas || []).map(a => [a.id, a.estado, a.sesion, a.grupo, a.lote, a.plataforma, a.intentos]), meet.sesiones]);
      if (clave !== ancla.clave) ancla = { clave, ahora: Date.now() };
      const o = { ahora: ancla.ahora, ritmo: ritmoDe(meet) };
      o.h = horarios(meet, o);
      const sesion = sesionesDe(meet).find(s => String(s.id) === String(P.flightActual(meet, T.vivo(), p).sesion));
      const plats = T.plataformas();
      return {
        p, plats, sesionNombre: nombreSesion(sesion), ritmo: o.ritmo,
        tab: V.tablero(meet, vivos, p, o),
        otras: plats.length > 1 ? plats.map(x => { const tb = V.tablero(meet, vivos, x, o); return { nombre: x, flight: tb.flight, lev: tb.lev, quien: tb.enTarima?.nombre || tb.orden[0]?.nombre || '', prox: tb.cola[0] ? { flight: tb.cola[0].flight, inicio: tb.cola[0].inicio } : null }; }) : [],
        seg: V.seguidos(meet, vivos, ids, o),
        elegibles: (meet.atletas || []).filter(a => !C.inactivo(a) && !C.atletaTermino(a) && !ids.includes(a.id)).sort((x, y) => String(x.plataforma).localeCompare(String(y.plataforma)) || String(x.sesion).localeCompare(String(y.sesion), 'es', { numeric: true }) || String(x.grupo).localeCompare(String(y.grupo)) || String(x.nombre).localeCompare(String(y.nombre), 'es')).map(a => ({ id: a.id, nombre: a.nombre, flight: a.grupo || '', plataforma: a.plataforma || '' })),
      };
    },
    dibujar: (d, meet, { T, repintar }) => {
      const tb = d.tab, hayOrden = tb.orden.length > 0;
      const poner = l => { ids = l.slice(0, 8); guardarSeguidos(id, ids); repintar(); };
      const grupos = new Map();
      for (const a of d.elegibles) { const k = d.plats.length > 1 ? `${a.plataforma} · ${t('Flight {f}', { f: a.flight })}` : t('Flight {f}', { f: a.flight }); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(a); }
      const seguir = el('section.cal-seguir', { 'aria-label': t('Atletas seguidos') }, [
        d.seg.length ? el('ul.cal-segs', {}, d.seg.map(x => tarjetaSeguido(x, () => poner(ids.filter(i => i !== x.id))))) : null,
        d.elegibles.length ? el('label.cal-selector', {}, [el('span', { text: d.seg.length ? t('Seguir a otro atleta') : t('Seguir atleta') }), el('select', { onchange: e => { if (e.target.value) poner([...ids, e.target.value]); } }, [el('option', { value: '', text: t('Elige un atleta…') }), ...[...grupos].map(([k, l]) => el('optgroup', { label: k }, l.map(a => el('option', { value: a.id, text: a.nombre }))))])]) : null,
      ]);
      const prox = tb.cola[0], foco = tb.enTarima || tb.orden[0];
      const enTarima = el('section.cal-tarima', { 'aria-label': t('En tarima') }, [
        el('div.cal-cab', {}, [el('h2', { text: t('En tarima') }), el('p.tv-meta', { text: [d.p, d.sesionNombre, tb.flight ? t('Flight {f}', { f: tb.flight }) : '', hayOrden ? t(C.LEVANTES[tb.lev]) : '', tb.ronda != null ? t('Ronda {n}', { n: tb.ronda + 1 }) : ''].filter(Boolean).join(' · ') })]),
        tb.ultimo ? el('p.cal-ultimo', { role: 'status' }, [el('b', { text: t('Último levantamiento del flight') })]) : null,
        foco ? el('div.cal-foco', { class: tb.enTarima ? 'en-tarima' : '' }, [
          el('small.cal-et', { text: tb.enTarima ? t('En tarima') : t('Sigue') }),
          el('h3.cal-nombre', { text: foco.nombre }),
          el('div.cal-cifras', {}, [el('div.tv-kg', {}, [el('span.tv-kg-num', { text: foco.kg ? kgTxt(foco.kg) : '—' }), el('span.tv-kg-u', { text: `kg${lb(foco.kg)}` })]), el('p.cal-det', { text: detalle(foco, tb.lev) })]),
        ]) : el('p.tv-club', { text: tb.cola.length ? t('Esperando el siguiente flight') : t('Nadie con turno en este flight.') }),
        hayOrden ? el('div.cal-bloque', {}, [
          el('h3.cal-sub', { text: t('Orden de salida') }),
          el('ol.cal-orden', {}, tb.orden.map((x, i) => el('li.cal-fila', { class: x.faltan === 0 ? 'es-tarima' : x.faltan === 1 ? 'es-siguiente' : '' }, [
            el('span.cal-pos.num', { text: i + 1 }),
            el('div.cal-quien', {}, [el('b', { text: x.nombre }), el('small', { text: detalle(x, tb.lev) })]),
            el('div.cal-peso', {}, [el('b.num', { text: x.kg ? kgTxt(x.kg) : t('Sin peso') }), x.kg ? el('small', { text: 'kg' }) : null]),
            estadoSalida(x),
          ]))),
        ]) : null,
        tb.hechos.length ? el('div.cal-bloque', {}, [el('h3.cal-sub', { text: t('Ya levantaron esta ronda') }), el('ul.cal-hechos', {}, tb.hechos.map(x => el('li', { class: x.r === 1 ? 'valido' : 'nulo' }, [el('b', { text: x.nombre }), el('span.num', { text: `${kgTxt(x.kg)} kg` }), el('span.cal-marca', { text: x.r === 1 ? t('Válido') : t('Nulo') })])))]) : null,
      ]);
      const enCola = el('aside.cal-cola', { 'aria-label': t('En cola') }, [
        el('h2', { text: t('En cola') }),
        prox ? el('div.cal-reloj', {}, [
          el('small', { text: t('Flight {f} empieza en', { f: prox.flight }) }),
          el('p.cal-cuenta', {}, [cuentaViva(prox.inicio, 'cuenta', t('Por empezar'))]),
          el('small', { text: `${t('Hora estimada')} ${V.horaTxt(prox.inicio)} · ${t('{n} atletas', { n: prox.atletas })}` }),
        ]) : el('div.cal-reloj', {}, [el('small', { text: t('Último flight de esta tarima') }), tb.termina ? el('p.cal-hora', { text: `${t('Termina hacia las')} ${V.horaTxt(tb.termina)}` }) : null]),
        tb.cola.length > 1 ? el('ol.cal-flights', {}, tb.cola.slice(1).map(f => el('li', {}, [el('b', { text: t('Flight {f}', { f: f.flight }) }), el('span.num', { text: `~${V.horaTxt(f.inicio)}` }), cuentaViva(f.inicio, 'min')]))) : null,
        el('p.cal-ritmo', { text: t('Estimado con el ritmo real del meet: ~{s} s por intento. Puede variar.', { s: d.ritmo }) }),
      ]);
      const otras = d.otras.length ? el('nav.cal-tarimas', { 'aria-label': t('Plataformas') }, d.otras.map(o => el('button', { type: 'button', class: o.nombre === d.p ? 'activa' : '', 'aria-pressed': String(o.nombre === d.p), onclick: () => T.elegir(o.nombre) }, [
        el('b', { text: o.nombre }), el('small', { text: [o.flight ? t('Flight {f}', { f: o.flight }) : '', t(C.LEVANTES[o.lev]), o.quien].filter(Boolean).join(' · ') }),
        o.prox ? el('small', {}, [`${t('Flight {f} en', { f: o.prox.flight })} `, cuentaViva(o.prox.inicio, 'min')]) : null,
      ]))) : null;
      return [otras, seguir, el('div.cal-rejilla', {}, [enTarima, enCola])];
    },
  });
}

/* ---------- Luces ---------- */

export function luces(ctx) {
  montar(ctx, {
    titulo: 'Luces', clase: 'pp-luces',
    datos: (T, meet) => { const vt = vistaTarima(meet, T.vivo()); return { f: L.firmaLuces(vt.est) + vt.est.revelado, est: vt.est, resultado: vt.resultado }; },
    dibujar: d => [bloqueLuces(d.est), bloqueResultado(d.resultado)],
  });
}

/* ---------- Board ---------- */

const MARCA = { retirado: 'Retirado', no_presentado: 'No presentado' };

export function board(ctx) {
  const q = ctx.consulta;
  montar(ctx, {
    titulo: 'Board', clase: 'pp-board',
    datos: (T, meet, q) => {
      const filtro = { plataforma: '', sesion: q.get('sesion') || '', grupo: q.get('grupo') || '' };
      const flights = sesionesDe(meet).flatMap(s => [...new Set(meet.atletas.filter(a => String(a.sesion) === String(s.id)).map(a => a.grupo || ''))].sort().map(g => ({ sesion: String(s.id), grupo: g })));
      return { filas: P.filasBoard(meet, filtro, meet.formula), filtro, flights, formula: meet.formula || 'GL' };
    },
    dibujar: (d, meet, { repintar }) => {
      const sel = el('select', { 'aria-label': t('Flight'), onchange: e => { const [s, g] = e.target.value.split('|'); s ? q.set('sesion', s) : q.delete('sesion'); g ? q.set('grupo', g) : q.delete('grupo'); history.replaceState({}, '', `${location.pathname}${q.size ? `?${q}` : ''}`); repintar(); } }, [
        el('option', { value: '', text: t('Todos') }),
        ...d.flights.map(f => el('option', { value: `${f.sesion}|${f.grupo}`, text: `${t('Sesión')} ${f.sesion}${f.grupo ? ` · ${f.grupo}` : ''}`, selected: f.sesion === d.filtro.sesion && f.grupo === d.filtro.grupo })),
      ]);
      const cel = i => el('td.pp-int', { class: i.estado }, [i.kg ? kgTxt(i.kg) : '']);
      return [
        el('div.no-imprimir', {}, sel),
        el('div.pp-scroll', {}, el('table.pp-tabla', {}, [
          el('thead', {}, [el('tr', {}, [el('th', { text: t('Atleta') }), el('th', { text: t('Categoría') }), el('th.num', { text: t('Peso corporal') }),
            ...C.ORDEN_LEV.map(l => el('th', { colspan: 4, text: t(C.LEVANTES[l]) })), el('th.num', { text: t('Subtotal') }), el('th.num', { text: t('Total') }), el('th.num', { text: d.formula }), el('th.num', { text: t('Puesto') })])]),
          el('tbody', {}, d.filas.map(f => el('tr', { class: f.estado !== 'activo' ? 'inactivo' : '' }, [
            el('th', { scope: 'row' }, [f.nombre, MARCA[f.estado] ? el('small', { text: ` · ${t(MARCA[f.estado])}` }) : null]), el('td.suave', { text: f.categoria }), el('td.num', { text: f.peso ? kgTxt(f.peso) : '' }),
            ...C.ORDEN_LEV.flatMap(l => { const x = f.levs.find(v => v.lev === l); return x ? [...x.intentos.map(cel), el('td.num.pp-mejor', { text: x.mejor ? kgTxt(x.mejor) : '' })] : [el('td', { colspan: 4 })]; }),
            el('td.num', { text: f.subtotal ? kgTxt(f.subtotal) : '' }), el('td.num.pp-total', { text: f.total ? kgTxt(f.total) : '' }), el('td.num', { text: f.puntos > 0 ? fmtPuntos(f.puntos) : '' }), el('td.num', { text: f.puesto ?? '' }),
          ]))),
        ])),
      ];
    },
  });
}

/* ---------- Roster ---------- */

export function roster(ctx) {
  const { id } = ctx.params;
  const porDivision = ctx.consulta.get('vista') === 'division';
  const lista = a => el('ul.pp-roster', {}, a.map(x => el('li', { class: x.estado !== 'activo' ? 'inactivo' : '' }, [
    el('a', { href: ruta(id, `/atleta/${encodeURIComponent(x.id)}`), text: x.nombre }),
    el('span.suave', { text: [x.club, porDivision ? '' : x.categoria].filter(Boolean).join(' · ') }),
    MARCA[x.estado] ? el('small.pp-marca', { text: t(MARCA[x.estado]) }) : null,
  ])));
  montar(ctx, {
    titulo: 'Roster', clase: 'pp-roster-vista', plataformas: false,
    datos: (T, meet) => ({ horario: P.rosterPorHorario(meet), division: P.rosterPorDivision(meet) }),
    dibujar: d => [
      el('div.no-imprimir.pp-pestanas', {}, [
        boton({ texto: t('Por horario'), variante: porDivision ? 'secundario' : 'primario', tam: 'chico', href: ruta(id, '/roster') }),
        boton({ texto: t('Por división'), variante: porDivision ? 'primario' : 'secundario', tam: 'chico', href: ruta(id, '/roster?vista=division') }),
        boton({ texto: t('Imprimir'), icono: 'descargar', variante: 'secundario', tam: 'chico', onclick: () => window.print() }),
      ]),
      ...(porDivision
        ? d.division.map(g => el('section.pp-grupo', {}, [el('h2', { text: g.nombre }), lista(g.atletas)]))
        : d.horario.map(s => el('section.pp-grupo', {}, [el('h2', { text: `${t('Sesión')} ${s.id}${nombreSesion(s) ? ` · ${nombreSesion(s)}` : ''}${s.plataforma ? ` · ${s.plataforma}` : ''}` }),
          ...s.flights.map(f => el('div.pp-flight', {}, [el('h3', { text: f.flight ? t('Flight {f}', { f: f.flight }) : t('Sin flight') }), lista(f.atletas)]))])))
      , !d.horario.length ? el('p.tv-club', { text: t('Aún no hay atletas.') }) : null,
    ],
  });
}

/* ---------- Ficha pública del atleta ---------- */

export function atleta(ctx) {
  const { id, aid } = ctx.params;
  const vig = vigilante();
  let panelFans = null, repintarFicha = null;
  let reps = null; // clips de repetición de este atleta (los sube la cámara de la tarima); se piden una vez
  montar(ctx, {
    titulo: 'Atleta', clase: 'pp-ficha', plataformas: false,
    datos: (T, meet) => { vig.revisarMeet(meet); return P.fichaAtleta(meet, aid, meet.formula) || { falta: true }; }, // revisa los avisos con cada dato nuevo del canal
    dibujar: (f, meet, { repintar }) => {
      if (!repintarFicha) { repintarFicha = repintar; prepararFans(id).then(() => { vig.revisarMeet(meet); repintar(); }); } // sesión, seguidos y «me gusta» (solo en la nube)
      if (reps === null) { reps = []; listarRepeticiones(id).then(l => { reps = l.filter(x => x.aid === aid).sort((a, b) => a.lev.localeCompare(b.lev) || a.n - b.n); if (reps.length) repintar(); }); }
      if (f.falta) return el('div.tv-error', {}, errorEstado({ titulo: t('No encontramos a este atleta'), texto: t('Puede que la mesa lo haya quitado del meet.') }));
      const s = f.salida;
      return [
        el('h2.tv-nombre', { text: f.nombre }),
        el('p.tv-club', { text: [f.club, f.categoria, f.peso ? `${kgU(f.peso)}` : ''].filter(Boolean).join(' · ') }),
        MARCA[f.estado] ? el('p.pp-marca', { text: t(MARCA[f.estado]) }) : null,
        el('p.tv-meta', { text: [f.plataforma, f.sesion ? nombreSesion(f.sesion) || `${t('Sesión')} ${f.sesion.id}` : '', f.grupo ? t('Flight {f}', { f: f.grupo }) : '', f.lote ? t('Lote {n}', { n: f.lote }) : ''].filter(Boolean).join(' · ') }),
        s ? el('p.pp-salida', {}, s.pos ? t('{lev}: va en el lugar {pos} de {de}, con {kg} kg', { lev: t(C.LEVANTES[s.lev]), pos: s.pos, de: s.de, kg: kgTxt(s.kg) }) : t('{lev}: espera a que todos cumplan la ronda ({kg} kg)', { lev: t(C.LEVANTES[s.lev]), kg: kgTxt(s.kg) })) : null,
        el('table.pp-tabla', {}, [
          el('tbody', {}, f.intentos.map(l => el('tr', {}, [el('th', { scope: 'row', text: t(C.LEVANTES[l.lev]) }), ...l.intentos.map(i => el('td.pp-int', { class: i.estado, text: i.kg ? kgTxt(i.kg) : '' })), el('td.num.pp-mejor', { text: l.mejor ? kgTxt(l.mejor) : '' })]))),
        ]),
        reps?.length ? el('p.no-imprimir.pp-reps', {}, reps.map(r => el('a', { href: urlRepeticion(id, r.clave), target: '_blank', rel: 'noopener', text: t('Ver repetición · {lev} {n}', { lev: t(C.LEVANTES[r.lev]), n: r.n + 1 }) }))) : null,
        el('p.pp-resultado', {}, [el('span', { text: `${t('Total')} ` }), el('b.num', { text: fmtKg(f.total) }), f.puesto ? el('span', { text: ` · ${t('Puesto {n} de {de}', { n: f.puesto, de: f.de })}` }) : null, f.puntos > 0 ? el('span.suave', { text: ` · ${fmtPuntos(f.puntos)} ${t('puntos')}` }) : null]),
        el('p.no-imprimir.fila', {}, [botonMeGusta(id, aid, { alCambiar: repintar }), botonSeguir(id, aid, { alCambiar: () => { vig.revisarMeet(meet); repintar(); } })]),
        (panelFans ||= panelAvisos({ alCambiar: () => { panelFans = null; repintar(); } })),
        el('p.no-imprimir', {}, boton({ texto: t('Ver el meet'), variante: 'secundario', tam: 'chico', href: ruta(id) })),
      ];
    },
  });
}
