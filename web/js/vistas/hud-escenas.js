/* ============================================================
   OPENMEETS — Escenas del HUD de transmisión (liquid glass)
   La franja del atleta en tarima (con su ficha) y los paneles de la regie (siguientes, clasificación, podio,
   mejor levantador, récord, pausa, patrocinadores). Los usan el HUD (/meets/:id/hud) y las miniaturas de la regie.
   Todo se dibuja en un lienzo de 1920×1080 que se escala (medidas en px en hud.css).
   ============================================================ */

import { el, puntos as fmtPuntos, iniciales } from '../util.js';
import { t } from '../i18n.js';
import * as C from '../nucleo/competencia.js';
import * as L from '../nucleo/luces-estado.js';
import * as R from '../nucleo/reloj.js';
import { logoActual } from '../nucleo/regie.js';
import { peleaPodio } from '../nucleo/pelea-podio.js';
import { bloqueLuces, nodoReloj } from './pantalla.js';
import { barraVisual, franjaDiscos, coloresDe } from './barra-visual.js';

const coma = n => String(Math.round(Number(n) * 100) / 100).replace('.', ',');
const sis = f => (f === 'IPF' ? 'GL' : f);
const ABREV = { S: 'SQ', B: 'BP', D: 'DL' };
const ordinal = n => `${n}.º`;

/* ---------- Banderas (franjas planas en CSS; si no se conoce el país, su código) ---------- */
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const PAISES = { 'costa rica': 'cri', cri: 'cri', cr: 'cri' };
for (const [k, nombres] of Object.entries({
  col: 'colombia col co', ven: 'venezuela ven ve', arg: 'argentina arg ar', chi: 'chile chi chl cl', mex: 'mexico mex mx',
  per: 'peru per pe', ecu: 'ecuador ecu ec', bol: 'bolivia bol bo', esp: 'espana spain esp es',
})) for (const w of nombres.split(' ')) PAISES[w] = k;

export function bandera(pais, chica = false) {
  if (!pais) return null;
  const k = PAISES[norm(pais)];
  return k ? el('span.om-flag', { class: `${k}${chica ? ' sm' : ''}`, title: pais }) : el('span.om-pais', { text: norm(pais).replace(/[^a-z]/g, '').slice(0, 3).toUpperCase() });
}

/** Cambia el texto de un número cifra a cifra: las que cambian entran con un pequeño salto (como el reloj de iOS). */
export function cifras(nodo, texto) {
  const prev = nodo._t ?? '';
  if (prev === texto) return;
  nodo._t = texto;
  const viejos = [...nodo.children];
  nodo.replaceChildren(...[...texto].map((c, i) => (prev.length === texto.length && prev[i] === c && viejos[i] ? viejos[i] : el('span.om-dig', { class: prev ? 'nuevo' : '', text: c }))));
}

/** Celda de intento: válido, nulo (tachado), en tarima, declarado o vacío. */
function celda({ kg = 0, r = null } = {}, { n = 0, ya = false, chica = false } = {}) {
  const clase = ya && r == null ? 'ya' : r === 1 ? 'ok' : r === -1 ? 'no' : kg > 0 ? 'pend' : 'vac';
  return el(chica ? 'span.om-c' : 'span.om-celda', { class: clase }, [!chica && n ? el('small', { text: String(n) }) : null, el('span', { text: kg > 0 ? coma(kg) : '—' })]);
}

const CIRC = 2 * Math.PI * 48;
const anillo = () => el('svg', { viewBox: '0 0 112 112', 'aria-hidden': 'true' }, [el('circle.om-pista', { cx: 56, cy: 56, r: 48 }), el('circle.om-avance', { cx: 56, cy: 56, r: 48 })]);
const flecha = () => el('svg.om-flecha', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [el('path', { d: 'M4 12h15M13 6l6 6-6 6' })]);
const visto = () => el('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [el('path', { d: 'M5 12.5l4.5 4.5L19 7.5' })]);
const trofeo = () => el('svg.om-trofeo', { viewBox: '0 0 24 24', 'aria-hidden': 'true', html: '<path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/>' });

/** Puesto en la serif de la marca; del 1.º al 3.º va en un chip de medalla oro, plata o bronce. */
const puesto = n => (!n ? el('span.om-pto', { text: '—' }) : n <= 3 ? el('span.om-medalla', { class: `p${n}`, text: ordinal(n) }) : el('span.om-pto', { text: ordinal(n) }));

/* ---------- Franja del atleta ---------- */

/**
 * Franja del atleta en tarima. `pintar(vt, meet)` la actualiza sin repintar lo que no cambió; `visible` la oculta con transición;
 * `tic(ahora)` mueve el anillo del reloj; `ficha(si)` enseña la tarjeta de presentación sobre la franja.
 */
export function crearFranjaAtleta(pos) {
  const zId = el('section.lg.claro.om-id'), zInt = el('section.lg.om-int'), zCarga = el('section.lg.om-carga');
  const zProy = el('section.lg.om-proy'), zReloj = el('section.lg.om-reloj');
  const ring = anillo(), reloj = nodoReloj('om-reloj-txt');
  zReloj.append(el('div.om-anillo', {}, [ring, reloj, el('small', { text: t('Reloj') })]));
  const fila = el('div.om-fila', {}, [zId, zInt, zCarga, zProy, zReloj]);
  [zId, zInt, zCarga, zProy, zReloj].forEach((z, i) => z.style.setProperty('--i', String(i)));
  const zLuces = el('div.lg.cap.om-luces'), zTop = el('div.om-fr-top'), zFicha = el('div.om-ficha-capa');
  const franja = el('section.hud', { class: `${pos} fuera`, 'aria-live': 'polite' }, [zFicha, zTop, zLuces, fila]);
  // Repinta una zona solo si cambió su firma; el contenido nuevo entra con un fundido corto (.om-cambia).
  const poner = (z, f, hacer) => { if (z._f === f) return; const primera = z._f === undefined; z._f = f; z.replaceChildren(...[].concat(hacer()).filter(Boolean)); if (!primera) { z.classList.remove('om-cambia'); void z.offsetWidth; z.classList.add('om-cambia'); } };
  let rl = null, vtUlt = null;

  const api = {
    franja,
    pintar(vt, meet = null) {
      if (!vt.hayAtleta) return;
      vtUlt = vt;
      const dec = vt.estado === 'decision' && vt.resultado ? vt.resultado : null;
      franja.classList.toggle('decision', !!dec);

      poner(zTop, JSON.stringify([vt.categoria, vt.levNombre, vt.intento, vt.rack, vt.recFase, vt.recEtiqueta]), () => [
        el('span.lg.cap.om-chip', { text: [vt.categoria, vt.levNombre && t(vt.levNombre), vt.intento ? t('{n}.º intento', { n: vt.intento }) : '', vt.rack ? `${t('Rack')} ${vt.rack}` : ''].filter(Boolean).join(' · ') }),
        vt.recFase ? el('span.lg.rojo.cap.om-chip.om-rec', { class: vt.recFase }, [el('i'), vt.recFase === 'no' ? t('NO RÉCORD') : vt.recNivel === 'otro' ? vt.recEtiqueta : t(vt.recEtiqueta)]) : null,
      ]);

      // La foto va solo en la ficha centrada; la franja lleva siempre bandera y nombre.
      poner(zId, JSON.stringify([vt.nombre, vt.club, vt.pais, vt.peso]), () => [
        el('div.om-id-top', {}, [bandera(vt.pais), el('b.om-nombre', { text: vt.nombre })]),
        el('div.om-sub', {}, [el('span', { text: vt.club || '' }), vt.peso ? el('span.om-pc', { text: `${t('PC')} ${coma(vt.peso)}` }) : null]),
      ]);

      // En la decisión, el intento juzgado ya se pinta con su resultado aunque la mesa aún no lo haya guardado.
      const intentos = (vt.intentos.length ? vt.intentos : [{}, {}, {}]).map((x, k) => (dec && k === vt.intento - 1 && x.r == null ? { ...x, kg: x.kg || vt.kg, r: dec.clase === 'valido' ? 1 : -1 } : x));
      poner(zInt, JSON.stringify([vt.lev, intentos, vt.intento]), () => [
        el('span.eti', { text: t(vt.levNombre || '') }),
        el('div.om-celdas', {}, intentos.map((x, k) => celda(x, { n: k + 1, ya: k === vt.intento - 1 }))),
      ]);

      // Bloque central: la barra cargada; en la decisión, el veredicto en cristal verde o rojo.
      zCarga.classList.toggle('verde', dec?.clase === 'valido');
      zCarga.classList.toggle('rojo', dec?.clase === 'nulo');
      const c = vt.carga || { discos: [], barra: 20, collar: 0, sobra: 0 };
      poner(zCarga, dec ? `d${JSON.stringify(dec)}${L.firmaLuces(vt.est)}` : `c${JSON.stringify(c)}`, () => {
        if (dec) {
          const blancas = C.POSICIONES.filter(([p]) => vt.est.luces[p] === 'blanca').length;
          return [
            el('div.om-ver', {}, [el('span.eti', { text: `${t('Decisión')} ${blancas} – ${3 - blancas}` }), el('b.om-ver-txt', { text: t(dec.texto) })]),
            el('div.om-ver-lado', {}, [el('span.om-check', {}, dec.clase === 'valido' ? visto() : el('b', { text: '×' })), dec.rec ? el('b', { text: t(dec.rec === 'RÉCORD' ? 'RÉCORD' : 'No récord') }) : null]),
          ];
        }
        return [
          barraVisual(c.discos, { seguro: c.collar > 0, colores: coloresDe(meet) }),
          el('div.om-carga-col', {}, [
            el('div.om-kg', {}, [el('b.om-kg-num'), el('small', { text: 'kg' }), el('em', { text: c.collar > 0 ? t('Barra {kg} kg + collarines {c} kg', { kg: coma(c.barra), c: coma(c.collar) }) : t('Barra {kg} kg, sin collarines', { kg: coma(c.barra) }) })]),
            c.discos.length ? franjaDiscos(c.discos, { colores: coloresDe(meet) }) : el('p.om-sola', { text: t('Barra sola') }),
          ]),
        ];
      });
      const num = zCarga.querySelector('.om-kg-num');
      if (num) cifras(num, coma(vt.kg));

      // Derecha: si es válido, cómo queda; tras la decisión (o sin pronóstico), el puesto.
      const p = dec ? null : vt.proyeccion;
      // Si el intento, de salir válido, cambia el top 3 de su categoría, el bloque se marca «Por el podio».
      const podio = !!(p && meet?.atletas && peleaPodio(meet.atletas, vt.aid, vt.lev, vt.intento - 1, vt.kg));
      zProy.classList.toggle('podio', podio);
      poner(zProy, JSON.stringify([p, vt.puesto, vt.totalActual, podio]), () => {
        if (!p) {
          const dets = [vt.puesto ? t('de {n}', { n: vt.puesto.de }) : '', vt.totalActual ? `${t('Subtotal')} ${coma(vt.totalActual)}` : ''].filter(Boolean);
          return [el('span.eti', { text: t('Puesto') }), el('div.om-pry', {}, [puesto(vt.puesto?.n)]), el('div.om-dets', {}, dets.map(x => el('span', { text: x })))];
        }
        const cambia = p.antes && p.antes !== p.despues;
        return [
          el('span.eti', {}, [podio ? el('i') : null, podio ? t('Por el podio') : t('Si es válido')]),
          el('div.om-pry', {}, cambia ? [el('span.om-pto.antes', { text: ordinal(p.antes) }), flecha(), puesto(p.despues)] : [puesto(p.despues), el('span.om-mant', { text: t('Se mantiene') })]),
          el('div.om-dets', {}, [el('span', { text: t('de {n}', { n: p.de }) })]),
        ];
      });
      zProy.hidden = !p && !vt.puesto;

      rl = vt.reloj; reloj.poner(vt.reloj);

      // Luces: cápsula sobre la franja en cuanto se revelan.
      zLuces.classList.toggle('on', !!vt.est.revelado);
      poner(zLuces, L.firmaLuces(vt.est) + vt.est.revelado, () => (vt.est.revelado ? bloqueLuces(vt.est, { grandes: false }) : null));
      api.tic();
    },
    tic(ahora = Date.now()) {
      if (!rl) return;
      const ms = R.restante(rl, ahora), dur = rl.duracion || 60000;
      ring.lastChild.style.strokeDashoffset = String(CIRC * (1 - Math.max(0, Math.min(1, ms / dur))));
      zReloj.classList.toggle('fin', rl.estado === 'corre' && ms <= 10000);
      zReloj.classList.toggle('corre', rl.estado === 'corre');
    },
    /** Tarjeta de presentación en lugar de la franja (unos segundos al llamar al atleta); la franja se aparta mientras tanto. */
    ficha(si) {
      // Se rehace si cambian sus datos (p. ej. el vivo llegó antes que el meet).
      const f = si && vtUlt ? JSON.stringify([vtUlt.nombre, vtUlt.club, vtUlt.pais, vtUlt.categoria, vtUlt.peso, vtUlt.edad, vtUlt.lote, vtUlt.foto, vtUlt.mejores, vtUlt.aperturas, vtUlt.totalActual]) : '';
      if (f && zFicha._f !== f) { zFicha._f = f; zFicha.replaceChildren(construirFicha(vtUlt)); }
      zFicha.classList.toggle('on', !!si); franja.classList.toggle('con-ficha', !!si);
      if (!si) setTimeout(() => { if (!zFicha.classList.contains('on')) { zFicha.replaceChildren(); zFicha._f = ''; } }, 700);
    },
    visible(si) { franja.classList.toggle('fuera', !si); if (!si) api.ficha(false); },
  };
  return api;
}

/** Ficha del atleta: foto o iniciales y sus datos, cada uno en su cristal (se ve el fondo detrás). */
export function construirFicha(vt) {
  const dato = (e, v) => el('div.lg.fino.om-caja', {}, [el('span.eti', { text: t(e) }), el('b', { text: v || '—' })]);
  const marca = (e, v, claro) => el('div.lg.om-caja.om-marca', { class: claro ? 'claro' : 'fino' }, [el('span.eti', { text: e }), el('b', { text: v > 0 ? coma(v) : '—' })]);
  const ultima = vt.categoria.split(' · ').slice(-1)[0], clase = ultima.match(/[−-]?\d+(?:[.,]\d+)?\+?\s*kg/i)?.[0] || ultima; // solo la clase: el sexo ya va en la etiqueta
  return el('div.om-ficha', {}, [
    el('div.lg.om-ficha-foto', {}, [
      vt.foto ? el('img', { src: vt.foto, alt: '', decoding: 'async', referrerpolicy: 'no-referrer' }) : el('span.om-ini', { text: iniciales(vt.nombre) }),
      bandera(vt.pais),
      vt.lote !== '' && vt.lote != null ? el('span.lg.acento.cap.om-lote', { text: `${t('Lote')} ${vt.lote}` }) : null,
    ]),
    el('div.lg.fino.om-ficha-datos', {}, [
      el('b.om-ficha-nombre', { text: vt.nombre }),
      el('div.om-ficha-club', {}, [bandera(vt.pais, true), el('span', { text: [vt.club, vt.pais].filter(Boolean).join(' · ') })]),
      el('div.om-rej', {}, [dato('Categoría', clase), dato('Equipamiento', t(vt.equipo)), dato('Edad', vt.edad != null ? t('{n} años', { n: vt.edad }) : ''), dato('Peso corporal', vt.peso ? `${coma(vt.peso)} kg` : '')]),
      el('span.eti', { text: t('Mejores de hoy') }),
      el('div.om-rej', {}, [...C.ORDEN_LEV.filter(l => !vt.mejores || l in vt.mejores).map(l => marca(t(C.LEVANTES[l]), vt.mejores?.[l])), marca(t('Total'), vt.totalActual, true)]),
      el('div.lg.fino.om-hoy', {}, [el('span.eti', { text: t('Abre') }), ...C.ORDEN_LEV.filter(l => vt.aperturas?.[l]).map(l => el('span', {}, [el('span', { text: ABREV[l] }), coma(vt.aperturas[l])]))]),
    ]),
  ]);
}

/* ---------- Paneles de la regie ---------- */

const cab = (titulo, sub) => el('header.om-cab', {}, [el('span.lg.cap.om-tit', {}, [trofeo(), t(titulo)]), sub ? el('span.lg.acento.cap.om-cat', { text: sub }) : null]);

/** Tabla de clasificación con los intentos por color, medallas y quién está en tarima. */
function tabla(d) {
  const cols = `62px minmax(0, 1fr) 70px ${d.levs.map(() => 'repeat(3, 86px)').join(' 8px ')} 110px 90px`;
  const sep = i => (i < d.levs.length - 1 ? [''] : []);
  const cabeza = el('div.om-tr.h', { style: `grid-template-columns:${cols}` }, [t('Pos'), t('Atleta'), t('PC'), ...d.levs.flatMap((l, i) => [...[1, 2, 3].map(n => `${ABREV[l]}${n}`), ...sep(i)]), t('Total'), sis(d.formula)].map(x => el('span', { text: x })));
  const filas = d.filas.map((f, i) => el('div.om-tr', { class: f.id === d.actual ? 'actual' : '', style: `grid-template-columns:${cols};--i:${i}` }, [
    el('span.om-pos', { class: f.puesto <= 3 ? `p${f.puesto}` : '', text: String(f.puesto) }),
    el('span.om-atl', {}, [bandera(f.pais, true), el('span', {}, [el('b', { text: f.nombre }), el('small', {}, [f.club, f.id === d.actual ? el('span.om-entarima', { text: t('En tarima') }) : null])])]),
    el('span.om-pc', { text: f.peso ? coma(f.peso) : '—' }),
    ...d.levs.flatMap((l, li) => [...[0, 1, 2].map(n => celda(f.celdas[li * 3 + n], { chica: true, ya: d.ya?.aid === f.id && d.ya.i === li * 3 + n })), ...sep(li).map(() => el('span'))]),
    el('span.om-tot', { text: f.total > 0 ? coma(f.total) : '—' }),
    el('span.om-gl', { text: f.puntos > 0 ? fmtPuntos(f.puntos) : '—' }),
  ]));
  return el('div.lg.oscuro.om-tabla', {}, [cabeza, ...filas]);
}

/** Panel de una escena con sus datos (de `datosEscena`). Devuelve null si no hay nada que enseñar. `ahora` rige la rotación de logos. */
export function construirEscena(id, d, pos = 'abajo', ahora = Date.now()) {
  if (!d) return null;
  const caja = (clase, hijos) => el('section', { class: `hud-panel ${clase} ${pos}` }, hijos);
  switch (id) {
    case 'siguientes': {
      const [p, ...resto] = d.filas;
      return caja('om-rail lg oscuro', [
        el('header.om-rail-cab', {}, [el('b', { text: t('Próximos en tarima') }), d.sub ? el('span.eti', { text: t(d.sub) }) : null]),
        el('div.lg.claro.om-prox', {}, [
          el('span.om-prox-nom', {}, [bandera(p.pais), el('span', { text: p.nombre })]), el('b.om-prox-kg', { text: p.kg ? coma(p.kg) : '—' }),
          el('span.om-prox-meta', { text: [p.n ? t('{n}.º intento', { n: p.n }) : '', p.club].filter(Boolean).join(' · ') }), el('span.om-ahora', { text: t('Siguiente') }),
        ]),
        resto.length ? el('ol.om-rail-lista', {}, resto.map((f, i) => el('li', { style: `--i:${i + 1}` }, [el('span.om-i', { text: String(i + 2) }), bandera(f.pais, true) || el('span'), el('b', { text: f.nombre }), el('span.om-rail-kg', { text: f.kg ? coma(f.kg) : '—' }), el('span.om-at', { text: f.n ? `${f.n}.º` : '' })]))) : null,
      ]);
    }
    case 'clasif': case 'podio':
      return caja('om-clasif', [cab(d.titulo, d.sub), tabla(d), el('div.lg.cap.om-leyenda', {}, [['ok', 'Válido'], ['no', 'Nulo'], ['pend', 'Declarado'], ['ya', 'En tarima']].map(([c, x]) => el('span', {}, [el('i', { class: c }), t(x)])))]);
    case 'mejor': return caja('om-mejor', [cab(d.titulo, sis(d.formula)), el('div.om-mejor-dos', {}, [[t('Mejor levantadora'), d.F], [t('Mejor levantador'), d.M]].filter(x => x[1]).map(([r, x], i) => el('div.lg.om-mejor-c', { style: `--i:${i + 1}` }, [
      el('span.eti', { text: r }), el('b.om-mejor-nom', { text: x.nombre }), x.club ? el('span.om-det', { text: x.club }) : null,
      el('div.om-mejor-num', {}, [el('b', { text: fmtPuntos(x.valor) }), el('small', { text: sis(d.formula) }), el('span', { text: `${coma(x.total)} kg` })]),
    ])))]);
    case 'record': return caja('om-record lg rojo', [
      el('span.om-rec-s', { text: d.etiqueta === 'RÉCORD' || /^RÉCORD /.test(d.etiqueta) ? t(d.etiqueta) : d.etiqueta }),
      el('span.om-rec-d', {}, [el('span', { text: [t(C.LEVANTES[d.lev] || ''), d.nombre].filter(Boolean).join(' · ') }), el('b', { text: `${coma(d.kg)} kg` })]),
    ]);
    case 'pausa': return caja('om-pausa lg', [el('p.om-pausa-txt', { text: t(d.texto) })]);
    case 'patro': {
      const logo = logoActual(d.logos, d.seg, ahora);
      return caja('om-patro lg', [el('span.eti', { text: t('Con el apoyo de') }), el('span.om-logo', {}, el('img', { src: logo, alt: t('Patrocinador'), decoding: 'async' }))]);
    }
    default: return null;
  }
}

/* ---------- Pelea por el podio ---------- */

const ALTO_FILA = 76; // px; igual que .om-pp-fila en hud.css

/**
 * Panel «Podio · categoría» con el top 3 tras un intento válido (de `peleaPodio`). Las filas nacen en su puesto anterior y,
 * con `.entra`, suben o bajan a su puesto nuevo (FLIP con transform); los totales ruedan con `cifras()`. Devuelve { nodo, anima }:
 * `anima()` lo llama el HUD cuando el panel ya está visible. Sin `anima` (miniaturas) queda ya en el orden final.
 */
export function construirPodioPelea(d, pos = 'abajo') {
  const hay = d.filas.length;
  // Puesto de partida de cada fila: el suyo anterior si estaba en el top 3; quien venía de fuera arranca justo debajo.
  const prev = d.filas.filter(f => f.antes && f.antes <= 3).length;
  const ini = f => (f.antes && f.antes <= 3 ? f.antes - 1 : prev);
  const filas = d.filas.map((f, i) => {
    const sube = f.antes == null || f.antes > f.despues, baja = f.antes != null && f.antes < f.despues, fuera = !f.despues || f.despues > 3;
    const delta = f.antes && f.despues ? Math.abs(f.antes - f.despues) : 0;
    const num = el('b.om-pp-tot');
    cifras(num, coma(f.totalAntes || f.total));
    const cambio = sube !== baja ? el('span.om-pp-cambio', { class: sube ? 'sube' : 'baja' }, [
      el('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [el('path', { d: sube ? 'M12 19V5M5 12l7-7 7 7' : 'M12 5v14M5 12l7 7 7-7' })]),
      delta ? el('b', { text: `${sube ? '+' : '−'}${delta}` }) : null,
    ]) : null;
    const nodo = el('li.om-pp-fila', { class: `${f.aid === d.quien ? 'quien' : ''} ${fuera ? 'fuera' : ''} ${ini(f) >= 3 ? 'ini-fuera' : ''}`, style: `--y0:${ini(f) * ALTO_FILA}px;--y1:${i * ALTO_FILA}px;--i:${i}` }, [
      el('span.om-pos', { class: f.despues && f.despues <= 3 ? `p${f.despues}` : '', text: String(f.despues || '—') }),
      bandera(f.pais, true) || el('span'),
      el('span.om-pp-nom', {}, [el('b', { text: f.nombre }), el('small', { text: f.club })]),
      cambio, num,
    ]);
    return { nodo, num, f };
  });
  const lista = el('ol.om-pp-lista', { style: `height:${hay * ALTO_FILA}px` }, filas.map(x => x.nodo));
  const nodo = el('section', { class: `hud-panel om-pelea lg oscuro ${pos}` }, [
    el('header.om-pp-cab', {}, [el('span.eti', { text: t('Podio') }), el('b', { text: d.categoria })]),
    lista,
  ]);
  /** Lanza el movimiento: cada fila pasa de su puesto anterior al nuevo y su total rueda hasta el valor nuevo. */
  const anima = () => { nodo.classList.add('mueve'); filas.forEach(x => cifras(x.num, coma(x.f.total))); };
  return { nodo, anima };
}

/* ---------- Resumen al terminar un levantamiento de un flight ---------- */

/**
 * Panel «Resumen · Flight A · Sentadilla» (de `resumenFlight`): por categoría, el top 3 con su mejor marca y su subtotal (o total),
 * y 3 datos del flight. Las cifras nacen en ceros y ruedan con `anima()` (que llama el HUD cuando el panel ya entró).
 */
export function construirResumenFlight(d, pos = 'abajo') {
  const rodar = [];
  const num = (clase, texto) => { const n = el(`b.${clase}`); cifras(n, texto.replace(/\d/g, '0')); rodar.push(() => cifras(n, texto)); return n; };
  const cats = d.categorias.slice(0, 6), cols = Math.min(cats.length, 3);
  let k = 0;
  const tarjetas = cats.map(c => el('div.lg.fino.om-rs-cat', {}, [
    el('span.eti', { text: c.nombre }),
    el('ol.om-rs-lista', {}, c.filas.map(f => el('li.om-rs-fila', { class: f.puesto === 1 ? 'primero' : '', style: `--i:${++k}` }, [
      el('span.om-pos', { class: `p${f.puesto}`, text: String(f.puesto) }),
      bandera(f.pais, true) || el('span'),
      el('span.om-pp-nom', {}, [el('b', { text: f.nombre }), el('small', { text: f.club })]),
      el('div.om-rs-num', {}, [el('div', {}, [num('om-rs-mejor', coma(f.mejor)), el('small', { text: 'kg' })]), el('span', { text: `${d.final ? t('Total') : t('Subtotal')} ${coma(f.subtotal)}` })]),
    ]))),
  ]));
  const D = d.datos;
  const dato = (e, valor, sub, bola) => el('div.lg.fino.om-rs-dato', { style: `--i:${++k}` }, [el('span.eti', { text: e }), valor, el('span.om-rs-sub', {}, [bola || null, el('span', { text: sub })])]);
  const mejor = D.mejor && el('div.om-rs-v', {}, [num('om-rs-n', coma(D.mejor.kg)), el('small', { text: 'kg' })]);
  const datos = [
    mejor ? dato(t('Mejor marca'), mejor, D.mejor.nombre, bandera(D.mejor.pais, true)) : null,
    dato(t('Válidos'), el('div.om-rs-v', {}, [num('om-rs-n', String(D.pct)), el('small', { text: '%' })]), t('{v} de {n} intentos', { v: D.validos, n: D.intentos })),
    D.records ? dato(t('Récords'), el('div.om-rs-v', {}, [num('om-rs-n', String(D.records))]), t('en el flight')) : dato(t('Atletas'), el('div.om-rs-v', {}, [num('om-rs-n', String(D.atletas))]), t('en el flight')),
  ].filter(Boolean);
  const flight = d.grupo ? t('Flight {f}', { f: d.grupo }) : d.sesion ? t('Sesión {s}', { s: d.sesion }) : '';
  const nodo = el('section', { class: `hud-panel om-resumen lg oscuro ${pos}`, style: `width:${Math.max(800, cols * 500 + (cols - 1) * 16 + 24)}px` }, [
    el('header.om-cab', {}, [el('span.lg.cap.om-tit', {}, [trofeo(), [t('Resumen'), flight, t(d.levNombre)].filter(Boolean).join(' · ')])]),
    el('div.om-rs-cats', { style: `grid-template-columns:repeat(${cols}, minmax(0, 1fr))` }, tarjetas),
    el('div.om-rs-datos', { style: `grid-template-columns:repeat(${datos.length}, minmax(0, 1fr))` }, datos),
  ]);
  return { nodo, anima: () => rodar.forEach(f => f()) };
}
