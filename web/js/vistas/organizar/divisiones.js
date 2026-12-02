/* ============================================================
   OPENMEETS — Pestaña «Divisiones» (/organizar/:id/divisiones): divisiones de premiación.
   Catálogo del meet (`meet.divisiones`), generador, asignación automática a los atletas (`divisionesExtra`),
   CSV de LiftingCast con vista previa y el coeficiente de edad para el mejor atleta de masters.
   ============================================================ */

import { el, reemplazar, clonar } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, campo, select, interruptor, modal, confirmar, toast, vacio, pildora } from '../../ui.js';
import { divisionesDe, equiposDe, equipoTxt } from '../../nucleo/federaciones.js';
import { EVENTOS_GEN, NOMBRE_EVENTO, MAX_DIVISIONES, nuevaDivision, generarDivisiones, sugerirAsignacion, enDivision, nombreDe } from '../../nucleo/divisiones.js';
import { divisionesACSV, leerDivisionesCSV, PLANTILLA_DIVISIONES } from '../../nucleo/liftingcast-csv.js';
import { descargar, leerArchivo, avisoError } from './comun.js';

const casilla = (texto, on = false) => { const i = el('input', { type: 'checkbox', checked: on }); return { nodo: el('label.fila-juntos', {}, [i, el('span', { text: texto })]), on: () => i.checked }; };
const criterios = d => [d.sexo ? (d.sexo === 'F' ? t('Mujeres') : t('Hombres')) : '', d.modalidad ? t(equipoTxt(d.modalidad, fed())) : '', t(NOMBRE_EVENTO[d.eventos] || d.eventos),
  d.edadMin != null || d.edadMax != null ? `${d.edadMin ?? 0}${d.edadMax != null ? `-${d.edadMax}` : '+'} ${t('años')}` : ''].filter(Boolean).join(' · ');

export function montar(st) {
  const raiz = el('div.fl');
  const lista = () => st.meet.divisiones || [];
  const guardar = divisiones => st.cambiarMeet({ divisiones }).then(pintar).catch(avisoError);
  const fed = () => st.meet.federacion || 'IPF';

  /* ---------- una división ---------- */
  function editar(d0) {
    const d = clonar(d0 || nuevaDivision({}));
    const codigo = campo({ etiqueta: t('Código'), valor: d.codigo, maxlength: 24, deshabilitado: !!d0, placeholder: 'M1-R-SBD', ayuda: t('Es lo que se guarda en cada atleta; no se cambia después.') });
    const nombre = campo({ etiqueta: t('Nombre'), valor: d.nombre, maxlength: 80 });
    const sexo = select({ etiqueta: t('Sexo'), opciones: [{ valor: '', texto: t('Ambos') }, { valor: 'M', texto: t('Hombres') }, { valor: 'F', texto: t('Mujeres') }], valor: d.sexo || '' });
    const mod = select({ etiqueta: t('Equipamiento'), opciones: [{ valor: '', texto: t('Cualquiera') }, ...equiposDe(fed()).map(o => ({ valor: o.valor, texto: equipoTxt(o.valor, fed()) })), ...(d.modalidad === 'equipado' ? [{ valor: 'equipado', texto: t('Equipado') }] : [])], valor: d.modalidad });
    const ev = select({ etiqueta: t('Levantamientos'), opciones: ['SBD', 'SB', 'SD', 'BD', 'S', 'B', 'D'].map(v => ({ valor: v, texto: `${v} · ${t(NOMBRE_EVENTO[v] || v)}` })), valor: d.eventos });
    const min = campo({ etiqueta: t('Edad mínima'), tipo: 'number', modo: 'numeric', valor: d.edadMin ?? '' }), max = campo({ etiqueta: t('Edad máxima'), tipo: 'number', modo: 'numeric', valor: d.edadMax ?? '' });
    const oculta = interruptor({ etiqueta: t('Ocultar en el tablero'), ayuda: t('No sale en las pantallas públicas; sí en el acta.'), valor: !!d.oculta });
    const m = modal({ titulo: d0 ? t('Editar división') : t('Añadir división'), contenido: el('div.formulario', {}, [codigo, nombre, el('div.formulario-fila', {}, [sexo, mod]), ev, el('div.formulario-fila', {}, [min, max]), oculta]), acciones: [
      { texto: t('Cancelar'), variante: 'fantasma' },
      { texto: t('Guardar'), variante: 'primario', cerrar: false, onclick: () => {
        const c = codigo.valor().trim();
        if (!c) { codigo.ponerError(t('Escribe un código.')); return false; }
        if (!d0 && lista().some(x => x.codigo === c)) { codigo.ponerError(t('Ya existe ese código.')); return false; }
        const nueva = nuevaDivision({ codigo: c, nombre: nombre.valor().trim() || c, sexo: sexo.valor(), modalidad: mod.valor(), eventos: ev.valor(), edadMin: min.valor(), edadMax: max.valor(), oculta: oculta.valor() });
        guardar(d0 ? lista().map(x => (x.codigo === d0.codigo ? nueva : x)) : [...lista(), nueva]);
        m.cerrar();
        return false;
      } },
    ] });
  }

  async function borrar(d) {
    if (!(await confirmar({ titulo: t('Borrar la división «{n}»', { n: d.nombre }), texto: t('Los atletas conservan su código, pero deja de salir en los resultados.'), confirmar: t('Borrar'), peligro: true }))) return;
    const antes = clonar(lista());
    await guardar(lista().filter(x => x.codigo !== d.codigo));
    toast(t('División borrada.'), { deshacer: () => guardar(antes) });
  }

  /* ---------- generador ---------- */
  function generar() {
    const cats = divisionesDe(fed());
    const cCat = cats.map(c => ({ c, x: casilla(`${c.nombre}${c.edad ? ` (${c.edad})` : ''}`, true) }));
    const cMod = equiposDe(fed()).map(({ valor: v }, i) => ({ v, x: casilla(equipoTxt(v, fed()), !i) }));
    const cEv = EVENTOS_GEN.map((v, i) => ({ v, x: casilla(`${v} · ${t(NOMBRE_EVENTO[v])}`, !i) }));
    const previa = el('div', { 'aria-live': 'polite' });
    let r = { nuevas: [], duplicadas: [] };
    const bAplicar = boton({ texto: t('Añadir'), variante: 'primario', deshabilitado: true, cerrar: false });
    const revisar = () => {
      r = generarDivisiones({ fed: fed(), categorias: cCat.filter(x => x.x.on()).map(x => x.c.nombre), modalidades: cMod.filter(x => x.x.on()).map(x => x.v), eventos: cEv.filter(x => x.x.on()).map(x => x.v) }, lista());
      const libre = MAX_DIVISIONES - lista().length;
      if (r.nuevas.length > libre) r.nuevas = r.nuevas.slice(0, Math.max(0, libre));
      reemplazar(previa, [el('p.suave.pequeno', { text: t('{n} nuevas, {d} ya existían.', { n: r.nuevas.length, d: r.duplicadas.length }) }), el('ul.pequeno', {}, r.nuevas.slice(0, 40).map(d => el('li', {}, [el('code', { text: d.codigo }), ` ${d.nombre}`])))]);
      bAplicar.bloquear(!r.nuevas.length);
    };
    const grupo = (titulo, xs) => el('fieldset.formulario', { onchange: revisar }, [el('legend.campo-etiqueta', { text: titulo }), ...xs.map(x => x.x.nodo)]);
    const m = modal({ titulo: t('Generar divisiones'), contenido: el('div.formulario', {}, [
      el('p.suave.pequeno', { text: t('Una división por cada combinación de edad, equipamiento y levantamientos. Siempre se agregan a las que ya tienes.') }),
      grupo(t('Edades'), cCat), grupo(t('Equipamiento'), cMod), grupo(t('Levantamientos'), cEv), previa,
    ]), acciones: [{ texto: t('Cancelar'), variante: 'fantasma' }] });
    m.el.classList.add('org-ancho');
    m.el.querySelector('.modal-acciones').append(bAplicar);
    bAplicar.addEventListener('click', () => { guardar([...lista(), ...r.nuevas]); m.cerrar(); toast(t('{n} divisiones añadidas.', { n: r.nuevas.length }), { tipo: 'ok' }); });
    revisar();
  }

  /* ---------- asignación automática ---------- */
  function asignar() {
    const sug = sugerirAsignacion(st.atletas(), lista(), st.meet.fecha);
    if (!sug.length) { toast(t('Nada que asignar: todos están en las divisiones que les tocan.'), { tipo: 'info' }); return; }
    const filas = sug.map(({ a, despues }) => el('div.fl-fila', {}, [el('div.fl-quien', {}, [el('strong.truncar', { text: a.nombre }), el('span.suave.pequeno', { text: despues.map(c => nombreDe(lista(), c)).join(' · ') })])]));
    const m = modal({ titulo: t('Asignar divisiones: {n} atletas', { n: sug.length }), contenido: el('div.formulario', {}, [el('p.suave', { text: t('Por edad el día del meet, equipamiento y levantamientos. Se suman a las que ya tienen; no se quita ninguna.') }), el('div.fl-flight', {}, filas)]), acciones: [
      { texto: t('Cancelar'), variante: 'fantasma' },
      { texto: t('Aplicar'), variante: 'primario', onclick: () => {
        const antes = sug.map(({ a, antes }) => [a, antes]);
        sug.forEach(({ a, despues }) => { a.divisionesExtra = despues; st.ponerAtleta(a); });
        toast(t('Divisiones asignadas.'), { tipo: 'ok', deshacer: () => antes.forEach(([a, x]) => { a.divisionesExtra = x; st.ponerAtleta(a); }) });
        pintar();
      } },
    ] });
    m.el.classList.add('org-ancho');
  }

  /* ---------- CSV de LiftingCast ---------- */
  function importar() {
    let r = { filas: [], errores: [] };
    const area = campo({ etiqueta: t('O pega aquí el contenido del CSV'), multilinea: true, filas: 4 });
    const archivo = el('input', { type: 'file', accept: '.csv,.txt,text/csv', 'aria-label': t('Elegir archivo CSV'), onchange: async e => { const f = e.target.files[0]; if (f) { area.poner(await leerArchivo(f)); revisar(); } } });
    const previa = el('div', { 'aria-live': 'polite' });
    const bAplicar = boton({ texto: t('Importar'), variante: 'primario', deshabilitado: true, cerrar: false });
    function revisar() {
      if (!area.valor().trim()) { r = { filas: [], errores: [] }; reemplazar(previa, el('p.suave.pequeno', { text: t('Elige el archivo «Divisiones» de LiftingCast o de WRPF: verás cómo quedaría antes de importar.') })); bAplicar.bloquear(true); return; }
      r = leerDivisionesCSV(area.valor(), lista());
      r.filas = r.filas.slice(0, Math.max(0, MAX_DIVISIONES - lista().length));
      reemplazar(previa, [
        el('div.fila-juntos', {}, [pildora({ texto: t('{n} listas', { n: r.filas.length }), tono: r.filas.length ? 'ok' : 'neutro' }), r.errores.length ? pildora({ texto: t('{n} con errores', { n: r.errores.length }), tono: 'mal' }) : null]),
        el('div.tabla-caja', {}, el('table.tabla', {}, [el('thead', {}, el('tr', {}, [t('Código'), t('Nombre'), t('Criterios')].map(h => el('th', { text: h })))), el('tbody', {}, r.filas.slice(0, 100).map(d => el('tr', {}, [el('td.datos', { text: d.codigo }), el('td', { text: d.nombre }), el('td.suave', { text: criterios(d) })])))])),
        ...r.errores.slice(0, 10).map(e => el('p.campo-error', { text: `${t('Línea')} ${e.linea}: ${t(e.texto)}` })),
      ]);
      bAplicar.bloquear(!r.filas.length);
    }
    area.entrada.addEventListener('input', revisar);
    revisar();
    const m = modal({ titulo: t('Importar divisiones (LiftingCast)'), contenido: el('div.formulario', {}, [
      el('p.suave.pequeno', { text: t('Columnas: Name, Gender, R/E, Lifts, Score By, Weight Class, Max Weight, Division Code, Hide On Board. Las clases de peso no se guardan: cada atleta se clasifica por su clase.') }),
      el('div.fila', {}, [archivo, boton({ texto: t('Descargar plantilla'), icono: 'descargar', variante: 'secundario', tam: 'chico', onclick: () => descargar('plantilla-divisiones-liftingcast.csv', PLANTILLA_DIVISIONES) })]), area, previa,
    ]), acciones: [{ texto: t('Cancelar'), variante: 'fantasma' }] });
    m.el.classList.add('org-ancho');
    m.el.querySelector('.modal-acciones').append(bAplicar);
    bAplicar.addEventListener('click', () => { guardar([...lista(), ...r.filas]); m.cerrar(); toast(t('{n} divisiones importadas.', { n: r.filas.length }), { tipo: 'ok' }); });
  }

  /* ---------- pintar ---------- */
  function pintar() {
    const ds = lista(), at = st.atletas();
    reemplazar(raiz, [
      el('div.fl-barra', {}, [
        el('div.fila-juntos', {}, [boton({ texto: t('Generar divisiones'), icono: 'rayo', variante: 'primario', onclick: generar }), boton({ texto: t('Añadir división'), icono: 'plus', variante: 'secundario', onclick: () => editar(null) }),
          boton({ texto: t('Asignar a los atletas'), icono: 'usuarios', variante: 'secundario', deshabilitado: !ds.length, onclick: asignar })]),
        el('div.fila-juntos', {}, [boton({ texto: t('Importar CSV'), icono: 'subir', variante: 'secundario', tam: 'chico', onclick: importar }),
          boton({ texto: t('Exportar CSV'), icono: 'descargar', variante: 'secundario', tam: 'chico', deshabilitado: !ds.length, onclick: () => descargar(`${st.id}-divisiones-liftingcast.csv`, divisionesACSV(ds)) })]),
      ]),
      el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Mejor atleta de masters') }), el('div.formulario', {}, [
        interruptor({ etiqueta: t('Coeficiente de edad (McCulloch)'), ayuda: t('Multiplica los puntos de quien tiene más de 40 años, a la edad que cumple el día del meet, en el mejor levantador. Apagado por defecto.'), valor: !!st.meet.masterEdad, onChange: v => st.cambiarMeet({ masterEdad: v }).catch(avisoError) }),
      ])]),
      ds.length
        ? el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Divisiones de premiación') }), el('div.fl-flight', {}, ds.map(d => el('div.fl-fila', {}, [
          el('div.fl-quien', {}, [el('strong.truncar', {}, [el('code', { text: d.codigo }), ` ${d.nombre}`]), el('span.suave.pequeno', { text: `${criterios(d)} · ${t('{n} atletas', { n: at.filter(a => enDivision(a, d)).length })}` })]),
          d.oculta ? pildora({ texto: t('Oculta'), tono: 'aviso' }) : null,
          boton({ icono: 'editar', variante: 'fantasma', etiqueta: t('Editar'), onclick: () => editar(d) }), boton({ icono: 'papelera', variante: 'fantasma', etiqueta: t('Borrar'), onclick: () => borrar(d) }),
        ])))])
        : vacio({ icono: 'trofeo', titulo: t('Aún no hay divisiones de premiación'), texto: t('Genera las de tu federación (Junior, Open, Master × Raw o Equipado × completo, banca o peso muerto) o importa las de LiftingCast.'), accion: { texto: t('Generar divisiones'), icono: 'rayo', onclick: generar } }),
    ]);
  }
  pintar();
  return { nodo: raiz, alActivar: pintar };
}
