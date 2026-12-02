/* ============================================================
   OPENMEETS — Pestaña «Flights» (/organizar/:id/flights): programa del día.
   Sesiones con fecha, hora y plataforma; flights de cada sesión con máximo por flight; «Sugerir flights» con vista previa;
   mover un atleta de flight y ver quién está retirado o no se presentó. Todo se guarda como campos del meet y del atleta.
   ============================================================ */

import { el, reemplazar, clonar } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, campo, select, modal, confirmar, toast, vacio, pildora } from '../../ui.js';
import { inactivo, equipoModalidad } from '../../nucleo/competencia.js';
import { MAX_FLIGHT, sesionesDe, deSesion, sugerirFlights, flightsDeSesion } from '../../nucleo/programa.js';
import { avisoError } from './comun.js';

const LETRAS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

export function montar(st) {
  const raiz = el('div.fl');
  const max = () => st.meet.maxFlight || MAX_FLIGHT;
  const definidas = () => st.meet.sesiones || [];
  const guardar = sesiones => st.cambiarMeet({ sesiones }).catch(avisoError);
  const etiquetaEstado = a => (a.estado === 'retirado' ? t('Retirado') : t('No presentado'));

  /* ---------- sesiones ---------- */
  function editarSesion(s0) {
    const nueva = !s0 || s0.implicita;
    const sig = String(Math.max(0, ...sesionesDe(st.meet).map(x => Number(x.id) || 0)) + 1);
    const s = { id: nueva && !s0 ? sig : s0.id, nombre: s0 && !s0.implicita ? s0.nombre : '', fecha: s0?.fecha || st.meet.fecha || '', hora: s0?.hora || '', plataforma: s0?.plataforma || '' };
    const id = campo({ etiqueta: t('Número o código'), valor: s.id, maxlength: 20, deshabilitado: !!s0, ayuda: t('Es el valor de «Sesión» en cada atleta.') });
    const nombre = campo({ etiqueta: t('Nombre'), valor: s.nombre, placeholder: t('Sesión de la mañana'), maxlength: 60 });
    const fecha = campo({ etiqueta: t('Fecha'), tipo: 'date', valor: s.fecha });
    const hora = campo({ etiqueta: t('Hora'), tipo: 'time', valor: s.hora });
    const plat = select({ etiqueta: t('Plataforma'), opciones: [{ valor: '', texto: t('Cualquiera') }, ...st.plataformas().map(p => ({ valor: p, texto: p }))], valor: s.plataforma });
    const m = modal({ titulo: s0 ? t('Editar sesión') : t('Añadir sesión'), contenido: el('div.formulario', {}, [id, nombre, el('div.formulario-fila', {}, [fecha, hora]), plat]), acciones: [
      { texto: t('Cancelar'), variante: 'fantasma' },
      { texto: t('Guardar'), variante: 'primario', cerrar: false, onclick: () => {
        const nuevoId = id.valor().trim();
        if (!nuevoId) { id.ponerError(t('Escribe un número o código.')); return false; }
        if (!s0 && sesionesDe(st.meet).some(x => String(x.id) === nuevoId)) { id.ponerError(t('Ya existe esa sesión.')); return false; }
        const dato = { id: nuevoId, nombre: nombre.valor().trim() || `${t('Sesión')} ${nuevoId}`, fecha: fecha.valor(), hora: hora.valor(), plataforma: plat.valor() };
        guardar(nueva ? [...definidas(), dato] : definidas().map(x => (String(x.id) === String(s0.id) ? dato : x))).then(pintar);
        m.cerrar();
        return false;
      } },
    ] });
  }

  async function borrarSesion(s) {
    if (!(await confirmar({ titulo: t('Borrar la sesión «{n}»', { n: s.nombre }), texto: t('Sus atletas conservan el número de sesión y no cambian de flight.'), confirmar: t('Borrar'), peligro: true }))) return;
    const antes = clonar(definidas());
    await guardar(definidas().filter(x => String(x.id) !== String(s.id)));
    toast(t('Sesión borrada.'), { deshacer: () => guardar(antes).then(pintar) });
    pintar();
  }

  /* ---------- flights ---------- */
  /** Aplica cambios { id → { grupo, plataforma? } } a los atletas y deja Deshacer. */
  function aplicar(cambios, aviso) {
    const previos = new Map();
    for (const [aid, c] of Object.entries(cambios)) {
      const a = st.atletas().find(x => x.id === aid);
      if (!a) continue;
      previos.set(aid, { grupo: a.grupo, plataforma: a.plataforma });
      Object.assign(a, c); st.ponerAtleta(a);
    }
    toast(aviso, { tipo: 'ok', deshacer: () => { for (const [aid, v] of previos) { const a = st.atletas().find(x => x.id === aid); if (a) { Object.assign(a, v); st.ponerAtleta(a); } } pintar(); } });
    pintar();
  }

  function sugerir(s) {
    const lista = deSesion(st.atletas(), s.id);
    const r = sugerirFlights(lista, { max: max() });
    if (!r.flights.length) { toast(t('Esta sesión no tiene atletas activos.'), { tipo: 'info' }); return; }
    const por = Object.fromEntries(r.flights.map(f => [f, lista.filter(a => r.asignacion[a.id] === f)]));
    const previa = el('div.fl-previa', {}, r.flights.map(f => el('section.fl-flight', {}, [
      el('h3.org-sub', { text: `${t('Flight')} ${f} · ${por[f].length}` }),
      el('p.suave.pequeno', { text: por[f].map(a => `${a.nombre}${a.clase ? ` (${a.sexo === 'F' ? 'F' : 'M'} ${a.clase})` : ''}`).join(', ') }),
    ])));
    const m = modal({ titulo: t('Sugerir flights: {n}', { n: s.nombre }), contenido: el('div.formulario', {}, [el('p.suave', { text: t('Máximo {n} por flight; mujeres primero y de la categoría más liviana a la más pesada. Revisa y aplica.', { n: max() }) }), previa]), acciones: [
      { texto: t('Cancelar'), variante: 'fantasma' },
      { texto: t('Aplicar'), variante: 'primario', icono: 'check', onclick: () => {
        const cambios = {};
        for (const a of lista) { const g = r.asignacion[a.id]; if (g && (a.grupo !== g || (s.plataforma && a.plataforma !== s.plataforma))) cambios[a.id] = { grupo: g, ...(s.plataforma ? { plataforma: s.plataforma } : {}) }; }
        aplicar(cambios, t('Flights listos para {n} atletas.', { n: Object.keys(cambios).length }));
      } },
    ] });
    return m;
  }

  function filaAtleta(a) {
    const letras = [...new Set([...LETRAS.slice(0, 8), a.grupo].filter(Boolean))];
    const flight = select({ etiqueta: t('Flight de {nombre}', { nombre: a.nombre }), opciones: [{ valor: '', texto: t('Sin flight') }, ...letras.map(l => ({ valor: l, texto: l }))], valor: a.grupo || '', onChange: v => aplicar({ [a.id]: { grupo: v } }, t('{nombre} pasó al flight {f}.', { nombre: a.nombre, f: v || t('(sin flight)') })) });
    return el('div.fl-fila', { dataset: { id: a.id } }, [
      el('span.datos.fl-lote', { text: a.lote ? `#${a.lote}` : '—' }),
      el('span.fl-quien', {}, [el('strong.truncar', { text: a.nombre }), el('span.suave.pequeno.truncar', { text: [a.sexo === 'F' ? t('Mujer') : t('Hombre'), a.clase, a.division, t(equipoModalidad(a))].filter(Boolean).join(' · ') })]),
      inactivo(a) ? pildora({ texto: etiquetaEstado(a), tono: 'aviso' }) : null,
      inactivo(a) ? boton({ texto: t('Reincorporar'), variante: 'fantasma', tam: 'chico', onclick: () => { delete a.estado; st.ponerAtleta(a); pintar(); } }) : flight,
    ]);
  }

  function tarjetaSesion(s) {
    const lista = deSesion(st.atletas(), s.id);
    const activos = lista.filter(a => !inactivo(a)).length;
    const flights = flightsDeSesion(st.atletas(), s.id, max());
    const fuera = lista.length - activos;
    return el('section.panel.fl-sesion', { dataset: { sesion: s.id } }, [
      el('header.fl-cab', {}, [
        el('div', {}, [el('h2.org-sec-titulo', { text: s.nombre }), el('p.suave.pequeno', { text: [s.fecha, s.hora, s.plataforma, `${activos} ${t('atletas')}`, fuera ? `${fuera} ${t('fuera')}` : ''].filter(Boolean).join(' · ') })]),
        el('div.fila-juntos', {}, [
          boton({ texto: t('Sugerir flights'), icono: 'rayo', variante: 'primario', tam: 'chico', onclick: () => sugerir(s) }),
          boton({ texto: s.implicita ? t('Guardar sesión') : t('Editar'), icono: 'editar', variante: 'secundario', tam: 'chico', onclick: () => editarSesion(s) }),
          s.implicita ? null : boton({ icono: 'papelera', variante: 'fantasma', tam: 'chico', etiqueta: t('Borrar la sesión «{n}»', { n: s.nombre }), onclick: () => borrarSesion(s) }),
        ]),
      ]),
      flights.length ? flights.map(f => el('div.fl-flight', {}, [
        el('h3.org-sub', {}, [f.flight ? `${t('Flight')} ${f.flight}` : t('Sin flight'), ` · ${f.atletas.length}/${max()} `, f.llenos ? pildora({ texto: t('Pasa del máximo'), tono: 'aviso' }) : null]),
        ...(deSesion(st.atletas(), s.id).filter(a => (a.grupo || '') === f.flight).sort((x, y) => inactivo(x) - inactivo(y) || (Number(x.lote) || 9999) - (Number(y.lote) || 9999)).map(filaAtleta)),
      ])) : el('p.suave', { text: t('Aún no hay atletas en esta sesión. Asígnalos desde la pestaña Atletas.') }),
    ]);
  }

  function pintar() {
    const sesiones = sesionesDe(st.meet);
    const tope = campo({ etiqueta: t('Máximo de atletas por flight'), modo: 'numeric', valor: String(max()), onChange: v => { const n = Math.floor(Number(v)); if (n >= 1 && n <= 100) st.cambiarMeet({ maxFlight: n }).then(pintar).catch(avisoError); else tope.ponerError(t('Escribe un número entre 1 y 100.')); } });
    reemplazar(raiz, [
      el('div.fl-barra', {}, [el('div', {}, [el('h2.org-sec-titulo', { text: t('Programa del día') }), el('p.suave.pequeno', { text: t('Una sesión es un bloque de la jornada; dentro se reparten los flights.') })]), tope, boton({ texto: t('Añadir sesión'), icono: 'plus', variante: 'primario', onclick: () => editarSesion(null) })]),
      sesiones.length ? sesiones.map(tarjetaSesion) : vacio({ icono: 'calendario', titulo: t('Aún no hay sesiones'), texto: t('Crea una sesión con su fecha, hora y plataforma; luego reparte a los atletas en flights.'), accion: { texto: t('Añadir sesión'), icono: 'plus', onclick: () => editarSesion(null) } }),
    ]);
  }

  pintar();
  let tocando = 0;
  const baja = st.escuchar(() => { clearTimeout(tocando); tocando = setTimeout(() => { if (!document.activeElement?.closest?.('.fl')) pintar(); }, 120); });
  return { nodo: raiz, salir: () => { baja(); clearTimeout(tocando); }, alActivar: pintar };
}
