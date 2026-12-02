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

export function cargadores(ctx) {
  montar(ctx, {
    titulo: 'Cargadores', clase: 'pp-carga', envivo: 'cargadores',
    datos: (T, meet) => {
      const v = T.vivo(), vt = vistaTarima(meet, v), c = P.cargadores(meet, v);
      return { hay: vt.hayAtleta, nombre: vt.nombre, lev: vt.lev, intento: vt.intento, kg: vt.kg, rack: vt.rack, combo: vt.combo, carga: vt.carga, sig: c.siguiente && { ...c.siguiente, carga: cargaDiscos(c.siguiente.kg, meet, vt.lev, (meet.atletas || []).find(x => (c.siguiente.aid ? x.id === c.siguiente.aid : x.nombre === c.siguiente.nombre))) }, cambiaPeso: c.cambiaPeso, cambiaRack: c.cambiaRack, dePeso: c.actual?.kg, deCombo: c.actual?.combo, deRack: c.actual?.rack };
    },
    dibujar: (d, meet) => [
      el('section.pp-bloque', {}, d.hay ? [
        el('p.tv-meta', { text: [t(C.LEVANTES[d.lev] || ''), d.intento ? t('{n}.º intento', { n: d.intento }) : ''].filter(Boolean).join(' · ') }),
        el('h2.tv-nombre', { text: d.nombre }),
        el('div.pp-cifras', {}, [el('div.tv-kg', {}, [el('span.tv-kg-num', { text: kgTxt(d.kg) }), el('span.tv-kg-u', { text: `kg${lb(d.kg)}` })]), d.rack ? el('div.pp-rack', {}, [el('small', { text: t('Rack') }), el('b.num', { text: d.rack }), d.combo && d.combo.modo !== 'normal' ? imagenCombo(d.combo.modo, { tam: 48 }) : null, d.combo && textoModo(d.combo, t) ? el('small', { text: textoModo(d.combo, t) }) : null]) : null]),
        cargaVisual(d.carga, { meet, grande: true }),
      ] : [el('p.tv-espera', { text: t('Esperando al siguiente atleta') })]),
      d.sig ? el('section.pp-bloque.pp-sigue', { class: d.cambiaPeso || d.cambiaRack ? 'cambia' : '' }, [
        d.hay && (d.cambiaPeso || d.cambiaRack) ? el('div.pp-cambia', { role: 'alert' }, [el('b', { text: t('Cambia') }), el('span', { text: [d.cambiaPeso ? `${kgTxt(d.dePeso)} → ${kgU(d.sig.kg)}` : '', d.cambiaRack ? `${t('Rack')} ${d.deRack || '—'} → ${d.sig.rack || '—'}${textoModo(d.sig.combo, t) ? ` (${textoModo(d.sig.combo, t)})` : ''}` : ''].filter(Boolean).join(' · ') })]) : null,
        el('p.tv-meta', { text: t('Sigue') }),
        el('h3.pp-sig-nombre', { text: d.sig.nombre }),
        el('p.pp-sig-cifras', {}, [el('b.num', { text: `${kgU(d.sig.kg)}` }), d.sig.rack ? el('span', { text: ` · ${t('Rack')} ${d.sig.rack}${textoModo(d.sig.combo, t) ? ` · ${textoModo(d.sig.combo, t)}` : ''}` }) : null]),
        cargaVisual(d.sig.carga, { meet }),
      ]) : null,
    ],
  });
}

/* ---------- Calentamiento ---------- */

export function calentamiento(ctx) {
  const fila = x => el('li.pp-cal-fila', {}, [
    el('div.pp-cal-quien', {}, [el('b', { text: x.nombre }), el('small', { text: [x.kg ? `${kgU(x.kg)}` : t('Sin peso'), x.rack ? `${t('Rack')} ${x.rack}` : '', x.combo && textoModo(x.combo, t)].filter(Boolean).join(' · ') })]),
    el('div.pp-barras', { 'aria-label': t('Barras que faltan') }, [el('b.num', { text: x.barras }), el('small', { text: x.barras === 1 ? t('barra') : t('barras') })]),
  ]);
  montar(ctx, {
    titulo: 'Calentamiento', clase: 'pp-cal', envivo: 'calentamiento',
    datos: (T, meet) => ({ ...P.calentamiento(meet, T.vivo(), T.plataforma()), sesionNombre: nombreSesion(sesionesDe(meet).find(s => String(s.id) === String(P.flightActual(meet, T.vivo(), T.plataforma()).sesion))) }),
    dibujar: d => [
      el('p.tv-meta', { text: [t(C.LEVANTES[d.lev]), d.sesionNombre, d.grupo ? t('Flight {f}', { f: d.grupo }) : ''].filter(Boolean).join(' · ') }),
      d.orden.length || d.sinPeso.length ? el('ol.pp-cal', {}, [...d.orden, ...d.sinPeso].map(fila)) : el('p.tv-club', { text: t('Nadie con turno en este flight.') }),
      d.despues.length ? el('div', {}, [el('p.tv-meta', { text: t('Ya cumplieron la ronda') }), el('ul.pp-cal.suave', {}, d.despues.map(fila))]) : null,
      d.siguiente ? el('p.pp-flight-sig', {}, [el('small', { text: t('Siguiente flight') }), el('b', { text: ` ${t('Sesión')} ${d.siguiente.sesion} · ${d.siguiente.grupo} (${d.siguiente.atletas})` })]) : null,
    ],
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
