/* ============================================================
   OPENMEETS — Teléfono del coach  (/meets/:id/coach?c=<código>)
   El coach entra con el código (o QR) de un atleta o de su equipo, ve a sus atletas, a quién le toca,
   el reloj de declaración y declara o cambia el siguiente peso. Las reglas viven en nucleo/declaraciones.js;
   el servidor las vuelve a comprobar. Según el modo del meet, la mesa aprueba o se aplica sola.
   ============================================================ */

import { el, reemplazar, leerNumero, numero } from '../util.js';
import { t } from '../i18n.js';
import { boton, campo, pildora, pildoraConexion, errorEstado, esqueletoLista, toast } from '../ui.js';
import { abrirCanal } from '../canal.js';
import { LEVANTES, pesoMinimo } from '../nucleo/competencia.js';
import { validarDeclaracion, siguienteIntento, posicionEnTarima, plazoRestante, INCREMENTO, NOMBRE_MODO, codigoDeTexto } from '../nucleo/declaraciones.js';
import { decl } from '../declaraciones-api.js';
import { bloquePerfil } from './_perfil-atleta.js';

const clave = id => `openmeets.coach.${id}`;
const guardado = id => { try { return localStorage.getItem(clave(id)) || ''; } catch { return ''; } };
const recordar = (id, c) => { try { localStorage.setItem(clave(id), c); } catch { /* sin almacenamiento */ } };
const POS = { tarima: ['Está en tarima', 'aviso'], siguiente: ['Es el siguiente', 'ok'], cola: ['En la cola', 'neutro'], fuera: ['Esperando su turno', 'neutro'] };
const mmss = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default async function (ctx) {
  const { raiz, params, app } = ctx;
  const id = params.id;
  app.estilos('coach');
  app.titulo(t('Coach'));
  const pagina = nodo => reemplazar(raiz, el('div.contenedor.contenedor-estrecho.coach', {}, nodo));

  if (!(await decl.disponible())) {
    pagina(errorEstado({ titulo: t('No disponible en la nube'), texto: t('La declaración desde el teléfono necesita el servidor de la mesa. Pídele a la mesa el peso del siguiente intento.') }));
    return;
  }

  /* ---------- entrada con el código ---------- */
  const desdeUrl = codigoDeTexto(ctx.consulta.get('c'));
  const pedirCodigo = (aviso = '') => {
    const c = campo({ etiqueta: t('Tu código'), placeholder: 'K7M2QX9P', autocompletar: 'off', maxlength: 60, autocapitalize: 'characters', ayuda: t('Está en tu QR o en la hoja que te dio la mesa.'), error: aviso || undefined });
    const f = el('form.formulario.coach-entrada', { novalidate: true, onsubmit: e => { e.preventDefault(); const k = codigoDeTexto(c.valor()); if (!k) { c.ponerError(t('Escribe el código completo.')); return; } iniciar(k); } }, [c, boton({ texto: t('Entrar'), icono: 'check', variante: 'primario', tipo: 'submit', ancho: true })]);
    pagina([el('h1.titular.coach-titulo', { text: t('Declarar intentos') }), f]);
  };
  const cargando = () => pagina([el('h1.titular.coach-titulo', { text: t('Declarar intentos') }), esqueletoLista(2)]);

  async function iniciar(codigo) {
    cargando();
    let r;
    try { r = await decl.entrar(id, codigo); } catch (e) {
      try { localStorage.removeItem(clave(id)); } catch { /* sin almacenamiento */ }
      if (e.estado === 403 || e.estado === 429) { pedirCodigo(e.message); return; }
      pagina(errorEstado({ titulo: t('No logramos abrir tu panel'), texto: e.message, pasos: [t('Revisa la Wi-Fi del recinto.')], reintentar: () => iniciar(codigo) }));
      return;
    }
    recordar(id, codigo);
    await panel(codigo, r);
  }

  /* ---------- panel ---------- */
  async function panel(codigo, r) {
    let meet = null;
    try { meet = await ctx.api.meet(id); } catch (e) {
      pagina(errorEstado({ titulo: t('No encontramos este meet'), texto: e.message })); return;
    }
    app.titulo(`${t('Coach')} · ${meet.nombre}`);
    const e = { aids: r.aids, modo: r.modo, items: r.items, desfase: (r.ahora || Date.now()) - Date.now(), vivo: meet.vivo || {} };
    const ahora = () => Date.now() + e.desfase;
    const canal = abrirCanal(id, { rol: 'publico' });
    const conexion = pildoraConexion(canal.estado());
    const baja = [canal.alEstado(s => conexion.poner(s))];
    const tarjetas = new Map();
    const lista = el('div.coach-lista');
    const modo = el('p.coach-modo');
    const atletas = () => (meet.atletas || []).filter(a => e.aids.includes(a.id));
    const vivoDe = a => e.vivo[a.plataforma] || meet.vivo?.[a.plataforma] || null;

    function tarjeta(a) {
      const caja = el('article.coach-atleta', { dataset: { id: a.id } });
      let sigClave = '', ent = null, aviso = null, btn = null, reloj = null, pos = null, pend = null, sig = null;

      function armar() {
        const a2 = atletas().find(x => x.id === a.id) || a;
        sig = siguienteIntento(a2);
        sigClave = sig ? `${sig.lev}${sig.n}` : 'fin';
        pos = el('span'); reloj = el('div.coach-reloj.datos', { role: 'timer', hidden: true }); aviso = el('p.coach-aviso', { role: 'status', 'aria-live': 'polite' }); pend = el('div.coach-pendiente');
        const cab = el('div.coach-fila', {}, [el('div', {}, [el('strong.coach-nombre', { text: a2.nombre }), el('p.coach-sub', { text: [a2.plataforma, a2.club].filter(Boolean).join(' · ') })]), pos]);
        if (!sig) { reemplazar(caja, [cab, el('p.coach-sub', { text: t('Ya terminó sus intentos.') })]); ent = btn = null; return; }
        const base = Number(sig.kg) > 0 ? Number(sig.kg) : pesoMinimo(a2, sig.lev, sig.n);
        ent = campo({ etiqueta: `${t(LEVANTES[sig.lev])} · ${t('intento')} ${sig.n + 1}`, modo: 'decimal', valor: base > 0 ? String(base).replace('.', ',') : '', autocompletar: 'off', onInput: revisar });
        const paso = d => { const v = (leerNumero(ent.valor()) || base || 0) + d; ent.poner(String(Math.max(0, Math.round(v * 10) / 10)).replace('.', ',')); revisar(); };
        btn = boton({ texto: t('Declarar'), icono: 'check', variante: 'primario', tam: 'grande', ancho: true, onclick: enviar });
        reemplazar(caja, [cab, reloj, el('div.coach-pasos', {}, [boton({ icono: 'menos', variante: 'secundario', etiqueta: t('Restar {n} kg', { n: INCREMENTO }), onclick: () => paso(-INCREMENTO) }), ent, boton({ icono: 'plus', variante: 'secundario', etiqueta: t('Sumar {n} kg', { n: INCREMENTO }), onclick: () => paso(INCREMENTO) })]), aviso, btn, pend]);
      }

      const actual = () => atletas().find(x => x.id === a.id) || a;
      const leer = () => { const v = leerNumero(ent.valor()); return v > 0 ? v : 0; };
      const comprobar = () => validarDeclaracion({ meet, atleta: actual(), lev: sig.lev, n: sig.n, kg: leer(), ahora: ahora(), vivo: vivoDe(actual()) });

      function revisar() {
        if (!ent) return;
        const v = comprobar();
        aviso.textContent = v.ok ? '' : t(v.motivo);
        aviso.dataset.tipo = v.ok ? '' : 'mal';
        btn.bloquear(!v.ok || e.modo === 'apagada');
      }

      async function enviar() {
        const v = comprobar();
        if (!v.ok) { revisar(); return; }
        btn.cargando(true);
        try {
          const r2 = await decl.declarar(id, codigo, { aid: a.id, lev: sig.lev, n: sig.n, kg: v.kg });
          e.items = [...e.items.filter(x => x.id !== r2.item.id), r2.item];
          aviso.dataset.tipo = 'ok';
          aviso.textContent = r2.estado === 'aplicada' ? t('Listo: {kg} kg declarados.', { kg: numero(v.kg, { max: 2 }) }) : t('Enviado a la mesa: {kg} kg. Espera su aprobación.', { kg: numero(v.kg, { max: 2 }) });
          try { navigator.vibrate?.(30); } catch { /* sin vibración */ }
        } catch (er) { aviso.dataset.tipo = 'mal'; aviso.textContent = er.message; toast(er.message, { tipo: 'error' }); } finally { btn.cargando(false); }
      }

      return {
        nodo: caja,
        /** Se llama cada segundo y con cada cambio del meet: solo toca lo que cambia (el campo que se escribe no se pisa). */
        actualizar() {
          const a2 = actual(), s = siguienteIntento(a2);
          if ((s ? s.lev + s.n : 'fin') !== sigClave || !caja.firstChild) armar();
          const vivo = vivoDe(a2);
          const p = posicionEnTarima(vivo, a2.id);
          pos.replaceChildren(pildora({ texto: t(POS[p][0]), tono: POS[p][1] }));
          caja.dataset.pos = p;
          if (!ent) return;
          const rest = plazoRestante(vivo, a2.id, ahora());
          reloj.hidden = rest === null;
          if (rest !== null) { reloj.textContent = `${t('Tiempo para declarar')}: ${mmss(rest)}`; reloj.dataset.fin = rest === 0 ? '1' : ''; }
          const mio = e.items.filter(x => x.aid === a2.id && x.lev === sig.lev && x.n === sig.n && x.estado === 'pendiente').pop();
          pend.replaceChildren(...(mio ? [pildora({ texto: t('Pendiente de la mesa: {kg} kg', { kg: numero(mio.kg, { max: 2 }) }), tono: 'aviso' })] : []));
          if (!aviso.dataset.tipo || aviso.dataset.tipo === 'mal') revisar();
        },
      };
    }

    function pintar() {
      const l = atletas();
      modo.textContent = t(NOMBRE_MODO[e.modo] || NOMBRE_MODO.mesa);
      if (!l.length) { reemplazar(lista, el('p.coach-sub', { text: t('Aún no hay atletas con este código en el meet.') })); tarjetas.clear(); return; }
      for (const a of l) { if (!tarjetas.has(a.id)) { const x = tarjeta(a); tarjetas.set(a.id, x); lista.append(x.nodo); } }
      for (const [aid, x] of tarjetas) { if (!l.some(a => a.id === aid)) { x.nodo.remove(); tarjetas.delete(aid); } else x.actualizar(); }
    }

    baja.push(canal.escucharMeet(m => { if (m && m.id === id) { meet = m; pintar(); } }));
    baja.push(canal.escucharVivo(v => { e.vivo = v; pintar(); }));
    const reloj1 = setInterval(pintar, 1000);
    const sondeo = setInterval(async () => { try { const x = await decl.entrar(id, codigo); Object.assign(e, { aids: x.aids, modo: x.modo, items: x.items, desfase: (x.ahora || Date.now()) - Date.now() }); pintar(); } catch { /* sin red: el canal avisa */ } }, 8000);

    pagina([
      el('div.coach-cab', {}, [el('div', {}, [el('p.etiqueta', { text: r.tipo === 'club' ? t('Equipo') : t('Atleta') }), el('h1.titular.coach-titulo', { text: r.nombre || meet.nombre })]), conexion]),
      modo, lista,
      el('div.coach-perfiles', {}, atletas().map(a => el('details.coach-perfil', {}, [el('summary', { text: `${t('Foto y canción')} · ${a.nombre}` }), bloquePerfil({ meetId: id, atleta: a, codigo })]))),
      el('p.coach-sub', { text: t('Subes de {n} en {n} kg. Tras un intento válido hay que subir; el minuto para declarar corre desde la decisión.', { n: numero(INCREMENTO, { max: 1 }) }) }),
    ]);
    pintar();
    return () => { clearInterval(reloj1); clearInterval(sondeo); baja.forEach(f => f()); canal.cerrar(); };
  }

  let salir = null;
  const c0 = desdeUrl || codigoDeTexto(guardado(id));
  if (c0) { cargando(); const r = await decl.entrar(id, c0).then(x => x, e => e); if (r instanceof Error) { try { localStorage.removeItem(clave(id)); } catch { /* sin almacenamiento */ } if (r.estado === 403 || r.estado === 429) pedirCodigo(r.message); else pagina(errorEstado({ titulo: t('No logramos abrir tu panel'), texto: r.message, reintentar: () => iniciar(c0) })); } else { recordar(id, c0); salir = await panel(c0, r); } } else pedirCodigo();
  return () => salir?.();
}
