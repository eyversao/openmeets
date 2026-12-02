/* ============================================================
   OPENMEETS — Pestaña «Herramientas» (/organizar/:id/herramientas): papelería imprimible, estadísticas,
   medallas, ayudante de antidopaje y revisor de problemas. La lógica vive en nucleo/herramientas.js.
   ============================================================ */

import { el, reemplazar, numero, hora } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, select, campo, pildora, vacio } from '../../ui.js';
import { sesionesDe, flightsDeSesion } from '../../nucleo/programa.js';
import * as H from '../../nucleo/herramientas.js';
import { indiceAnclas } from './comun.js';

const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`;
const tabla = (cab, filas) => el('div.tabla-caja', {}, el('table.he-tabla', {}, [el('thead', {}, el('tr', {}, cab.map(c => el('th', { text: c })))), el('tbody', {}, filas.map(f => el('tr', {}, f.map(c => el('td', { text: c })))))]));
const sec = (titulo, ayuda, hijos) => el('section.panel.he-sec', {}, [el('h2.org-sec-titulo', { text: titulo }), ayuda ? el('p.suave.pequeno', { text: ayuda }) : null, ...hijos]);

export function montar(st) {
  const raiz = el('div.apilar-grande.he');
  const sem = { v: Math.random().toString(36).slice(2, 8) };
  const sel = { sesion: '', grupo: '', hoja: 'checkin', top: 3 };

  /* ---------- papelería ---------- */
  const marco = el('iframe.he-marco', { title: t('Vista previa de la hoja') });
  function pintarHoja() { marco.srcdoc = H.hojaHtml(st.meet, sel, t, location.origin); }
  function papeleria() {
    const sesiones = sesionesDe(st.meet);
    const flights = sel.sesion ? flightsDeSesion(st.meet.atletas || [], sel.sesion).map(f => f.flight).filter(Boolean) : [];
    return sec(t('Papelería'), t('Hojas listas para imprimir por sesión y flight.'), [
      el('div.formulario-fila', {}, [
        select({ etiqueta: t('Hoja'), opciones: H.HOJAS.map(([v, x]) => ({ valor: v, texto: t(x) })), valor: sel.hoja, onChange: v => { sel.hoja = v; pintarTodo(); } }),
        select({ etiqueta: t('Sesión'), opciones: [{ valor: '', texto: t('Todas') }, ...sesiones.map(s => ({ valor: String(s.id), texto: s.nombre }))], valor: sel.sesion, onChange: v => { sel.sesion = v; sel.grupo = ''; pintarTodo(); } }),
        select({ etiqueta: t('Flight'), opciones: [{ valor: '', texto: t('Todos') }, ...flights.map(f => ({ valor: f, texto: f }))], valor: sel.grupo, onChange: v => { sel.grupo = v; pintarHoja(); } }),
        sel.hoja === 'premiacion' ? select({ etiqueta: t('Mostrar los primeros'), opciones: [1, 2, 3, 4, 5].map(n => ({ valor: String(n), texto: String(n) })), valor: String(sel.top), onChange: v => { sel.top = Number(v); pintarHoja(); } }) : null,
      ]),
      boton({ texto: t('Imprimir'), icono: 'descargar', variante: 'primario', onclick: () => { marco.contentWindow.focus(); marco.contentWindow.print(); } }),
      marco,
    ]);
  }

  /* ---------- estadísticas ---------- */
  function estadisticas() {
    const e = H.estadisticas(st.meet);
    if (!e.grupos.length) return sec(t('Estadísticas'), null, [vacio({ icono: 'usuarios', titulo: t('Aún no hay atletas'), texto: t('Cuando haya intentos aparecerán aquí.') })]);
    const filas = e.grupos.map(g => [g.plataforma || '—', g.sesion || '—', String(g.atletas), `${g.hechos} / ${g.hechos + g.restantes}`, String(g.restantes)]);
    const ritmo = [...e.ritmo.entries()].map(([p, r]) => (r.medio
      ? el('p', { text: `${p || '—'}: ${t('promedio entre intentos')} ${mmss(r.medio)} · ${t('el más rápido')} ${mmss(r.rapido.ms)} (${r.rapido.nombre}) · ${t('el más lento')} ${mmss(r.lento.ms)} (${r.lento.nombre})${r.fin ? ` · ${t('fin estimado')} ${hora(r.fin)}` : ''}` })
      : el('p.suave', { text: `${p || '—'}: ${t('aún no hay suficientes decisiones para medir el ritmo.')}` })));
    return sec(t('Estadísticas'), t('El ritmo sale de la hora de cada decisión registrada en la actividad del meet; las pausas de más de 20 minutos no cuentan.'), [tabla([t('Plataforma'), t('Sesión'), t('Atletas'), t('Intentos hechos'), t('Restantes')], filas), ...ritmo]);
  }

  /* ---------- medallas ---------- */
  function medallas() {
    const m = H.medallas(st.meet);
    if (!m.grupos.length) return sec(t('Medallas'), null, [el('p.suave', { text: t('Aún no hay atletas.') })]);
    return sec(t('Medallas'), t('Oro con 1 atleta en la categoría, plata con 2 y bronce con 3 o más.'), [
      tabla([t('División'), t('Oro'), t('Plata'), t('Bronce')], [...Object.entries(m.divisiones).map(([d, x]) => [d, x.oro, x.plata, x.bronce].map(String)), [t('Total'), m.total.oro, m.total.plata, m.total.bronce].map(String)]),
      tabla([t('Categoría'), t('Atletas'), t('Oro'), t('Plata'), t('Bronce')], m.grupos.map(g => [g.nombre, g.atletas, g.oro, g.plata, g.bronce].map(String))),
    ]);
  }

  /* ---------- antidopaje ---------- */
  function antidopaje() {
    const semilla = campo({ etiqueta: t('Semilla del sorteo'), valor: sem.v, ayuda: t('Con la misma semilla sale la misma lista.'), onChange: v => { sem.v = v.trim() || sem.v; pintarTodo(); } });
    const r = H.antidopaje(st.meet, sem.v);
    const fila = (x, origen) => [x.a.nombre, `${x.a.division} · ${x.a.clase || ''}`, x.dots > 0 ? numero(x.dots, { dec: 2 }) : '—', origen];
    return sec(t('Ayudante de antidopaje'), t('Sugerencia: el 10 % con más DOTS y otro 10 % al azar del resto. Sin retirados ni no presentados.'), [
      semilla, boton({ texto: t('Otro sorteo'), icono: 'refrescar', variante: 'secundario', tam: 'chico', onclick: () => { sem.v = Math.random().toString(36).slice(2, 8); pintarTodo(); } }),
      r.elegibles ? tabla([t('Nombre'), t('Categoría'), 'DOTS', t('Motivo')], [...r.top.map(x => fila(x, t('Más DOTS'))), ...r.azar.map(x => fila(x, t('Al azar')))]) : el('p.suave', { text: t('Aún no hay atletas.') }),
    ]);
  }

  /* ---------- revisor ---------- */
  function revisor() {
    const l = H.problemas(st.meet);
    return sec(t('Revisor de problemas'), t('Incluye las reglas de la IPF, IPL, WRPF, USPA y USAPL: categorías, equipamiento, edades, incrementos, 4.º intento, racks y pesaje.'), [l.length
      ? el('ul.he-problemas', {}, l.map(p => el('li.fila', {}, [el('span', { text: t(p.texto, p.datos) }), boton({ texto: t('Ir a arreglar'), variante: 'fantasma', tam: 'chico', onclick: () => st.irA(p.tab) })])))
      : el('p', {}, [pildora({ texto: t('Todo en orden'), tono: 'ok' })])]);
  }

  /* ---------- acta de récords ---------- */
  function actaRecords() {
    return sec(t('Acta de récords'), t('Documento para imprimir o guardar como PDF con cada récord batido en el meet, el récord anterior y espacio para las firmas de los jueces. Va al final del acta oficial.'), [
      boton({ texto: t('Abrir el acta de récords'), icono: 'documento', variante: 'secundario', href: `/meets/${encodeURIComponent(st.id)}/acta`, target: '_blank', rel: 'noopener', 'data-externo': '' }),
    ]);
  }

  /** Índice al principio: un botón por tarjeta (se arma solo con los títulos, así una tarjeta nueva entra sin tocar nada más). */
  function pintarTodo() {
    const tarjetas = [papeleria(), estadisticas(), medallas(), antidopaje(), revisor(), actaRecords()].filter(Boolean);
    const indice = indiceAnclas(tarjetas.map((n, i) => { n.id = `he-${i}`; return { id: n.id, texto: n.querySelector?.('h2')?.textContent || t('Herramienta') }; }), t('Herramientas'));
    reemplazar(raiz, [indice, ...tarjetas]); pintarHoja();
  }
  pintarTodo();
  let tocando = 0;
  const baja = st.escuchar(() => { clearTimeout(tocando); tocando = setTimeout(() => { if (!document.activeElement?.closest?.('.he')) pintarTodo(); }, 400); });
  return { nodo: raiz, salir: () => { baja(); clearTimeout(tocando); }, alActivar: pintarTodo };
}
