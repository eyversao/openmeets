/* ============================================================
   OPENMEETS — Pestaña «Transmisión» (regie) /organizar/:id/regie
   Controla qué enseña el HUD de OBS (/meets/:id/hud). AUTO: el HUD sigue el vivo y la regie solo interviene;
   MANUAL: la escena la fija el operador. Cada escena tiene su miniatura en vivo (el mismo componente del HUD)
   y atajos 1-9. También genera las imágenes para redes (récord, resultado de un atleta, podio).
   ============================================================ */

import { el, reemplazar, copiar } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, campo, select, segmentado, interruptor, toast } from '../../ui.js';
import * as C from '../../nucleo/competencia.js';
import { ESCENAS, REGIE_INICIAL, normalizarRegie, escenaEfectiva, datosEscena, categoriasConTotal, logoActual, intervencion, inicioDeSesion } from '../../nucleo/regie.js';
import { sesionesDe, flightsDeSesion } from '../../nucleo/programa.js';
import { recordsConImagen } from '../../nucleo/tarjeta-social.js';
import { vistaTarima, momentoTarima } from '../pantalla-datos.js';
import { crearFranjaAtleta, construirEscena } from '../hud-escenas.js';
import { abrirImagenRedes } from '../tarjeta-render.js';
import { avisoError } from './comun.js';
import { momentoObs } from '../../nucleo/obs.js';
import { detectarNube } from '../../nube/modo.js';
import { crearPanelObs } from './regie-obs.js';
import { crearBandeja } from './regie-bandeja.js';
import { registro } from '../../nucleo/comandos.js';

const MAX_LOGOS_CHARS = 56000;                          // el canal admite 64 KB por mensaje
const PRESETS = ['Volvemos en 10 min', 'Descanso entre grupos', 'Cambio de discos'];

/** Reduce una imagen a un data URL pequeño (PNG o WebP) para mandarla por el canal. */
async function logoPequeno(archivo) {
  const bmp = await createImageBitmap(archivo);
  for (const k of [320, 240, 160]) {
    const e = Math.min(1, k / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * e)); c.height = Math.max(1, Math.round(bmp.height * e));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    for (const [tipo, q] of [['image/webp', .85], ['image/png']]) { const u = c.toDataURL(tipo, q); if (u.length <= 38000 && u.startsWith(`data:${tipo}`)) return u; }
  }
  throw new Error(t('Ese logo pesa demasiado: usa una imagen más sencilla.'));
}

export function montar(st) {
  const app = st.ctx.app;
  ['luces', 'pantalla', 'regie'].forEach(n => app.estilos(n));
  let plat = st.plataformas()[0];
  const regies = {};
  let desde = Date.now(), timer = 0, activo = false;
  const regie = () => regies[plat] || normalizarRegie(st.meet.regie?.[plat] || REGIE_INICIAL);

  /* ---------- publicar ---------- */
  function publicar(cambios) {
    regies[plat] = normalizarRegie({ ...regie(), ...cambios });
    desde = Date.now();
    pintarControles(); refrescar();
    Promise.resolve(st.canal.publicarRegie(plat, regies[plat])).catch(e => (e.estado >= 400 && e.estado < 500 ? avisoError(e) : toast(t('Sin conexión: la regie se enviará cuando vuelva la red.'), { tipo: 'error' })));
  }
  let fijar = false, ultima = '';                       // fijar: la escena elegida no vuelve sola al vivo; ultima: para «Repetir»
  function elegir(id) {
    ultima = id;
    if (regie().modo === 'manual') publicar({ escena: id });
    else publicar(intervencion(id, regie().seg, fijar));
  }

  /* ---------- miniaturas ---------- */
  const minis = new Map();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(es => es.forEach(e => e.target.style.setProperty('--k', String(e.contentRect.width / 1920)))) : null;
  const rejilla = el('div.rg-escenas', { role: 'group', 'aria-label': t('Escenas del HUD') });
  ESCENAS.forEach((e, i) => {
    const escenario = el('div.rg-escenario');
    const mini = el('div.rg-mini', { 'aria-hidden': 'true' }, escenario);
    const aire = el('span.rg-aire', { text: t('Al aire'), hidden: true });
    const b = el('button.rg-esc', { type: 'button', 'aria-label': `${i + 1}. ${t(e.texto)}`, onclick: () => elegir(e.id) }, [mini, el('span.rg-esc-pie', {}, [el('kbd', { text: String(i + 1) }), el('b', { text: t(e.texto) }), aire])]);
    const fa = e.id === 'atleta' ? crearFranjaAtleta('abajo') : null;
    if (fa) escenario.append(fa.franja);
    ro?.observe(mini);
    minis.set(e.id, { b, escenario, aire, fa, firma: null });
    rejilla.append(b);
  });

  const vacioMini = texto => el('p.rg-vacio', { text: texto });
  function refrescar() {
    const r = regie();
    const vivo = st.vivos[plat] || st.meet.vivo?.[plat];
    const vt = vistaTarima(st.meet, vivo);
    const ahora = Date.now();
    const aire = escenaEfectiva(r, vt, vivo, ahora, desde, st.meet);
    for (const [id, m] of minis) {
      if (id === 'atleta') {
        m.fa.visible(vt.hayAtleta); m.fa.pintar(vt, st.meet);
        if (m._vacio !== !vt.hayAtleta) { m._vacio = !vt.hayAtleta; m._nota?.remove(); m._nota = m._vacio ? vacioMini(t('Sin atleta en tarima')) : null; if (m._nota) m.escenario.append(m._nota); }
      } else {
        const d = id === 'oculto' ? null : datosEscena(id, st.meet, vt, vivo, r);
        const f = id + (d ? (id === 'patro' ? d.logos.indexOf(logoActual(d.logos, d.seg, ahora)) + ':' + d.logos.length : JSON.stringify(d)) : '');
        if (m.firma !== f) {
          m.firma = f;
          const nodo = d && construirEscena(id, d, 'abajo', ahora);
          if (nodo) nodo.classList.add('entra');
          m.escenario.replaceChildren(nodo || vacioMini(id === 'oculto' ? t('Pantalla limpia') : t('Sin datos todavía')));
        }
      }
      const sel = r.modo === 'manual' ? (r.escena || 'atleta') === id : r.escena === id;
      m.b.classList.toggle('aire', aire === id); m.b.classList.toggle('fijada', sel);
      m.b.setAttribute('aria-pressed', sel ? 'true' : 'false');
      m.aire.hidden = aire !== id;
    }
    estado.textContent = r.modo === 'auto'
      ? (r.escena ? t('AUTO con una intervención: {e}. Pulsa «Atleta en tarima» para volver a seguir el vivo.', { e: t(ESCENAS.find(e => e.id === r.escena)?.texto || '') }) : t('AUTO: el HUD sigue el vivo solo (atleta con su foto, reloj, luces, récord; sin nadie en tarima rota siguientes, clasificación y patrocinadores). Pulsa una escena para intervenir unos segundos.'))
      : t('MANUAL: el HUD enseña lo que elijas, aunque cambie el vivo.');
  }

  /* ---------- controles ---------- */
  const estado = el('p.suave.pequeno', { role: 'status' });
  const url = () => `${location.origin}/meets/${encodeURIComponent(st.id)}/hud?t=${encodeURIComponent(plat)}`;
  const cambiarModo = v => {
    if (v === regie().modo) return;
    publicar(v === 'manual' ? { modo: 'manual', escena: escenaEfectiva(regie(), vistaTarima(st.meet, st.vivos[plat]), st.vivos[plat], Date.now(), desde, st.meet) } : { modo: 'auto', escena: '', dur: 0 });
  };
  const modo = segmentado({ etiqueta: t('Modo'), opciones: [{ valor: 'auto', texto: 'AUTO' }, { valor: 'manual', texto: 'MANUAL' }], valor: 'auto', onChange: cambiarModo });
  const selPlat = st.plataformas().length > 1 ? select({ etiqueta: t('Plataforma'), opciones: st.plataformas(), valor: plat, onChange: v => { plat = v; modo.poner?.(regie().modo, false); pintarControles(); refrescar(); } }) : null;
  const barra = el('div.rg-barra', {}, [selPlat, modo,
    boton({ texto: t('Copiar enlace del HUD'), icono: 'enlace', variante: 'secundario', onclick: async () => { await copiar(url()); toast(t('Enlace copiado. En OBS: Fuente de navegador, 1920×1080.'), { tipo: 'ok' }); } }),
    boton({ texto: t('Abrir el HUD'), icono: 'pantalla', variante: 'fantasma', href: url(), target: '_blank', rel: 'noopener' })]);

  const selCat = select({ etiqueta: t('Categoría del podio'), opciones: [{ valor: '', texto: t('La del atleta en tarima') }], onChange: v => publicar({ cat: v }) });
  const textoPausa = campo({ etiqueta: t('Texto de la pausa'), valor: '', placeholder: t('Volvemos en 10 min'), maxlength: 120, onChange: v => publicar({ texto: v }) });
  const presets = el('div.fila', {}, PRESETS.map(p => boton({ texto: t(p), variante: 'fantasma', onclick: () => { textoPausa.poner(t(p)); publicar({ texto: t(p), escena: 'pausa', dur: 0 }); } })));
  const logosLista = el('ul.rg-logos');
  const selSeg = select({ etiqueta: t('Segundos por logo'), opciones: ['5', '8', '12', '20'], valor: '8', onChange: v => publicar({ patro: { ...regie().patro, seg: Number(v) } }) });
  const archivos = el('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': t('Subir logos'), onchange: async e => {
    const nuevos = [];
    for (const f of [...e.target.files]) { try { nuevos.push(await logoPequeno(f)); } catch (x) { toast(x.message, { tipo: 'error' }); } }
    e.target.value = '';
    agregarLogos(nuevos);
  } });
  const urlLogo = campo({ etiqueta: t('O pega la dirección (https://…) de un logo'), placeholder: 'https://', tipo: 'url' });
  function agregarLogos(nuevos) {
    const logos = [...regie().patro.logos, ...nuevos].slice(0, 8);
    if (logos.join('').length > MAX_LOGOS_CHARS) { toast(t('Entre todos los logos pesan demasiado: quita alguno.'), { tipo: 'error' }); return; }
    publicar({ patro: { ...regie().patro, logos } });
  }
  const logosForm = el('div.apilar', {}, [
    el('label.campo-etiqueta', {}, [t('Logos de patrocinadores'), archivos]), urlLogo,
    boton({ texto: t('Añadir por dirección'), variante: 'secundario', onclick: () => { const u = urlLogo.valor().trim(); if (!/^https?:\/\//i.test(u)) { toast(t('La dirección debe empezar por https://'), { tipo: 'error' }); return; } urlLogo.poner(''); agregarLogos([u]); } }),
    logosLista, selSeg,
  ]);

  /* ---------- transmisión: tiempos, aspecto, fondos y cuenta regresiva ---------- */
  const selDur = select({ etiqueta: t('Segundos por escena'), opciones: ['5', '10', '15', '20', '30', '60'], valor: '15', onChange: v => publicar({ seg: Number(v) }) });
  const swFijar = interruptor({ etiqueta: t('Fijar la escena que elijas'), ayuda: t('No vuelve sola al vivo hasta que pulses «Atleta en tarima».'), onChange: v => { fijar = v; } });
  const btnRepetir = boton({ texto: t('Repetir la última escena'), variante: 'secundario', onclick: () => { if (ultima) elegir(ultima); else toast(t('Elige una escena primero.'), { tipo: 'info' }); } });
  const selEstilo = select({ etiqueta: t('Estilo del overlay'), opciones: [{ valor: '', texto: t('Según el tema') }, { valor: 'claro', texto: t('Claro') }, { valor: 'oscuro', texto: t('Oscuro') }, { valor: 'minimo', texto: t('Mínimo (sin cajas)') }], onChange: v => publicar({ estilo: v }) });
  const selCroma = select({ etiqueta: t('Chroma key (fondo liso para recortar en OBS)'), opciones: [{ valor: '', texto: t('Sin chroma (transparente)') }, { valor: 'verde', texto: t('Verde') }, { valor: 'magenta', texto: t('Magenta') }], onChange: v => publicar({ croma: v }) });
  const urlOk = u => !u || /^https?:\/\/\S+$/i.test(u) || (toast(t('La dirección debe empezar por https://'), { tipo: 'error' }), false);
  const campoUrl = (etiqueta, leer, guardar) => { const c = campo({ etiqueta, tipo: 'url', placeholder: 'https://', maxlength: 500, onChange: v => { v = v.trim(); if (urlOk(v)) guardar(v); else c.poner(leer()); } }); c.leer = leer; return c; };
  const campoTrans = campoUrl(t('Clip de transición entre escenas (vídeo corto, https://…)'), () => regie().trans, v => publicar({ trans: v }));
  const camposFondo = ESCENAS.filter(e => e.id !== 'oculto').map(e => ({ id: e.id, c: campoUrl(t(e.texto), () => regie().fondos[e.id] || '', v => { const fondos = { ...regie().fondos }; if (v) fondos[e.id] = v; else delete fondos[e.id]; publicar({ fondos }); }) }));
  const cMin = campo({ etiqueta: t('Minutos'), tipo: 'number', valor: '10', min: 1, max: 600 });
  const cTexto = campo({ etiqueta: t('Texto (opcional)'), placeholder: t('Estamos por comenzar'), maxlength: 80 });
  const swSonido = interruptor({ etiqueta: t('Pitidos en los últimos 10 s y al llegar a cero') });
  const selSesion = select({ etiqueta: t('O hasta el inicio de una sesión'), opciones: [{ valor: '', texto: t('— usar los minutos —') }] });
  const cuentaForm = el('div.apilar', {}, [el('div.fila.rg-fila', {}, [cMin, selSesion]), cTexto, swSonido, el('div.fila', {}, [
    boton({ texto: t('Iniciar cuenta regresiva'), variante: 'primario', onclick: () => {
      const m = Math.round(Number(cMin.valor()));
      const fin = selSesion.valor() ? inicioDeSesion(sesionesDe(st.meet).find(x => String(x.id) === selSesion.valor()), Date.now()) : (m >= 1 && m <= 600 ? Date.now() + m * 60000 : 0);
      if (!fin) { toast(t('Pon de 1 a 600 minutos o elige una sesión que aún no haya empezado.'), { tipo: 'error' }); return; }
      publicar({ cuenta: { fin, sonido: swSonido.valor(), texto: cTexto.valor().trim() } });
    } }),
    boton({ texto: t('Cancelar'), variante: 'fantasma', onclick: () => publicar({ cuenta: { fin: 0, sonido: false, texto: '' } }) })])]);
  const urlCamara = () => `${location.origin}/meets/${encodeURIComponent(st.id)}/camara?t=${encodeURIComponent(plat)}`;
  const swRep = interruptor({ etiqueta: t('Repetición instantánea en el HUD'), ayuda: t('Tras la decisión, el HUD reproduce unos segundos el clip del intento si la cámara de la tarima lo subió.'), onChange: v => publicar({ repeticion: v }) });
  const repForm = el('div.apilar', {}, [el('h3', { text: t('Repetición') }), swRep, el('div.fila', {}, [
    boton({ texto: t('Copiar enlace de la cámara'), icono: 'enlace', variante: 'secundario', onclick: async () => { await copiar(urlCamara()); toast(t('Enlace copiado. Ábrelo en el teléfono que graba la tarima.'), { tipo: 'ok' }); } }),
    boton({ texto: t('Abrir la cámara'), icono: 'pantalla', variante: 'fantasma', href: urlCamara(), target: '_blank', rel: 'noopener' })])]);
  detectarNube().then(n => { if (n) repForm.hidden = true; }); // en la nube no hay servidor donde guardar los clips
  const ajustesTx = el('div.rg-ajustes', {}, [
    el('div.apilar', {}, [el('h3', { text: t('Tiempos') }), selDur, swFijar, btnRepetir]),
    el('div.apilar', {}, [el('h3', { text: t('Aspecto') }), selEstilo, selCroma, campoTrans]),
    repForm,
    el('div.apilar', {}, [el('h3', { text: t('Cuenta regresiva') }), cuentaForm]),
  ]);
  const fondosForm = el('details', {}, [el('summary', { text: t('Fondos por escena (imagen o vídeo MP4/WebM en bucle, por dirección https://…)') }), el('div.rg-ajustes', {}, camposFondo.map(x => x.c))]);

  let firmaCat = '', firmaLogos = '', firmaSes = '';
  function pintarControles() {
    const r = regie();
    modo.poner?.(r.modo, false);
    const cats = categoriasConTotal(st.atletas());
    const fc = cats.join('|') + r.cat;
    if (fc !== firmaCat) { firmaCat = fc; reemplazar(selCat.entrada, [el('option', { value: '', text: t('La del atleta en tarima') }), ...cats.map(c => el('option', { value: c, text: c }))]); selCat.poner(r.cat); }
    if (document.activeElement !== textoPausa.entrada) textoPausa.poner(r.texto);
    selSeg.poner(String(r.patro.seg));
    selDur.poner(String(r.seg)); selEstilo.poner(r.estilo); selCroma.poner(r.croma); swRep.poner(r.repeticion);
    for (const c of [campoTrans, ...camposFondo.map(x => x.c)]) if (document.activeElement !== c.entrada) c.poner(c.leer());
    const ses = sesionesDe(st.meet).filter(x => inicioDeSesion(x));
    const fs = ses.map(x => `${x.id}${x.fecha}${x.hora}${x.nombre}`).join('|');
    if (fs !== firmaSes) { firmaSes = fs; reemplazar(selSesion.entrada, [el('option', { value: '', text: t('— usar los minutos —') }), ...ses.map(x => el('option', { value: String(x.id), text: `${x.nombre || x.id} · ${x.hora}` }))]); selSesion.poner(''); }
    const fl = r.patro.logos.length + ':' + r.patro.logos.join('').length;
    if (fl !== firmaLogos) {
      firmaLogos = fl;
      reemplazar(logosLista, r.patro.logos.length ? r.patro.logos.map((l, i) => el('li', {}, [el('img', { src: l, alt: t('Logo {n}', { n: i + 1 }) }), boton({ icono: 'x', etiqueta: t('Quitar el logo {n}', { n: i + 1 }), variante: 'fantasma', onclick: () => publicar({ patro: { ...regie().patro, logos: regie().patro.logos.filter((_, j) => j !== i) } }) })])) : el('li.suave.pequeno', { text: t('Aún no hay logos. Sin logos, la escena Patrocinadores no se muestra.') }));
    }
  }

  /* ---------- imágenes para redes ---------- */
  const redes = el('div.apilar');
  let firmaRedes = '';
  function pintarRedes() {
    const atletas = st.atletas();
    const recs = recordsConImagen(atletas);
    const conTotal = atletas.filter(a => C.total(a) > 0);
    const cats = categoriasConTotal(atletas);
    const flights = sesionesDe(st.meet).flatMap(x => flightsDeSesion(atletas, x.id).filter(f => f.atletas.length).map(f => ({ valor: `${x.id}|${f.flight}`, texto: `${x.nombre || x.id} · Flight ${f.flight || '—'}` })));
    const f = `${recs.length}|${conTotal.map(a => a.id).join()}|${cats.join()}|${flights.map(x => x.valor + x.texto).join()}`;
    if (f === firmaRedes) return;
    firmaRedes = f;
    const selA = select({ etiqueta: t('Resultado de un atleta'), opciones: conTotal.map(a => ({ valor: a.id, texto: a.nombre })) });
    const selC = select({ etiqueta: t('Podio de una categoría'), opciones: cats });
    const selF = select({ etiqueta: t('Flight'), opciones: flights });
    reemplazar(redes, [
      el('p.suave.pequeno', { text: t('PNG de 1080×1350 (Instagram) o 1080×1920 (historia), con la marca del meet. Se genera en tu equipo.') }),
      recs.length ? el('div.fila', {}, recs.slice(0, 8).map(r => boton({ texto: `${r.etiqueta} · ${t(C.LEVANTES[r.lev])} · ${String(r.kg).replace('.', ',')} kg`, variante: 'secundario', onclick: () => abrirImagenRedes(st.meet, 'record', { aid: r.aid, lev: r.lev }, { nombreBase: r.nombre }) }))) : el('p.suave.pequeno', { text: t('Cuando alguien logre un récord válido podrás sacar su imagen aquí.') }),
      conTotal.length ? el('div.fila.rg-fila', {}, [selA, boton({ texto: t('Imagen del atleta'), icono: 'descargar', variante: 'secundario', onclick: () => abrirImagenRedes(st.meet, 'atleta', { aid: selA.valor() }, { nombreBase: conTotal.find(a => a.id === selA.valor())?.nombre }) })]) : null,
      flights.length ? el('div.fila.rg-fila', {}, [selF, boton({ texto: t('Imagen del flight'), icono: 'descargar', variante: 'secundario', onclick: () => { const [sesion, flight] = selF.valor().split('|'); abrirImagenRedes(st.meet, 'flight', { sesion, flight }, { nombreBase: `flight-${flight || sesion}` }); } })]) : null,
      cats.length ? el('div.fila.rg-fila', {}, [selC, boton({ texto: t('Imagen del podio'), icono: 'descargar', variante: 'secundario', onclick: () => abrirImagenRedes(st.meet, 'podio', { categoria: selC.valor() }, { nombreBase: selC.valor() }) })]) : null,
    ]);
  }

  /* ---------- producción automática con OBS y bandeja de tarjetas ---------- */
  const obsPanel = crearPanelObs({
    modoAuto: () => regie().modo === 'auto',
    momento: () => {
      if (!st.meet) return null;
      const vivo = st.vivos[plat] || st.meet.vivo?.[plat];
      return momentoObs(regie(), vistaTarima(st.meet, vivo), vivo, Date.now(), desde, st.meet, momentoTarima(st.meet, vivo, plat).tipo === 'meet');
    },
  });
  const timerObs = setInterval(obsPanel.tic, 1000); // sigue funcionando aunque cambies de pestaña de Organizar
  const bandeja = crearBandeja(st);
  bandeja.revisar();

  /* ---------- teclado 1-9 (en el registro de atajos: salen en «?» y en la paleta) ---------- */
  const quitarTeclas = registro.registrar(ESCENAS.slice(0, 9).map((e, i) => ({
    id: `regie:escena:${e.id}`, grupo: 'acciones', vista: t('Transmisión'), titulo: t('Escena: {e}', { e: t(e.texto) }), atajo: String(i + 1), palabras: ['escena', 'scene', 'hud', 'obs'],
    activo: () => activo && st.tab === 'regie', ejecutar: () => elegir(e.id),
  })));
  st.regie = { elegir, modo: cambiarModo, ajustar: publicar, actual: () => regie() };

  const quitar = [
    st.canal.escucharRegie(m => { for (const [p, r] of Object.entries(m)) if (p !== plat || r.v !== regies[p]?.v) { if (p === plat && r.v !== regies[p]?.v) desde = Date.now(); regies[p] = r; } pintarControles(); refrescar(); }),
    st.escuchar(() => { if (activo) { pintarControles(); pintarRedes(); } }),
    st.escuchar(() => bandeja.revisar()),
  ];

  const nodo = el('div.apilar-grande.rg', {}, [
    el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Transmisión') }), el('p.suave.pequeno', { text: t('Elige qué enseña el HUD que tienes en OBS. Atajos: teclas 1 a 9.') }), barra, estado, rejilla]),
    el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Ajustes de las escenas') }), el('div.rg-ajustes', {}, [el('div.apilar', {}, [selCat]), el('div.apilar', {}, [textoPausa, presets]), logosForm])]),
    el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Tiempos, aspecto y cuenta regresiva') }), ajustesTx, fondosForm]),
    el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Producción automática con OBS') }), obsPanel.nodo]),
    el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Bandeja de tarjetas') }), bandeja.nodo]),
    el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: t('Imagen para redes') }), redes]),
  ]);

  function alActivar() { activo = true; pintarControles(); pintarRedes(); refrescar(); clearInterval(timer); timer = setInterval(refrescar, 1000); }
  function alDesactivar() { activo = false; clearInterval(timer); }
  function salir() { alDesactivar(); clearInterval(timerObs); obsPanel.salir(); bandeja.salir(); quitarTeclas(); st.regie = null; ro?.disconnect(); quitar.forEach(f => f()); }
  return { nodo, alActivar, alDesactivar, salir };
}
