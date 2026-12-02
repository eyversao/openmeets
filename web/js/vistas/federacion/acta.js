/* ============================================================
   OPENMEETS — Acta de resultados oficiales  (/meets/:id/acta)
   Clasificación por categoría con la firma del director técnico. Se imprime o se guarda en PDF (@media print).
   ============================================================ */

import { el, rangoFechas, numero } from '../../util.js';
import { t } from '../../i18n.js';
import { api, pedir } from '../../api.js';
import { NOMBRE_LEV_REC, nombreNivel } from '../../nucleo/records.js';
import { gruposPorDivision } from '../../nucleo/divisiones.js';
import { boton, errorEstado } from '../../ui.js';
import * as C from '../../nucleo/competencia.js';
import { equipoTxt } from '../../nucleo/federaciones.js';
import { estadoMeet } from '../../nucleo/calculo.js';

const kg = n => (n > 0 ? numero(n, { max: 2 }) : '—');

export default async function (ctx) {
  ctx.app.estilos('federacion');
  ctx.app.titulo(t('Acta de resultados'));
  const raiz = ctx.raiz;
  raiz.classList.add('fed-acta');
  let m;
  try { m = await api.meet(ctx.params.id); } catch (e) { raiz.append(el('div.contenedor', {}, errorEstado({ titulo: t('No se pudo abrir el acta'), texto: e.message }))); return; }
  const formula = m.formula === 'IPF' ? 'GL' : m.formula || 'GL';
  const conIntentos = (m.atletas || []).filter(a => a.intentos);
  const clas = [...C.clasificacion(conIntentos), ...gruposPorDivision({ ...m, atletas: conIntentos }, { oculta: true })];
  const lugar = [m.sede, m.ciudad, m.pais].filter(Boolean).join(', ');
  const firmas = el('div.acta-firmas', {}, [
    el('div.acta-firma', {}, [el('span.acta-linea'), el('span', { text: t('Director técnico') }), el('span.suave.pequeno', { text: t('Nombre y firma') })]),
    el('div.acta-firma', {}, [el('span.acta-linea'), el('span', { text: t('Fecha y sello') })]),
  ]);
  // Acta de récords: los de la tabla que salieron en este meet. Sin la tabla (nube, error) la sección no aparece.
  let recs = [];
  try { recs = ((await pedir('GET', `/api/records?meetId=${encodeURIComponent(m.id)}`)).records || []); } catch { /* sin tabla de récords */ }
  const juez = n => el('div.acta-firma', {}, [el('span.acta-linea'), el('span', { text: n }), el('span.suave.pequeno', { text: t('Nombre y firma') })]);
  const actaRecords = recs.length ? el('section.acta-cat.acta-records', {}, [
    el('h2.acta-cat-nombre', { text: t('Acta de récords') }),
    el('p.suave.pequeno', { text: t('Récords de la tabla de este servidor que se batieron en el meet.') }),
    el('table.acta-tabla', {}, [
      el('thead', {}, el('tr', {}, [t('Nivel'), t('Levantamiento'), 'kg', t('Atleta'), t('Categoría'), t('Récord anterior')].map((h, i) => el('th', { class: i === 2 ? 'num' : '', text: h })))),
      el('tbody', {}, recs.map(r => el('tr', {}, [
        el('td', { text: `${r.federacion} · ${t(nombreNivel(r))}` }), el('td', { text: t(NOMBRE_LEV_REC[r.lev]) }), el('td.num.datos', {}, el('strong', { text: kg(r.kg) })), el('td', { text: r.atleta }),
        el('td', { text: [r.division, [r.sexo === 'F' ? t('Mujeres') : t('Hombres'), r.clase ? C.textoClase(r.clase) : t('Todas las clases')].join(' '), t(equipoTxt(r.equipamiento, r.federacion)), r.evento && r.evento !== 'SBD' ? t(C.NOMBRE_MODALIDAD[r.evento] || r.evento) : ''].filter(Boolean).join(' · ') }),
        el('td', { text: r.historial?.[0] ? `${kg(r.historial[0].kg)} · ${r.historial[0].atleta}${r.historial[0].fecha ? ` · ${r.historial[0].fecha}` : ''}` : t('Primer registro') }),
      ]))),
    ]),
    el('div.acta-firmas', {}, [juez(t('Juez central')), juez(t('Juez lateral izquierdo')), juez(t('Juez lateral derecho'))]),
  ]) : null;
  raiz.append(el('div.contenedor.acta-hoja', {}, [
    el('div.acta-barra.no-imprimir', {}, [boton({ texto: t('Imprimir o guardar PDF'), icono: 'descargar', variante: 'primario', onclick: () => window.print() }), boton({ texto: t('Volver'), variante: 'fantasma', href: `/organizar/${encodeURIComponent(m.id)}/resultados` })]),
    el('header.acta-cab', {}, [
      el('p.acta-tipo', { text: t('Acta de resultados oficiales') }),
      el('h1.acta-titulo', { text: m.nombre }),
      el('p.acta-sub', { text: [m.federacion, m.fecha ? rangoFechas(m.fecha, m.fechaFin) : '', lugar].filter(Boolean).join(' · ') }),
      estadoMeet(m) === 'terminada' ? null : el('p.acta-borrador.no-imprimir', { text: t('El meet aún no está terminado: estos resultados son provisionales.') }),
    ]),
    ...(clas.length ? clas.map(g => el('section.acta-cat', {}, [
      el('h2.acta-cat-nombre', { text: g.nombre }),
      el('table.acta-tabla', {}, [
        el('thead', {}, el('tr', {}, ['#', t('Atleta'), t('Club'), t('Peso'), 'S', 'B', 'D', t('Total'), formula].map((h, i) => el('th', { class: i > 2 ? 'num' : '', text: h })))),
        el('tbody', {}, g.filas.map(({ a, puesto, total }) => el('tr', {}, [
          el('td.datos', { text: puesto ?? 'DQ' }), el('td', {}, el('strong', { text: a.nombre })), el('td', { text: a.club || '' }), el('td.num.datos', { text: kg(C.pesoDe(a)) }),
          ...C.ORDEN_LEV.map(l => el('td.num.datos', { text: (a.levantes || C.ORDEN_LEV).includes(l) ? kg(C.mejor(a, l)) : '—' })), // «—» en lo que no levanta
          el('td.num.datos', {}, el('strong', { text: total ? kg(total) : '—' })), el('td.num.datos', { text: total ? numero(C.puntos(a, formula), { dec: 2 }) : '—' }),
        ]))),
      ]),
    ])) : [el('p.suave', { text: t('Todavía no hay atletas en este meet.') })]),
    el('p.acta-pie.pequeno', { text: t('Generada por OpenMeets. Mejores intentos válidos; DQ: sin total válido. Puntos por {f}.', { f: formula }) }),
    firmas,
    actaRecords,
  ]));
  return () => raiz.classList.remove('fed-acta');
}
