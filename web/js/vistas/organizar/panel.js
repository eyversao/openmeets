/* ============================================================
   OPENMEETS — Pestaña «Panel» (/organizar/:id/panel): todo lo esencial del meet en una sola pantalla
   Cabecera de estado (progreso, hora de fin, avisos), una tarjeta por tarima (atleta, peso, reloj, veredicto, siguientes,
   puestos) y la tabla maestra editable en línea (como una hoja de cálculo) con podios y últimos eventos al lado.
   En el teléfono la tabla pasa a tarjetas por atleta y se edita en una hoja inferior.
   Edita con las mismas reglas que Atletas, Pesaje y la rejilla de la Mesa (panel-logica.js) y guarda con st.ponerAtleta.
   ============================================================ */

import { el, reemplazar, clonar, hora } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, pildora, pildoraEstadoMeet, campo, hoja, modal, menuContextual, confirmar, toast, vacio, icono } from '../../ui.js';
import { estadoMeet } from '../../nucleo/calculo.js';
import { alertasGlobales } from '../../nucleo/federacion.js';
import { problemas } from '../../nucleo/herramientas.js';
import { clasesDe } from '../../nucleo/federaciones.js';
import { ESCENAS } from '../../nucleo/regie.js';
import { registro, textoAtajo } from '../../nucleo/comandos.js';
import * as C from '../../nucleo/competencia.js';
import * as R from '../../nucleo/reloj.js';
import * as P from './panel-logica.js';
import { enlaceExterno, pedirValor } from './comun.js';

const TONO = { activa: 'ok', parada: 'mal', espera: 'info', terminada: 'senal', 'sin-datos': 'aviso' };
const TEXTO = { activa: 'En marcha', parada: 'Parada', espera: 'En espera', terminada: 'Terminada', 'sin-datos': 'Sin datos' };
const LEV = { S: 'Sentadilla', B: 'Banca', D: 'Peso muerto' };

/**
 * Comandos del panel para el registro de comandos (nucleo/comandos.js): atajos de una tecla mientras el panel está a la vista.
 * «/» y «?» son de la paleta global (que también encuentra atletas), por eso aquí la búsqueda de la tabla es «b».
 * `ejecutar(id)` actúa sobre el panel abierto; `activo()` lo limita a cuando es la pestaña visible.
 */
export function atajosPanel({ ejecutar = () => {}, activo = () => true } = {}) {
  const c = (id, atajo, titulo, icono) => ({ id: `panel:${id}`, grupo: 'acciones', titulo: t(titulo), atajo, icono, vista: t('Panel'), activo, ejecutar: () => ejecutar(id) });
  return [
    c('buscar', 'b', 'Buscar en la tabla de atletas', 'buscar'),
    c('filtros', 'f', 'Filtrar la tabla (flight, categoría, estado)', 'ajustes'),
    c('columnas', 'c', 'Mostrar u ocultar columnas', 'ajustes'),
    c('avisos', 'a', 'Ver los avisos del meet', 'alerta'),
  ];
}
const AYUDA_TABLA = [
  ['Enter · F2 · doble clic', 'Editar la celda'], ['Flechas · Tab', 'Moverse por la tabla'], ['Escribir', 'Reemplaza el valor y edita'], ['Enter / Tab', 'Guardar y bajar / ir a la derecha'],
  ['Esc', 'Cancelar la edición'], ['v · n', 'Marcar el intento válido · nulo'], ['m · clic derecho', 'Menú del intento o del atleta'], ['Supr', 'Vaciar la celda'],
];

const leerPref = id => { try { return JSON.parse(localStorage.getItem(`openmeets.panel.${id}`) || '{}'); } catch { return {}; } };
const guardarPref = (id, v) => { try { localStorage.setItem(`openmeets.panel.${id}`, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const movil = () => matchMedia('(max-width: 899px)').matches;
const claseExtra = (nodo, c) => { nodo.classList.add(...c.split(' ')); return nodo; };
const coma = n => String(n ?? '').replace('.', ',');

export function montar(st) {
  st.ctx.app.estilos('panel');
  const miId = `panel-${Math.random().toString(36).slice(2, 8)}`;
  const pref = leerPref(st.id);
  pref.ocultas ||= [];
  const f = { texto: '', flight: '', categoria: '', estado: 'todos', plataforma: '' };
  const sel = { id: null, col: null };
  const regies = { ...(st.meet.regie || {}) };
  let edit = null, activo = false, pendiente = false, toastPrev = null, filasActuales = [], timer = 0, modoMovil = movil();
  const filasCache = new Map();   // id → { tr, firma }

  /* ---------- armazón ---------- */
  const cab = el('header.pn-cab');
  const tarimas = el('section.pn-tarimas', { 'aria-label': t('Tarimas') });
  const barra = el('div.pn-barra-tabla');
  const cuerpoTabla = el('tbody');
  const cabTabla = el('thead');
  const tabla = el('table.pn-tabla', { role: 'grid', 'aria-label': t('Atletas del meet') }, [cabTabla, cuerpoTabla]);
  const scroll = el('div.pn-scroll', { tabindex: '0', 'aria-label': t('Tabla de atletas: usa las flechas y Enter para editar') }, tabla);
  const tarjetas = el('div.pn-tarjetas');
  const vacioNodo = el('div.pn-vacio');
  const podios = el('div.pn-lista');
  const eventos = el('ol.pn-lista.pn-eventos');
  const lateral = el('aside.pn-lateral', {}, [
    el('section.pn-caja', {}, [el('h3.pn-titulo', { text: t('Podio en vivo') }), podios]),
    el('section.pn-caja.pn-caja-eventos', {}, [el('h3.pn-titulo', { text: t('Últimos eventos') }), eventos]),
  ]);
  const caja = el('section.pn-caja.pn-tabla-caja', {}, [barra, scroll, tarjetas, vacioNodo]);
  const raiz = el('div.pn', {}, [cab, tarimas, el('div.pn-cuerpo', {}, [caja, lateral])]);
  const datalist = el('datalist', { id: `pn-clases-${miId}` });
  raiz.append(datalist);

  const vivoDe = p => st.vivos[p] || st.meet.vivo?.[p] || null;
  const plataformas = () => [...new Set([...st.plataformas(), ...Object.keys(st.vivos || {})])];

  /* ---------- republicar la tarima tras un cambio (la mesa abierta lo hace ella; si no, aquí) ---------- */
  function republicar(plat) {
    if (!plat) return;
    if (st.mesa && st.mesa.plataforma() === plat) { st.mesa.publicar(); return; }
    const prev = vivoDe(plat);
    if (!prev?.sesion) return;
    st.vivos = { ...st.vivos, [plat]: st.canal.publicarVivo(plat, P.vivoDeContexto(st.meet, plat, prev, { sesion: prev.sesion, grupo: prev.grupo, lev: prev.lev }, { cambiar: false })) };
  }

  /** Guarda un atleta ya modificado y deja «Deshacer». */
  function confirmarCambio(a, antes, texto, { publicar = true } = {}) {
    st.ponerAtleta(a);
    if (publicar) republicar(a.plataforma);
    toastPrev?.cerrar();
    toastPrev = toast(texto, { tipo: 'ok', deshacer: () => { st.ponerAtleta(antes); if (publicar) republicar(a.plataforma); programar(true); } });
  }
  function guardarCelda(fila, col, texto) {
    const a = fila.a, antes = clonar(a);
    const r = P.aplicarEdicion(st.meet, a, col, texto);
    if (!r.ok) { toast(t(r.error, r.datos), { tipo: 'error' }); return r; }
    if (r.cambio) confirmarCambio(a, antes, t('{nombre} · {campo}: {valor}', { nombre: a.nombre, campo: t(col.texto), valor: P.celdaDe({ ...fila, a }, col).texto || '—' }), { publicar: !['kg', 'clase'].includes(col.tipo) });
    return r;
  }
  function marcar(fila, col, r) {
    const a = fila.a, i = a.intentos?.[col.lev]?.[col.n];
    if (!i) return;
    const hacer = (motivo = '') => {
      const antes = clonar(a);
      const x = P.marcarResultado(a, col.lev, col.n, r, motivo);
      if (!x.ok) { toast(t(x.error, x.datos), { tipo: 'error' }); return false; }
      if (x.cambio) confirmarCambio(a, antes, t('{nombre} · {lev} {n}: {r}', { nombre: a.nombre, lev: t(LEV[col.lev]), n: col.n + 1, r: r === 1 ? t('válido') : t('nulo') }));
      return true;
    };
    if ((i.r === 1 || i.r === -1) && i.r !== r) pedirValor({ titulo: t('Cambiar decisión'), etiqueta: t('Motivo'), ayuda: t('Queda en el registro del meet.'), aceptar: m => (m.trim() ? hacer(m) !== false : false) });
    else hacer();
  }
  function estadoAtleta(a, estado) {
    const antes = clonar(a);
    if (estado === 'activo') delete a.estado; else a.estado = estado;
    confirmarCambio(a, antes, estado === 'activo' ? t('{nombre} se reincorporó.', { nombre: a.nombre }) : t('{nombre}: {e}.', { nombre: a.nombre, e: estado === 'retirado' ? t('retirado') : t('no presentado') }));
  }

  /* ---------- cabecera ---------- */
  function abrirAvisos() {
    const lista = problemas(st.meet);
    const glob = alertasGlobales({ conexion: st.canal?.estado?.() || 'conectado' });
    let m = null;
    const ir = tab => { m?.cerrar(); st.irA(tab); };
    const cuerpo = (lista.length || glob.length) ? el('ul.pn-avisos', {}, [
      ...glob.map(x => el('li.pn-aviso', {}, [icono('alerta', { tam: 18 }), el('span', { text: t(x.clave, x.datos) })])),
      ...lista.slice(0, 80).map(p => el('li.pn-aviso', {}, [icono('alerta', { tam: 18 }), el('span', { text: t(p.texto, p.datos) }), boton({ texto: t('Ir a arreglar'), variante: 'secundario', tam: 'chico', onclick: () => ir(p.tab) })])),
      lista.length > 80 ? el('li.suave.pequeno', { text: t('Y {n} avisos más.', { n: lista.length - 80 }) }) : null,
    ]) : vacio({ icono: 'check', titulo: t('Todo en orden'), texto: t('El revisor de reglas no encontró problemas.') });
    m = modal({ titulo: t('Avisos del meet'), contenido: cuerpo, acciones: [{ texto: t('Cerrar'), variante: 'primario' }] });
  }
  function abrirAtajos() {
    modal({ titulo: t('Atajos del panel'), contenido: el('div.apilar', {}, [
      el('dl.pn-atajos', {}, [...atajosPanel().flatMap(a => [el('dt', {}, el('kbd', { text: textoAtajo(a.atajo) })), el('dd', { text: a.titulo })]), ...AYUDA_TABLA.flatMap(([k, d]) => [el('dt', {}, el('kbd', { text: k })), el('dd', { text: t(d) })])]),
    ]), acciones: [{ texto: t('Cerrar'), variante: 'primario' }] });
  }

  let firmaCab = '';
  function pintarCab() {
    const g = P.resumenGlobal(st.meet);
    const estado = estadoMeet({ ...st.meet, vivo: st.vivos });
    const avisos = problemas(st.meet).length + alertasGlobales({ conexion: st.canal?.estado?.() || 'conectado' }).length;
    const firma = JSON.stringify([estado, g, avisos]);
    if (firma === firmaCab) return;
    firmaCab = firma;
    reemplazar(cab, [
      el('div.pn-dato', {}, [el('span.etiqueta', { text: t('Estado') }), pildoraEstadoMeet(estado)]),
      el('div.pn-dato.pn-prog', {}, [
        el('span.etiqueta', { text: t('Intentos') }),
        el('div.pn-prog-fila', {}, [el('strong.datos', { text: `${g.hechos}/${g.total}` }), el('div.pn-progreso', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': g.pct, 'aria-label': t('Progreso del meet') }, el('span', { style: { width: `${g.pct}%` } })), el('span.datos.suave', { text: `${g.pct} %` })]),
      ]),
      el('div.pn-dato', {}, [el('span.etiqueta', { text: t('Fin estimado') }), el('strong.datos', { text: g.fin ? hora(g.fin) : '—', title: g.fin ? t('Según el ritmo real del meet') : t('No queda nada por levantar') })]),
      el('div.pn-dato', {}, [el('span.etiqueta', { text: t('Pesados') }), el('strong.datos', { class: g.sinPesar ? 'aviso' : 'ok', text: `${g.pesados}/${g.atletas}` })]),
      el('div.pn-cab-acciones', {}, [
        claseExtra(boton({ texto: avisos ? t('{n} avisos', { n: avisos }) : t('Sin avisos'), icono: avisos ? 'alerta' : 'check', variante: avisos ? 'secundario' : 'fantasma', tam: 'chico', onclick: abrirAvisos }), avisos ? 'pn-aviso-btn' : 'pn-aviso-btn ok'),
        boton({ icono: 'info', variante: 'fantasma', tam: 'chico', etiqueta: t('Atajos del panel'), onclick: abrirAtajos }),
      ]),
    ]);
  }

  /* ---------- tarimas ---------- */
  async function cambiarContexto(p, nuevo) {
    const vivo = vivoDe(p);
    if (vivo && R.desdeVivo(vivo).estado === 'corre' && !(await confirmar({ titulo: t('Hay un reloj en marcha'), texto: t('Al cambiar de flight se para el reloj y se borran las luces de {p}.', { p }), confirmar: t('Cambiar') }))) { firmaTar = ''; pintarTarimas(); return; }
    st.vivos = { ...st.vivos, [p]: st.canal.publicarVivo(p, P.vivoDeContexto(st.meet, p, vivo || {}, nuevo, { miId })) };
    toast(t('{p}: sesión {s} · flight {g} · {lev}', { p, s: nuevo.sesion, g: nuevo.grupo, lev: t(LEV[nuevo.lev]) }), { tipo: 'ok' });
    firmaTar = ''; pintarTarimas(); pintarTabla(true);
  }
  const mini = (etiqueta, opciones, valor, onChange) => {
    const s = el('select.pn-sel', { 'aria-label': etiqueta, title: etiqueta, onchange: () => onChange(s.value) }, opciones.map(([v, tx]) => el('option', { value: v, text: tx, selected: String(v) === String(valor) })));
    return s;
  };
  function tarjetaTarima(p, rs) {
    const op = P.opcionesContexto(st.meet, p);
    const ctx = rs.ctx, lev = rs.lev;
    const sesiones = op.sesiones.includes(String(ctx.sesion)) ? op.sesiones : [...op.sesiones, String(ctx.sesion)];
    const flights = op.flights[ctx.sesion] || [];
    const grupos = flights.includes(ctx.grupo) || !ctx.grupo ? flights : [...flights, ctx.grupo];
    const puesto = (id, icon, texto, estado, tono) => el('button.pn-puesto', { type: 'button', class: tono || '', title: `${texto}: ${estado}`, onclick: () => { st.filtroPlataforma = p; st.irA(id); } }, [icono(icon, { tam: 15 }), el('span.pn-puesto-t', { text: texto }), el('span.pn-puesto-e', { text: estado })]);
    const esc = ESCENAS.find(e => e.id === rs.transmision.escena);
    const a = rs.actual;
    return el('article.pn-tar', { class: rs.estado, 'aria-label': p, dataset: { plat: p } }, [
      el('header.pn-tar-cab', {}, [
        el('h3.pn-tar-nombre', { text: p }), pildora({ texto: t(TEXTO[rs.estado]), tono: TONO[rs.estado], punto: rs.estado === 'activa' }),
        el('div.pn-ctx', { role: 'group', 'aria-label': t('Qué se juzga ahora') }, [
          mini(t('Sesión'), sesiones.map(s => [s, `${t('Sesión')} ${s}`]), ctx.sesion, v => cambiarContexto(p, { sesion: v, grupo: (op.flights[v] || [])[0] || 'A', lev })),
          mini(t('Flight'), grupos.map(g => [g, `${t('Flight')} ${g}`]), ctx.grupo, v => cambiarContexto(p, { sesion: ctx.sesion, grupo: v, lev })),
          mini(t('Levantamiento'), op.levs.map(l => [l, t(LEV[l])]), lev, v => cambiarContexto(p, { sesion: ctx.sesion, grupo: ctx.grupo, lev: v })),
        ]),
      ]),
      rs.alertas.length ? el('p.pn-tar-alerta', {}, [icono('alerta', { tam: 14 }), t(rs.alertas[0].clave, rs.alertas[0].datos)]) : null,
      el('div.pn-actual', {}, a ? [
        el('div.pn-actual-quien', {}, [el('strong.pn-actual-nombre.truncar', { text: a.nombre }), el('span.suave.pequeno', { text: [t(LEV[lev]), a.n != null ? t('{n}.º intento', { n: Number(a.n) + 1 }) : '', a.rack ? `${t('Rack')} ${a.rack}` : ''].filter(Boolean).join(' · ') })]),
        el('span.pn-kg.datos', { text: `${coma(a.kg)} kg` }),
        rs.reloj ? el('span.pn-reloj.datos', { class: rs.reloj.estado, role: 'timer', text: R.texto(rs.reloj.restante) }) : null,
        rs.veredicto ? el('span.pn-veredicto', { class: rs.veredicto === 1 ? 'ok' : 'mal', text: rs.veredicto === 1 ? t('VÁLIDO') : t('NULO') }) : rs.votados ? pildora({ texto: t('{n}/3 votos', { n: rs.votados }), tono: 'info' }) : null,
      ] : [el('span.suave', { text: rs.estado === 'sin-datos' ? t('La mesa aún no ha publicado esta tarima.') : t('Nadie en tarima ahora.') })]),
      el('div.pn-sig', {}, [el('span.etiqueta', { text: t('Siguen') }), ...(rs.siguientes.length ? rs.siguientes.map(x => el('span.pn-sig-x', {}, [el('span.truncar', { text: x.nombre }), el('span.datos', { text: coma(x.kg) })])) : [el('span.suave.pequeno', { text: t('Sin intentos declarados') })])]),
      el('div.pn-puestos', { role: 'group', 'aria-label': t('Puestos de {p}', { p }) }, [
        puesto('mesa', 'luces', t('Mesa'), rs.progreso.total ? t('{n} pend.', { n: rs.progreso.pendientes }) : t('sin intentos'), ''),
        puesto('pesaje', 'barra', t('Pesaje'), `${rs.pesados.n}/${rs.pesados.total}`, rs.pesados.n < rs.pesados.total ? 'aviso' : 'ok'),
        puesto('jueces', 'juez', t('Jueces'), `${rs.jueces.conectados}/3`, rs.jueces.conectados === 3 ? 'ok' : rs.jueces.conectados ? 'aviso' : ''),
        puesto('regie', 'en-vivo', t('Transm.'), rs.transmision.modo === 'manual' ? `MANUAL${esc ? ` · ${t(esc.texto)}` : ''}` : 'AUTO', rs.transmision.modo === 'manual' ? 'aviso' : ''),
        enlaceExterno(`/meets/${encodeURIComponent(st.id)}/pantalla?t=${encodeURIComponent(p)}`, t('Pantalla'), 'pantalla'),
      ]),
    ]);
  }
  let firmaTar = '';
  function pintarTarimas() {
    const lista = plataformas();
    const ahora = Date.now();
    const res = lista.map(p => P.resumenTarima(st.meet, p, vivoDe(p), regies[p] || st.meet.regie?.[p], ahora));
    const firma = JSON.stringify([st.meet.atletas?.length, res.map(r => ({ ...r, reloj: r.reloj && { estado: r.reloj.estado }, ultimo: null }))]);
    if (firma !== firmaTar && !tarimas.contains(document.activeElement?.closest?.('select') || null)) {
      firmaTar = firma;
      reemplazar(tarimas, lista.length ? lista.map((p, i) => tarjetaTarima(p, res[i])) : vacio({ icono: 'barra', titulo: t('Este meet no tiene plataformas'), texto: t('Añádelas en Datos para ver aquí cada tarima.') }));
    }
    tarimas.querySelectorAll('.pn-tar').forEach((n, i) => { const r = res[i]?.reloj, x = n.querySelector('.pn-reloj'); if (r && x) { x.textContent = R.texto(r.restante); x.className = `pn-reloj datos ${r.estado}`; } });
  }

  /* ---------- tabla ---------- */
  const columnas = () => P.columnasVisibles(modoMovil ? [...pref.ocultas, ...P.COLUMNAS.filter(c => c.ocultaMovil).map(c => c.id)] : pref.ocultas);
  const filaDe = id => filasActuales.find(x => x.id === id);
  const turnos = () => new Set(Object.values(st.vivos || {}).map(v => (v?.actual ? C.turnoDe(v.actual, v.lev) : null)).filter(Boolean));

  function clasesTd(col, c, fila, actuales) {
    const k = [];
    if (col.tipo === 'intento') {
      k.push(`e-${c.estado}`);
      if (col.n === 0) k.push('sep');
      if (c.cambiado) k.push('cambiado');
      if (c.rec) k.push('rec');
      if (actuales.has(`${fila.id}_${col.lev}_${col.n}`)) k.push('actual');
    } else if (col.tipo === 'kg') k.push(c.estado === 'ok' ? 'pesado' : c.estado === 'vacio' ? 'sinpeso' : '', 'num');
    else if (['rack', 'entero', 'total', 'puesto'].includes(col.tipo)) k.push('num');
    if (col.id === 'nombre') k.push('col-nombre');
    if (col.tipo === 'total') k.push('total');
    if (c.estado?.startsWith('medalla')) k.push(c.estado);
    if (!c.editable) k.push('solo');
    return k.filter(Boolean).join(' ');
  }
  function crearFila(fila, cols, actuales) {
    const tr = el('tr', { dataset: { id: fila.id }, class: [fila.enTarima ? 'en-tarima' : '', fila.inactivo ? 'inactivo' : ''].filter(Boolean).join(' ') });
    for (const col of cols) {
      const c = P.celdaDe(fila, col);
      const td = el('td', { role: 'gridcell', dataset: { col: col.id }, class: clasesTd(col, c, fila, actuales) });
      if (col.tipo === 'intento') td.setAttribute('aria-label', `${t(LEV[col.lev])} ${col.n + 1}: ${c.texto || '—'}${c.estado === 'ok' ? ` · ${t('válido')}` : c.estado === 'mal' ? ` · ${t('nulo')}` : ''}`);
      if (col.id === 'nombre') td.append(el('span.truncar', { text: fila.a.nombre, title: [fila.a.club, fila.categoria].filter(Boolean).join(' · ') }));
      else if (col.tipo === 'clase' && c.nota) td.append(el('span.sexo', { text: c.nota }), c.texto || '—');
      else td.textContent = c.texto || (col.tipo === 'intento' || col.tipo === 'kg' ? '' : '');
      tr.append(td);
    }
    return tr;
  }
  const firmaFila = (fila, cols, actuales) => JSON.stringify([fila.a.nombre, fila.a.clase, fila.a.sexo, fila.flight, fila.a.peso, fila.a.rack, fila.a.lote, fila.a.estado, fila.a.levantes, fila.a.intentos, fila.total, fila.puesto, fila.enTarima, fila.pesado, cols.map(c => c.id).join(), [...actuales].filter(x => x.startsWith(`${fila.id}_`))]);

  function pintarBarra(todas) {
    const op = P.opcionesFiltro(todas);
    const sele = (clave, etiqueta, opciones) => { const s = el('select.pn-sel.pn-filtro', { 'aria-label': etiqueta, dataset: { filtro: clave }, onchange: () => { f[clave] = s.value; pintarTabla(true); pintarBarra(todas); } }, [el('option', { value: '', text: etiqueta }), ...opciones.map(([v, tx]) => el('option', { value: v, text: tx, selected: f[clave] === v }))]); return s; };
    const buscar = el('input.entrada.pn-buscar', { type: 'search', placeholder: t('Buscar atleta, club o lote  ( / )'), 'aria-label': t('Buscar atleta'), value: f.texto, oninput: e => { f.texto = e.target.value; pintarTabla(true); } });
    const hay = f.texto || f.flight || f.categoria || f.estado !== 'todos' || f.plataforma;
    const estado = el('select.pn-sel.pn-filtro', { 'aria-label': t('Estado'), dataset: { filtro: 'estado' }, onchange: e => { f.estado = e.target.value; pintarTabla(true); pintarBarra(todas); } }, P.ESTADOS_FILTRO.map(([v, tx]) => el('option', { value: v, text: v === 'todos' ? t('Estado: todos') : t(tx), selected: f.estado === v })));
    reemplazar(barra, [
      el('div.pn-buscar-caja', {}, [icono('buscar', { tam: 16 }), buscar]),
      sele('flight', t('Flight'), op.flights.map(x => [x, x])),
      sele('categoria', t('Categoría'), op.categorias.map(x => [x, x])),
      plataformas().length > 1 ? sele('plataforma', t('Tarima'), plataformas().map(x => [x, x])) : null,
      estado,
      hay ? boton({ texto: t('Limpiar'), variante: 'fantasma', tam: 'chico', onclick: () => { Object.assign(f, { texto: '', flight: '', categoria: '', estado: 'todos', plataforma: '' }); pintarBarra(todas); pintarTabla(true); } }) : null,
      el('span.pn-cuenta.suave.pequeno', { id: `pn-cuenta-${miId}`, 'aria-live': 'polite' }),
      el('div.pn-barra-acc', {}, [
        claseExtra(boton({ texto: t('Columnas'), icono: 'ajustes', variante: 'secundario', tam: 'chico', onclick: ev => menuColumnas(ev.currentTarget) }), 'pn-btn-cols'),
        boton({ texto: t('Atleta'), icono: 'plus', variante: 'secundario', tam: 'chico', onclick: () => st.irA('atletas') }),
      ]),
    ]);
  }
  function menuColumnas(ancla) {
    const cols = P.COLUMNAS.filter(c => !c.fija);
    const caja = el('div.pn-cols', { role: 'dialog', 'aria-label': t('Columnas visibles') }, [
      el('p.etiqueta', { text: t('Columnas visibles') }),
      el('div.pn-cols-grid', {}, cols.map(c => el('label.pn-col-op', {}, [el('input', { type: 'checkbox', checked: !pref.ocultas.includes(c.id), onchange: e => { pref.ocultas = e.target.checked ? pref.ocultas.filter(x => x !== c.id) : [...pref.ocultas, c.id]; guardarPref(st.id, pref); pintarTabla(true); } }), t(c.texto)]))),
      boton({ texto: t('Mostrar todas'), variante: 'fantasma', tam: 'chico', onclick: () => { pref.ocultas = []; guardarPref(st.id, pref); caja.remove(); pintarTabla(true); } }),
    ]);
    document.body.append(caja);
    const r = ancla.getBoundingClientRect();
    caja.style.top = `${r.bottom + 6}px`; caja.style.left = `${Math.max(8, Math.min(r.right - caja.offsetWidth, innerWidth - caja.offsetWidth - 8))}px`;
    const cerrar = ev => { if (ev?.type === 'keydown' && ev.key !== 'Escape') return; if (ev?.type === 'mousedown' && caja.contains(ev.target)) return; caja.remove(); document.removeEventListener('mousedown', cerrar, true); document.removeEventListener('keydown', cerrar, true); ancla.focus?.(); };
    setTimeout(() => { document.addEventListener('mousedown', cerrar, true); document.addEventListener('keydown', cerrar, true); });
    caja.querySelector('input')?.focus();
  }

  let firmaBarra = '';
  function pintarTabla(forzar = false) {
    if (edit) { pendiente = true; return; }
    const todas = P.construirFilas(st.meet, { vivos: st.vivos });
    const vis = P.filtrar(todas, f);
    filasActuales = vis;
    const fb = JSON.stringify([P.opcionesFiltro(todas), plataformas(), !!(f.texto || f.flight || f.categoria || f.estado !== 'todos' || f.plataforma)]);
    if ((forzar || fb !== firmaBarra) && !document.activeElement?.classList?.contains('pn-buscar')) { firmaBarra = fb; pintarBarra(todas); }
    const cuenta = barra.querySelector('.pn-cuenta');
    if (cuenta) cuenta.textContent = t('{n} de {total} atletas', { n: vis.length, total: todas.length });
    const total = st.atletas().length;
    vacioNodo.hidden = vis.length > 0;
    reemplazar(vacioNodo, !total
      ? vacio({ icono: 'usuarios', titulo: t('Aún no hay atletas'), texto: t('Añádelos o importa un CSV en la pestaña Atletas.'), accion: { texto: t('Ir a Atletas'), icono: 'flecha-der', onclick: () => st.irA('atletas') } })
      : !vis.length ? vacio({ icono: 'buscar', titulo: t('Nadie coincide con ese filtro'), accion: { texto: t('Quitar filtros'), onclick: () => { Object.assign(f, { texto: '', flight: '', categoria: '', estado: 'todos', plataforma: '' }); pintarTabla(true); } } }) : []);
    scroll.hidden = modoMovil || !vis.length; tarjetas.hidden = !modoMovil || !vis.length;
    if (modoMovil) { pintarTarjetas(vis); } else pintarFilas(vis);
    pintarLateral();
  }
  function pintarFilas(vis) {
    const cols = columnas();
    const ancho = cols.reduce((s, c) => s + c.ancho, 0);
    tabla.style.width = `${ancho}px`;
    reemplazar(cabTabla, el('tr', {}, cols.map(c => el('th', { scope: 'col', class: [c.tipo === 'intento' ? 'th-int' : '', c.n === 0 ? 'sep' : '', c.fija ? 'col-nombre' : '', c.tipo === 'total' || c.tipo === 'puesto' || c.tipo === 'kg' || c.tipo === 'rack' || c.tipo === 'entero' ? 'num' : ''].filter(Boolean).join(' '), style: { width: `${c.ancho}px` }, title: c.apertura ? t('Apertura (primer intento)') : c.tipo === 'intento' ? `${t(LEV[c.lev])} ${c.n + 1}` : t(c.texto), text: t(c.texto) }))));
    const actuales = turnos();
    const nuevas = new Map();
    const trs = vis.map(fila => {
      const firma = firmaFila(fila, cols, actuales);
      const prev = filasCache.get(fila.id);
      const tr = prev && prev.firma === firma ? prev.tr : crearFila(fila, cols, actuales);
      nuevas.set(fila.id, { tr, firma });
      return tr;
    });
    filasCache.clear(); nuevas.forEach((v, k) => filasCache.set(k, v));
    cuerpoTabla.replaceChildren(...trs);
    marcarSeleccion();
  }

  /* selección y teclado */
  const tdDe = (id, col) => cuerpoTabla.querySelector(`tr[data-id="${CSS.escape(id)}"] td[data-col="${col}"]`);
  function marcarSeleccion() {
    cuerpoTabla.querySelectorAll('td.sel').forEach(n => { n.classList.remove('sel'); n.removeAttribute('aria-selected'); });
    if (!sel.id) return;
    const td = tdDe(sel.id, sel.col);
    if (td) { td.classList.add('sel'); td.setAttribute('aria-selected', 'true'); }
  }
  function seleccionar(id, col, { ver = true } = {}) {
    sel.id = id; sel.col = col; marcarSeleccion();
    if (ver) tdDe(id, col)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function posicion() {
    const cols = columnas();
    const r = Math.max(0, filasActuales.findIndex(x => x.id === sel.id)), c = Math.max(0, cols.findIndex(x => x.id === sel.col));
    return { r, c, cols };
  }
  function mover(accion) {
    if (!filasActuales.length) return false;
    const { r, c, cols } = posicion();
    if (!sel.id) { seleccionar(filasActuales[0].id, cols[0].id); return true; }
    const n = P.moverCelda({ r, c }, accion, { filas: filasActuales.length, cols: cols.length });
    if (n.r === r && n.c === c) return false;
    seleccionar(filasActuales[n.r].id, cols[n.c].id);
    return true;
  }
  const colSel = () => P.columnaPor(sel.col);

  /* edición en línea */
  function empezarEdicion(inicial = null) {
    const fila = filaDe(sel.id), col = colSel();
    if (!fila || !col) return;
    const c = P.celdaDe(fila, col);
    if (!c.editable) { if (col.tipo === 'intento' && c.juzgado) toast(t('Intento ya juzgado: cambia la decisión con v o n.'), { tipo: 'info' }); return; }
    const td = tdDe(sel.id, sel.col);
    if (!td) return;
    const entrada = el('input.pn-edit', { type: 'text', inputmode: ['kg', 'rack', 'intento', 'entero'].includes(col.tipo) ? 'decimal' : 'text', autocomplete: 'off', 'aria-label': `${t(col.texto)}: ${fila.a.nombre}`, value: inicial ?? c.edicion });
    if (col.tipo === 'clase') { entrada.setAttribute('list', datalist.id); reemplazar(datalist, clasesDe(st.meet.federacion || 'IPF', fila.a.sexo, fila.a.division).map(x => el('option', { value: x }))); }
    edit = { id: sel.id, col: col.id, entrada, td, original: c.edicion };
    td.classList.add('editando'); td.replaceChildren(entrada);
    entrada.focus({ preventScroll: true });
    if (inicial === null) entrada.select(); else entrada.setSelectionRange(entrada.value.length, entrada.value.length);
    entrada.addEventListener('keydown', ev => {
      const k = ev.key;
      if (k === 'Enter') { ev.preventDefault(); terminar(ev.shiftKey ? 'menter' : 'enter'); }
      else if (k === 'Tab') { ev.preventDefault(); terminar(ev.shiftKey ? 'mtab' : 'tab'); }
      else if (k === 'Escape') { ev.preventDefault(); ev.stopPropagation(); terminar(null); }
      else if (['ArrowUp', 'ArrowDown'].includes(k) && col.tipo !== 'clase') { ev.preventDefault(); terminar(k === 'ArrowUp' ? 'arriba' : 'abajo'); }
    });
    entrada.addEventListener('blur', () => { if (edit && edit.entrada === entrada) terminar('blur'); });
  }
  /** Cierra la edición: guarda salvo con Esc; si el valor no es válido avisa y se queda editando (con clic fuera, cancela). */
  function terminar(destino) {
    if (!edit) return;
    const e = edit;
    if (destino !== null && e.entrada.value !== e.original) {
      const fila = filaDe(e.id), col = P.columnaPor(e.col);
      const r = fila ? guardarCelda(fila, col, e.entrada.value) : { ok: true };
      if (!r.ok) { if (destino === 'blur') { edit = null; sel.id = e.id; pintarTabla(true); return; } e.entrada.setAttribute('aria-invalid', 'true'); e.entrada.focus(); e.entrada.select(); return; }
    }
    edit = null;
    filasCache.delete(e.id);
    pintarTabla(true);
    if (destino && destino !== 'blur') mover(destino);
    if (destino !== 'blur') scroll.focus({ preventScroll: true });
  }
  scroll.addEventListener('keydown', ev => {
    if (edit || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key, col = colSel();
    const mapa = { ArrowLeft: 'izq', ArrowRight: 'der', ArrowUp: 'arriba', ArrowDown: 'abajo', Home: 'inicio', End: 'fin' };
    if (mapa[k]) { ev.preventDefault(); mover(mapa[k]); return; }
    if (k === 'Tab') { if (mover(ev.shiftKey ? 'mtab' : 'tab')) ev.preventDefault(); return; }
    if (!sel.id) return;
    const fila = filaDe(sel.id);
    if (k === 'Enter' || k === 'F2') { ev.preventDefault(); empezarEdicion(); return; }
    if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); if (P.celdaDe(fila, col).editable && col.tipo !== 'texto') guardarCelda(fila, col, ''); return; }
    if (k === 'ContextMenu' || k === 'm') { ev.preventDefault(); menuCelda(tdDe(sel.id, sel.col), fila, col); return; }
    if (col.tipo === 'intento' && (k === 'v' || k === 'n')) { ev.preventDefault(); marcar(fila, col, k === 'v' ? 1 : -1); return; }
    if (k.length === 1 && /[\p{L}\p{N},.+\-]/u.test(k) && (col.tipo !== 'intento' && !['kg', 'rack', 'entero'].includes(col.tipo) ? true : /[0-9,.]/.test(k))) { ev.preventDefault(); empezarEdicion(k); }
  });
  cuerpoTabla.addEventListener('click', ev => { const td = ev.target.closest('td'); if (!td) return; seleccionar(td.parentElement.dataset.id, td.dataset.col, { ver: false }); scroll.focus({ preventScroll: true }); });
  cuerpoTabla.addEventListener('dblclick', ev => { const td = ev.target.closest('td'); if (!td || edit) return; seleccionar(td.parentElement.dataset.id, td.dataset.col, { ver: false }); empezarEdicion(); });
  cuerpoTabla.addEventListener('contextmenu', ev => { const td = ev.target.closest('td'); if (!td) return; ev.preventDefault(); seleccionar(td.parentElement.dataset.id, td.dataset.col, { ver: false }); menuCelda(td, filaDe(td.parentElement.dataset.id), P.columnaPor(td.dataset.col)); });

  /* menús de celda / atleta */
  function menuCelda(ancla, fila, col) {
    if (!fila || !col || !ancla) return;
    if (col.tipo !== 'intento') return menuAtleta(ancla, fila);
    const c = P.celdaDe(fila, col), i = fila.a.intentos?.[col.lev]?.[col.n];
    if (c.estado === 'nulo-lev') return menuAtleta(ancla, fila);
    const decidido = c.juzgado;
    menuContextual(ancla, [
      ...(!decidido ? [{ texto: t('Cambiar peso'), icono: 'editar', onclick: () => (modoMovil ? pedirValor({ titulo: `${fila.a.nombre} · ${LEV[col.lev]} ${col.n + 1}`, etiqueta: t('Kilos'), modo: 'decimal', valor: c.edicion, aceptar: x => guardarCelda(fila, col, x).ok }) : empezarEdicion()) }] : []),
      ...(!decidido && Number(i?.kg) > 0 ? [{ texto: t('Marcar válido'), icono: 'check', onclick: () => marcar(fila, col, 1) }, { texto: t('Marcar nulo'), icono: 'x', onclick: () => marcar(fila, col, -1) }] : []),
      ...(decidido ? [{ texto: i.r === 1 ? t('Cambiar a nulo…') : t('Cambiar a válido…'), icono: 'refrescar', onclick: () => marcar(fila, col, -i.r) }] : []),
      { separador: true }, { texto: t('Más del atleta…'), icono: 'usuario', onclick: () => menuAtleta(ancla, fila) },
    ]);
  }
  function menuAtleta(ancla, fila) {
    const a = fila.a;
    menuContextual(ancla, [
      { texto: t('Editar ficha'), icono: 'editar', onclick: () => hojaAtleta(fila) },
      { texto: t('Pesar'), icono: 'barra', onclick: () => st.irA('pesaje') },
      { separador: true },
      ...(C.inactivo(a) ? [{ texto: t('Reincorporar'), icono: 'deshacer', onclick: () => estadoAtleta(a, 'activo') }] : [{ texto: t('Retirar'), icono: 'x', onclick: () => estadoAtleta(a, 'retirado') }, { texto: t('No presentado'), icono: 'x', onclick: () => estadoAtleta(a, 'no_presentado') }]),
    ]);
  }

  /* ---------- teléfono: tarjetas por atleta y hoja inferior ---------- */
  function pintarTarjetas(vis) {
    const actuales = turnos();
    reemplazar(tarjetas, vis.map(fila => {
      const a = fila.a, cols = P.COLUMNAS.filter(c => c.tipo === 'intento');
      return el('article.pn-atl', { class: [fila.enTarima ? 'en-tarima' : '', fila.inactivo ? 'inactivo' : ''].join(' '), dataset: { id: fila.id } }, [
        el('header.pn-atl-cab', {}, [
          el('button.pn-atl-quien', { type: 'button', onclick: () => hojaAtleta(fila), 'aria-label': t('Editar a {nombre}', { nombre: a.nombre }) }, [
            el('strong.truncar', { text: a.nombre }),
            el('span.suave.pequeno.truncar', { text: [fila.flight && `${t('Flight')} ${fila.flight}`, a.clase ? C.textoClase(a.clase) : '', C.pesoDe(a) ? `${coma(C.pesoDe(a))} kg` : t('sin peso'), a.club].filter(Boolean).join(' · ') }),
          ]),
          fila.puesto ? pildora({ texto: `${fila.puesto}.º`, tono: 'neutro' }) : null,
          fila.total > 0 ? el('strong.datos.pn-atl-total', { text: `${coma(fila.total)}` }) : null,
          boton({ icono: 'mas', variante: 'fantasma', tam: 'chico', etiqueta: t('Más acciones de {nombre}', { nombre: a.nombre }), onclick: ev => menuAtleta(ev.currentTarget, fila) }),
        ]),
        el('div.pn-atl-intentos', {}, C.ORDEN_LEV.filter(l => (a.levantes || C.ORDEN_LEV).includes(l)).map(l => el('div.pn-atl-lev', {}, [
          el('span.etiqueta', { text: l }),
          ...cols.filter(c => c.lev === l).map(col => { const c = P.celdaDe(fila, col); return el('button.pn-chip', { type: 'button', class: `e-${c.estado}${actuales.has(`${fila.id}_${col.lev}_${col.n}`) ? ' actual' : ''}`, 'aria-label': `${t(LEV[l])} ${col.n + 1}: ${c.texto || '—'}`, onclick: ev => menuCelda(ev.currentTarget, fila, col) }, c.texto || '—'); }),
        ]))),
      ]);
    }));
  }
  function hojaAtleta(fila) {
    const a = fila.a, tmp = clonar(a);
    const campos = P.COLUMNAS.filter(c => !c.soloLectura && !(c.tipo === 'rack' && !(a.levantes || C.ORDEN_LEV).includes(c.lev)) && !(c.tipo === 'intento' && (!(a.levantes || C.ORDEN_LEV).includes(c.lev) || P.celdaDe(fila, c).juzgado)));
    const entradas = campos.map(col => {
      const c = P.celdaDe(fila, col);
      const x = campo({ etiqueta: col.tipo === 'intento' ? `${t(LEV[col.lev])} ${col.n + 1}${col.apertura ? ` (${t('apertura')})` : ''}` : t(col.id === 'nombre' ? 'Nombre' : col.id === 'categoria' ? 'Categoría' : col.id === 'peso' ? 'Peso corporal (kg)' : col.texto), valor: c.edicion, modo: ['kg', 'rack', 'intento', 'entero'].includes(col.tipo) ? 'decimal' : undefined });
      return { col, x };
    });
    const m = hoja({ titulo: a.nombre, contenido: el('div.formulario.pn-form', {}, entradas.map(e => e.x)), acciones: [
      { texto: t('Cancelar'), variante: 'fantasma' },
      { texto: t('Guardar'), variante: 'primario', cerrar: false, onclick: () => {
        for (const { col, x } of entradas) {
          if (x.valor().trim() === P.celdaDe(fila, col).edicion) continue;
          const r = P.aplicarEdicion(st.meet, tmp, col, x.valor());
          if (!r.ok) { x.ponerError(t(r.error, r.datos)); x.entrada.focus(); return false; }
        }
        const antes = clonar(a);
        Object.assign(a, tmp);
        confirmarCambio(a, antes, t('Cambios guardados.'));
        m.cerrar(); return false;
      } },
    ] });
  }

  /* ---------- lateral: podio y eventos ---------- */
  function pintarLateral() {
    const pods = P.podiosPorCategoria(st.meet);
    reemplazar(podios, pods.length ? pods.map(g => el('div.pn-podio', {}, [
      el('p.pn-podio-cat.truncar', { text: g.nombre, title: g.nombre }),
      ...g.filas.map(x => el('div.pn-podio-fila', {}, [el('span.pn-puesto-n.datos', { text: x.puesto }), el('span.truncar', { text: x.nombre }), el('span.datos.suave', { text: coma(x.total) })])),
    ])) : el('p.suave.pequeno', { text: t('Aparece cuando haya totales válidos.') }));
    const ev = P.eventosRecientes(st.meet);
    reemplazar(eventos, ev.length ? ev.map(x => el('li.pn-ev', { class: x.tono }, [el('span.datos.suave', { text: hora(x.ts) }), el('span', { text: x.texto })])) : el('li.suave.pequeno', { text: t('Aún no pasó nada.') }));
  }

  /* ---------- ciclo de vida ---------- */
  function ajustarAlto() {
    if (modoMovil) { raiz.style.height = ''; return; }
    const top = raiz.getBoundingClientRect().top + window.scrollY;
    raiz.style.height = `${Math.max(480, innerHeight - top - 18)}px`;
  }
  function pintarTodo(forzar = false) {
    if (!activo) return;
    pintarCab(); pintarTarimas(); pintarTabla(forzar);
  }
  function programar(forzar = false) {
    if (!activo) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (edit) { pendiente = true; return; } pintarTodo(forzar); }, 90);
  }
  const alMeet = () => programar();
  const bajas = [
    st.escuchar(alMeet),
    st.canal.escucharVivo(alMeet),
    st.canal.escucharRegie(m => { Object.assign(regies, m); firmaTar = ''; programar(); }),
  ];
  const pulso = setInterval(() => { if (activo && st.tab === 'panel') { pintarCab(); pintarTarimas(); } }, 1000);
  const alRedim = () => { const m = movil(); if (m !== modoMovil) { modoMovil = m; ajustarAlto(); pintarTodo(true); } else ajustarAlto(); };
  window.addEventListener('resize', alRedim);
  const acciones = id => {
    if (!activo || edit) return;
    if (id === 'buscar') { barra.querySelector('.pn-buscar')?.focus(); barra.querySelector('.pn-buscar')?.select(); }
    else if (id === 'filtros') barra.querySelector('.pn-filtro')?.focus();
    else if (id === 'columnas') barra.querySelector('.pn-btn-cols')?.click();
    else if (id === 'avisos') abrirAvisos();
    
  };
  bajas.push(registro.registrar(atajosPanel({ ejecutar: acciones, activo: () => activo && st.tab === 'panel' && !edit })));

  return {
    nodo: raiz,
    alActivar() {
      activo = true;
      raiz.closest('.org-meet-vista')?.classList.add('panel-activo');
      modoMovil = movil(); ajustarAlto(); firmaCab = ''; firmaTar = ''; pintarTodo(true); ajustarAlto(); requestAnimationFrame(ajustarAlto); setTimeout(ajustarAlto, 300);
    },
    alDesactivar() { activo = false; raiz.closest('.org-meet-vista')?.classList.remove('panel-activo'); },
    salir() {
      activo = false; clearInterval(pulso); clearTimeout(timer); bajas.forEach(b => b?.());
      window.removeEventListener('resize', alRedim);
      raiz.closest('.org-meet-vista')?.classList.remove('panel-activo');
    },
  };
}
