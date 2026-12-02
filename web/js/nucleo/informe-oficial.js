/* ============================================================
   OPENMEETS — Informe oficial del meet (cálculo puro, sin DOM ni red)
   De los atletas, intentos, divisiones y récords del meet saca lo que lleva el documento de resultados:
   el torneo en números, atletas por país, mejores levantadores, top 10 por fórmula, los levantamientos más pesados,
   campeones absolutos, récords batidos y podios por categoría. El PDF lo maqueta `informe-diseno.js`.
   ============================================================ */

import { ORDEN_LEV, total, mejor, puntos, pesoDe, inactivo, normalizarClase, claseDe, textoClase, recValido, etiquetaRecord, eventosDe } from './competencia.js';
import { coefEdad } from './puntajes.js';
import { edadEn } from './inscripcion.js';
import { divisionesDe, equipoCat, EQUIPOS, equipoTxt } from './federaciones.js';
import { nombreDe } from './divisiones.js';
import { NOMBRE_LEV_REC } from './records.js';

export const NOMBRE_EVENTO_INFORME = { SBD: 'Powerlifting', B: 'Solo banca', D: 'Solo peso muerto', BD: 'Push-pull', S: 'Solo sentadilla', SB: 'Sentadilla y banca', SD: 'Sentadilla y peso muerto' };
const SEXOS = ['F', 'M'];
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const numClase = c => { const m = /(\d+(?:\.\d+)?)/.exec(c || ''); return m ? Number(m[1]) + (/\+/.test(c) ? 1e4 : 0) : 1e5; };

/** Modalidad (equipamiento) como la llama la federación: raw → «Classic» en la IPF y FCLP, «Raw» en el resto; «Wraps», «Single-ply», «Multi-ply». */
export const modalidadDe = (a, federacion = '') => (equipoCat(a?.equipamiento, federacion) === 'raw' ? (/^(IPF|FCLP)$/i.test(federacion) ? 'Classic' : 'Raw') : equipoTxt(a.equipamiento, federacion));
const sexoTxt = s => (s === 'F' ? 'Mujeres' : 'Hombres');
const sexoDe = a => (a.sexo === 'F' ? 'F' : 'M');
/** ¿Compitió? Pesó y juzgaron al menos un intento. */
const compitio = a => a.estado !== 'no_presentado' && ORDEN_LEV.some(l => (a.intentos?.[l] || []).some(i => i?.r === 1 || i?.r === -1));
const grupoEdad = (a, divs) => (/^master/i.test(String(nombreDe(divs, a.division))) ? 'Masters' : nombreDe(divs, a.division) || 'Open');

/** Records derivados de los intentos marcados como récord y juzgados válidos (cuando no hay tabla de récords, p. ej. en la nube). */
export function recordsDeIntentos(meet) {
  const out = [];
  for (const a of meet.atletas || []) for (const lev of ORDEN_LEV) for (const i of (a.intentos?.[lev] || []).slice(0, 4)) {
    if (i?.r !== 1 || !(Number(i.kg) > 0) || !recValido(i.rec)) continue;
    const nivel = i.rec === true ? 'otro' : i.rec;
    out.push({ federacion: meet.federacion || '', nivel, nivelTexto: nivel === 'otro' ? etiquetaRecord(i.rec, i.recTexto) : '', sexo: sexoDe(a), division: a.division || 'Open', equipamiento: equipoCat(a.equipamiento, meet.federacion), evento: eventosDe(a),
      clase: normalizarClase(a.clase), lev, kg: Number(i.kg), atleta: a.nombre, aid: a.id, homologado: false, historial: [] });
  }
  return out;
}

/**
 * Todo lo que lleva el informe. `ext`: { records: tabla de récords del meet, inscripciones: items de inscripción }.
 * @returns {object} { meta, cifras, paises, mejores, rankings, pesados, campeones, records, podios, hayBancaDeadlift }
 */
export function calcularInforme(meet, { records = null, inscripciones = null } = {}) {
  const fed = meet.federacion || '';
  const formula = meet.formula === 'IPF' ? 'GL' : meet.formula || 'GL';
  const divs = meet.divisiones || [];
  const todos = (meet.atletas || []).filter(a => a && a.intentos);
  const activos = todos.filter(a => !inactivo(a));
  const tarima = todos.filter(compitio);
  const completos = a => eventosDe(a) === 'SBD';
  const claseTxt = a => normalizarClase(a.clase) || claseDe(a.sexo, pesoDe(a), a.division, fed) || '';
  const divisionTxt = a => nombreDe(divs, a.division) || 'Open';
  const ordenDiv = nombre => { const i = divisionesDe(fed).findIndex(d => norm(d.nombre) === norm(nombre)); return /^masters?$/i.test(nombre) ? 900 : i < 0 ? 500 : i; };
  const catDe = a => equipoCat(a.equipamiento, fed);
  const ordenMod = a => EQUIPOS.indexOf(catDe(a));

  /* ----- rankings por fórmula: una lista por sexo y modalidad (solo powerlifting completo) ----- */
  const rankings = [];
  for (const ev of ['SBD', 'B', 'D', 'BD']) for (const equip of EQUIPOS) for (const sexo of SEXOS) {
    const lista = activos.filter(a => eventosDe(a) === ev && sexoDe(a) === sexo && catDe(a) === equip)
      .map(a => ({ a, valor: puntos(a, formula), total: total(a) })).filter(x => x.valor > 0).sort((x, y) => y.valor - x.valor);
    if (!lista.length) continue;
    rankings.push({ clave: ev === 'SBD' ? `${sexo}-${equip}` : `${sexo}-${equip}-${ev}`, sexo, modalidad: modalidadDe(lista[0].a, fed), evento: ev, titulo: `${sexoTxt(sexo)} · ${modalidadDe(lista[0].a, fed)}${ev === 'SBD' ? '' : ` · ${NOMBRE_EVENTO_INFORME[ev]}`}`, n: lista.length, lista: lista.slice(0, 10), lider: lista[0], ventaja: lista[1] ? lista[0].valor - lista[1].valor : null });
  }
  const mejores = rankings.map(r => ({ clave: r.clave, titulo: r.titulo, ...r.lider, a: r.lider.a }));

  /* ----- los levantamientos más pesados por sexo ----- */
  const pesados = SEXOS.map(sexo => {
    const lista = activos.filter(a => sexoDe(a) === sexo);
    const mas = (kgDe, solo = lista) => solo.map(a => ({ a, kg: kgDe(a) })).filter(x => x.kg > 0).sort((x, y) => y.kg - x.kg || pesoDe(x.a) - pesoDe(y.a))[0] || null;
    return { sexo, S: mas(a => mejor(a, 'S')), B: mas(a => mejor(a, 'B')), D: mas(a => mejor(a, 'D')), total: mas(total, lista.filter(completos)) };
  }).filter(p => p.S || p.B || p.D || p.total);

  /* ----- campeones absolutos: por sexo, grupo de edad y modalidad (masters con coeficiente si el meet lo usa) ----- */
  const conCoef = !!meet.masterEdad;
  const campeones = SEXOS.map(sexo => {
    const m = new Map();
    for (const a of activos.filter(x => completos(x) && sexoDe(x) === sexo)) {
      const g = grupoEdad(a, divs), master = g === 'Masters';
      const valor = puntos(a, formula) * (master && conCoef ? coefEdad(edadEn(a.nacimiento, meet.fecha) ?? 0) : 1);
      if (!(valor > 0)) continue;
      const k = `${g}|${catDe(a)}`;
      if (!m.has(k)) m.set(k, { grupo: g, modalidad: modalidadDe(a, fed), orden: ordenDiv(g) * 2 + ordenMod(a), lista: [] });
      m.get(k).lista.push({ a, valor });
    }
    const grupos = [...m.values()].sort((x, y) => x.orden - y.orden).map(g => ({ titulo: `${g.grupo} · ${g.modalidad}`, top: g.lista.sort((x, y) => y.valor - x.valor).slice(0, 3) }));
    return { sexo, grupos };
  }).filter(c => c.grupos.length);

  /* ----- récords batidos ----- */
  const tabla = (records && records.length ? records : recordsDeIntentos(meet));
  const paisDe = r => (todos.find(a => a.id === r.aid || (!r.aid && norm(a.nombre) === norm(r.atleta)))?.pais || '').trim();
  const ORDEN_NIVEL = ['mundial', 'ibero', 'regional', 'otro', 'nacional'];
  const porNivel = new Map();
  for (const r of tabla) {
    const pais = paisDe(r);
    const titulo = r.nivel === 'otro' ? `otro|${r.nivelTexto || ''}` : r.nivel;
    if (!porNivel.has(titulo)) porNivel.set(titulo, []);
    porNivel.get(titulo).push({ atleta: r.atleta, pais, categoria: [r.division, `${sexoTxt(r.sexo)} ${r.clase ? textoClase(r.clase) : 'todas las clases'}`, modalidadDe({ equipamiento: r.equipamiento }, r.federacion || fed), r.evento && r.evento !== 'SBD' ? NOMBRE_EVENTO_INFORME[r.evento] || r.evento : ''].filter(Boolean).join(' · '), lev: r.lev, kg: r.kg, previo: r.historial?.[0]?.kg ?? null, previoAtleta: r.historial?.[0]?.atleta || '', homologado: r.homologado !== false, sexo: r.sexo });
  }
  const recordsAgrupados = [...porNivel.entries()].map(([k, filas]) => {
    const [nivel, extra] = k.split('|');
    return { nivel, extra: extra || '', filas: filas.sort((x, y) => (nivel === 'nacional' ? x.pais.localeCompare(y.pais, 'es') : 0) || (x.sexo === y.sexo ? 0 : x.sexo === 'F' ? -1 : 1) || x.categoria.localeCompare(y.categoria, 'es') || ['S', 'B', 'D', 'total'].indexOf(x.lev) - ['S', 'B', 'D', 'total'].indexOf(y.lev)) };
  }).sort((x, y) => ORDEN_NIVEL.indexOf(x.nivel) - ORDEN_NIVEL.indexOf(y.nivel) || x.extra.localeCompare(y.extra, 'es'));

  /* ----- podios por categoría: por sexo, evento y modalidad; filas por división y clase ----- */
  const secciones = new Map();
  for (const a of activos) {
    if (!(total(a) > 0)) continue;
    const ev = eventosDe(a), k = `${ev}|${sexoDe(a)}|${catDe(a)}`;
    if (!secciones.has(k)) secciones.set(k, { evento: ev, sexo: sexoDe(a), equip: ordenMod(a), mod: modalidadDe(a, fed), cats: new Map() });
    const s = secciones.get(k), ck = `${divisionTxt(a)}|${claseTxt(a)}`;
    if (!s.cats.has(ck)) s.cats.set(ck, { division: divisionTxt(a), clase: claseTxt(a), lista: [] });
    s.cats.get(ck).lista.push(a);
  }
  const ordenEv = ev => ['SBD', 'B', 'D', 'BD', 'S'].indexOf(ev) < 0 ? 9 : ['SBD', 'B', 'D', 'BD', 'S'].indexOf(ev);
  const podios = [...secciones.values()].sort((x, y) => ordenEv(x.evento) - ordenEv(y.evento) || SEXOS.indexOf(x.sexo) - SEXOS.indexOf(y.sexo) || x.equip - y.equip).map(s => ({
    evento: s.evento, sexo: s.sexo, titulo: `${sexoTxt(s.sexo)} · ${NOMBRE_EVENTO_INFORME[s.evento] || s.evento} ${s.mod}`,
    filas: [...s.cats.values()].sort((x, y) => ordenDiv(x.division) - ordenDiv(y.division) || x.division.localeCompare(y.division, 'es') || numClase(x.clase) - numClase(y.clase)).map(c => {
      const top = c.lista.sort((x, y) => total(y) - total(x) || (pesoDe(x) || 999) - (pesoDe(y) || 999) || (Number(x.lote) || 9999) - (Number(y.lote) || 9999)).slice(0, 3).map(a => ({ a, kg: total(a) }));
      return { division: c.division, clase: c.clase ? textoClase(c.clase) : '—', oro: top[0] || null, plata: top[1] || null, bronce: top[2] || null };
    }),
  }));

  /* ----- cifras y países ----- */
  const noCuentan = (inscripciones || []).filter(x => x.estado === 'rechazado').length;
  const inscritos = inscripciones?.length ? inscripciones.length - noCuentan : (meet.atletas || []).length;
  const pais = a => String(a.pais || '').trim();
  const dePais = new Map();
  for (const a of todos) if (pais(a)) { const k = norm(pais(a)); const e = dePais.get(k) || { pais: pais(a), compitieron: 0, inscritos: 0 }; e.inscritos++; if (compitio(a)) e.compitieron++; dePais.set(k, e); }
  const listaPaises = [...dePais.values()].sort((x, y) => y.compitieron - x.compitieron || x.pais.localeCompare(y.pais, 'es'));
  const anfitrion = listaPaises.find(p => norm(p.pais) === norm(meet.pais)) || null;
  const categorias = new Set(activos.filter(a => total(a) > 0).map(a => `${eventosDe(a)}|${sexoDe(a)}|${catDe(a)}|${divisionTxt(a)}|${claseTxt(a)}`)).size;
  const cifras = {
    inscritos, atletas: tarima.length, paises: listaPaises.length,
    entradas: todos.filter(a => !inactivo(a) || compitio(a)).reduce((s, a) => s + 1 + (a.divisionesExtra || []).length, 0), categorias, records: tabla.length,
    retirados: todos.filter(a => inactivo(a) || !compitio(a)).length, sinTotal: tarima.filter(a => !(total(a) > 0)).length,
    dias: meet.fecha && meet.fechaFin ? Math.max(1, Math.round((Date.parse(meet.fechaFin) - Date.parse(meet.fecha)) / 864e5) + 1) : 1,
  };

  return {
    meta: { nombre: meet.nombre || '', federacion: fed, sede: meet.sede || '', ciudad: meet.ciudad || '', pais: meet.pais || '', fecha: meet.fecha || '', fechaFin: meet.fechaFin || '', formula, masterCoef: conCoef, organizador: meet.organizador || '' },
    cifras, paises: { anfitrion, lista: listaPaises, inscritos }, mejores, rankings, pesados, campeones, records: recordsAgrupados,
    hayPendientes: tabla.some(r => r.homologado === false), nRecords: tabla.length, podios,
  };
}

export { NOMBRE_LEV_REC };
