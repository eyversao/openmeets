/* ============================================================
   OPENMEETS — Pestaña «Datos»: ficha del meet, reglas, barra y discos, relojes, vídeo y cierre.
   Un solo botón guarda todo lo que cambiaste; avisa si hay cambios sin guardar.
   ============================================================ */

import { el, clonar } from '../../util.js';
import { t } from '../../i18n.js';
import { api } from '../../api.js';
import { boton, campo, select, segmentado, interruptor, confirmar, toast, pildora, icono } from '../../ui.js';
import { FEDERACIONES, FORMULAS, perfilDe, equipoTxt } from '../../nucleo/federaciones.js';
import { reglasBarra, LEVANTES, ORDEN_LEV } from '../../nucleo/competencia.js';
import { specKg } from '../../nucleo/discos.js';
import { texto as textoReloj } from '../../nucleo/reloj.js';
import { leerTiempo, DISCOS_ESTANDAR } from './logica.js';
import { descargar, avisoError, indiceAnclas } from './comun.js';
import { mostrarCierre } from './cierre.js';
import { informeAlTerminar } from './informe.js';
import { campoEnlaceNube } from '../nube-ui.js';
import { borrarMeetConCopia } from './borrar.js';

const seg = n => textoReloj(n * 1000);

export function montar(st) {
  const m = () => st.meet;
  const sec = (titulo, texto, hijos) => el('section.panel.org-seccion', {}, [el('h2.org-sec-titulo', { text: titulo }), texto ? el('p.suave.pequeno', { text: texto }) : null, el('div.formulario', {}, hijos)]);
  let sucio = false;
  const estado = el('span.org-estado-guardado');
  const bGuardar = boton({ texto: t('Guardar cambios'), icono: 'check', variante: 'primario', deshabilitado: true, onclick: guardar });
  const marcar = () => { sucio = true; bGuardar.bloquear(false); reemplazarEstado(); };
  const reemplazarEstado = () => estado.replaceChildren(sucio ? pildora({ texto: t('Cambios sin guardar'), tono: 'aviso' }) : '');
  
  /* ---- campos de texto ---- */
  const cTxt = (k, etiqueta, extra = {}) => campo({ etiqueta, valor: m()[k] ?? '', onInput: marcar, ...extra });
  const nombre = cTxt('nombre', t('Nombre del meet'));
  const fecha = cTxt('fecha', t('Fecha'), { tipo: 'date' });
  const fechaFin = cTxt('fechaFin', t('Hasta (si dura más de un día)'), { tipo: 'date' });
  const sede = cTxt('sede', t('Sede')), ciudad = cTxt('ciudad', t('Ciudad')), pais = cTxt('pais', t('País'));
  const organizador = cTxt('organizador', t('Organiza'));
  const descripcion = campo({ etiqueta: t('Descripción'), multilinea: true, filas: 3, valor: m().descripcion || '', onInput: marcar, ayuda: t('Se ve en la página pública del meet.') });
  const stream = cTxt('stream', t('Transmisión en vivo (enlace)'), { tipo: 'url', placeholder: 'https://www.youtube.com/watch?v=…', ayuda: t('Opcional. Si lo pones, el público ve el vídeo junto a los resultados.') });
  const fed = select({ etiqueta: t('Federación o categorías'), opciones: FEDERACIONES, valor: m().federacion || 'Local', onChange: marcar });
  const publico = interruptor({ etiqueta: t('Visible para el público'), ayuda: t('Apagado: solo tú lo ves en tu lista.'), valor: m().publico !== false, onChange: marcar });
  const modo = segmentado({ etiqueta: t('Modo de jueces'), opciones: [{ valor: 'IPF', texto: t('IPF (tarjetas)') }, { valor: 'otra', texto: t('Otra') }], valor: m().modo || 'IPF', onChange: marcar });
  const formula = select({ etiqueta: t('Fórmula de puntos'), opciones: FORMULAS.map(f => ({ valor: f, texto: f === 'GL' ? 'GL (IPF)' : f })), valor: m().formula === 'IPF' ? 'GL' : (m().formula || 'GL'), onChange: marcar });
  const control = select({ etiqueta: t('Control antidopaje'), opciones: [{ valor: '', texto: t('Sin indicar') }, { valor: 'testeada', texto: t('Testeada') }, { valor: 'no_testeada', texto: t('No testeada') }], valor: m().control || '', ayuda: t('Sale en el CSV de OpenPowerlifting (Tested). Tested y no testeada van en meets o flights separados.'), onChange: marcar });
  // Al cambiar de federación se proponen su modo de jueces, fórmula y control; puedes cambiarlos antes de guardar.
  fed.entrada.addEventListener('change', () => { const pf = perfilDe(fed.valor()); modo.poner(pf.jueces); formula.poner(pf.formula); if (pf.control === 'testeada') control.poner('testeada'); marcar(); });
  const plataformas = campo({ etiqueta: t('Plataformas (separadas por coma)'), valor: st.plataformas().join(', '), onInput: marcar });

  /* ---- barra y discos ---- */
  /* barra por defecto + reglas (la primera que coincide gana) + collarines. La `barraSentadilla` de meets viejos entra como una regla más. */
  const defIni = Number(m().barra) || 20;
  const barraDef = segmentado({ etiqueta: t('Barra por defecto'), opciones: [{ valor: '20', texto: '20 kg' }, { valor: '25', texto: '25 kg' }, { valor: 'otra', texto: t('Otra') }], valor: defIni === 20 || defIni === 25 ? String(defIni) : 'otra', onChange: () => { pintarDef(); marcar(); pintarResumen(); } });
  const barra = campo({ etiqueta: t('Otra barra (kg)'), tipo: 'number', modo: 'decimal', valor: defIni, onInput: () => { marcar(); pintarResumen(); }, step: '0.5', min: '5', max: '50' });
  const kgDef = () => (barraDef.valor() === 'otra' ? Number(barra.valor()) : Number(barraDef.valor()));
  const pintarDef = () => { barra.style.display = barraDef.valor() === 'otra' ? '' : 'none'; };
  const hayCollares = m().collares !== false && Number(m().collar ?? 2.5) > 0;
  const collares = interruptor({ etiqueta: t('Collarines de competición'), ayuda: t('Si no hay, la carga se calcula sin ellos y los cargadores lo ven.'), valor: hayCollares, onChange: () => { collar.style.display = collares.valor() ? '' : 'none'; marcar(); } });
  const collar = campo({ etiqueta: t('Peso de cada collarín (kg)'), tipo: 'number', modo: 'decimal', valor: Number(m().collar) > 0 ? m().collar : 2.5, onInput: marcar, step: '0.5', min: '0.5', max: '10' });
  let reglas = clonar(reglasBarra(m()));
  const listaReglas = el('div.apilar');
  const resumen = el('div.apilar');
  const coma = n => String(Math.round(Number(n) * 100) / 100).replace('.', ',');
  const quien = r => [r.sexo === 'M' ? t('Hombres') : r.sexo === 'F' ? t('Mujeres') : '', r.equipamiento ? t(equipoTxt(r.equipamiento)) : '',
    r.divisiones?.length ? r.divisiones.join(' / ') : '', r.clases?.length ? t('clases {c}', { c: r.clases.join(', ') }) : ''].filter(Boolean);
  const textoRegla = r => [t('Barra de {kg} kg', { kg: coma(r.kg) }), r.levs.map(l => t(LEVANTES[l])).join(', ') || t('ningún levantamiento'), quien(r).join(' · ') || t('todas las categorías')].join(' · ');
  function pintarResumen() {
    resumen.replaceChildren(...ORDEN_LEV.map(l => {
      const partes = [];
      let resto = true;
      for (const r of reglas) {
        if (!r.levs.includes(l) || !(r.kg > 0)) continue;
        const q = quien(r);
        partes.push(t('{kg} kg: {q}', { kg: coma(r.kg), q: q.join(' · ') || t('todos') }));
        if (!q.length) { resto = false; break; }
      }
      if (resto) partes.push(t('{kg} kg: el resto', { kg: coma(kgDef()) }));
      return el('p.pequeno', {}, [el('b', { text: `${t(LEVANTES[l])}: ` }), el('span', { text: partes.join('  ·  ') })]);
    }));
  }
  const lista = (r, k) => v => { const l = v.split(/[,;]+/).map(x => x.trim()).filter(Boolean); if (l.length) r[k] = l; else delete r[k]; };
  function pintarReglas() {
    listaReglas.replaceChildren(...(reglas.length ? reglas.map((r, i) => {
      const frase = el('p', { text: textoRegla(r), style: { fontWeight: '600' } });
      const act = () => { frase.textContent = textoRegla(r); marcar(); pintarResumen(); };
      const sexo = select({ etiqueta: t('Sexo'), opciones: [{ valor: '', texto: t('Todos') }, { valor: 'M', texto: t('Hombres') }, { valor: 'F', texto: t('Mujeres') }], valor: r.sexo || '', onChange: v => { if (v) r.sexo = v; else delete r.sexo; act(); } });
      const equip = select({ etiqueta: t('Equipamiento'), opciones: [{ valor: '', texto: t('Todos') }, { valor: 'raw', texto: t('Raw (y Wraps)') }, { valor: 'wraps', texto: t('Wraps') }, { valor: 'equipado', texto: t('Equipado (Single y Multi)') }, { valor: 'single', texto: t('Single-ply') }, { valor: 'multi', texto: t('Multi-ply') }], valor: r.equipamiento || '', onChange: v => { if (v) r.equipamiento = v; else delete r.equipamiento; act(); } });
      return el('div.panel.apilar', {}, [
        frase,
        el('div.formulario-fila', {}, [
          campo({ etiqueta: t('Barra (kg)'), tipo: 'number', modo: 'decimal', valor: r.kg, step: '0.5', min: '5', max: '50', onInput: v => { r.kg = Number(v) || 0; act(); } }), sexo, equip,
        ]),
        el('div.fila', {}, ORDEN_LEV.map(l => interruptor({ etiqueta: t(LEVANTES[l]), valor: r.levs.includes(l), onChange: on => { r.levs = ORDEN_LEV.filter(x => (x === l ? on : r.levs.includes(x))); act(); } }))),
        el('div.formulario-fila', {}, [
          campo({ etiqueta: t('Divisiones'), valor: (r.divisiones || []).join(', '), placeholder: t('Todas'), ayuda: t('Separadas por coma, como Open, Junior.'), onInput: v => { lista(r, 'divisiones')(v); act(); } }),
          campo({ etiqueta: t('Clases de peso'), valor: (r.clases || []).join(', '), placeholder: t('Todas'), ayuda: t('Separadas por coma, como 83, 93, 84+.'), onInput: v => { lista(r, 'clases')(v); act(); } }),
        ]),
        boton({ texto: t('Quitar regla'), icono: 'papelera', variante: 'fantasma', tam: 'chico', onclick: () => { reglas.splice(i, 1); marcar(); pintarReglas(); pintarResumen(); } }),
      ]);
    }) : [el('p.suave.pequeno', { text: t('Sin reglas: todos los levantamientos usan la barra por defecto.') })]));
  }
  const nuevaRegla = boton({ texto: t('Añadir regla de barra'), icono: 'plus', variante: 'secundario', tam: 'chico', onclick: () => {
    if (reglas.length >= 10) { toast(t('Máximo 10 reglas.'), { tipo: 'error' }); return; }
    reglas.push({ kg: kgDef() === 25 ? 20 : 25, levs: ['S', 'B', 'D'] }); marcar(); pintarReglas(); pintarResumen();
  } });
  pintarDef(); collar.style.display = hayCollares ? '' : 'none'; pintarReglas(); pintarResumen();
  let discos = clonar(m().discos?.length ? m().discos : []);
  const listaDiscos = el('div.org-discos');
  const pintarDiscos = () => {
    listaDiscos.replaceChildren(...(discos.length ? discos.map((d, i) => el('div.org-disco-fila', {}, [
      el('span.org-disco-muestra', { style: { background: specKg(d.kg).color }, 'aria-hidden': 'true' }),
      campo({ etiqueta: t('Disco (kg)'), tipo: 'number', modo: 'decimal', valor: d.kg, step: '0.25', onInput: v => { d.kg = Number(v) || 0; marcar(); } }),
      campo({ etiqueta: t('Pares'), tipo: 'number', modo: 'numeric', valor: d.pares, min: '0', max: '50', onInput: v => { d.pares = Math.max(0, Number(v) || 0); marcar(); } }),
      boton({ icono: 'papelera', variante: 'fantasma', etiqueta: t('Quitar el disco de {kg} kg', { kg: d.kg }), onclick: () => { discos.splice(i, 1); marcar(); pintarDiscos(); } }),
    ])) : [el('p.suave.pequeno', { text: t('Sin lista de discos: la mesa usa los estándar sin límite. Añade los que tengas para que la carga sea real.') })]));
  };
  pintarDiscos();
  const filaDiscos = el('div.fila', {}, [
    boton({ texto: t('Añadir disco'), icono: 'plus', variante: 'secundario', tam: 'chico', onclick: () => { discos.push({ kg: 1.25, pares: 1 }); marcar(); pintarDiscos(); } }),
    boton({ texto: t('Discos estándar'), icono: 'barra', variante: 'fantasma', tam: 'chico', onclick: () => { discos = clonar(DISCOS_ESTANDAR); marcar(); pintarDiscos(); } }),
  ]);

  /* ---- relojes ---- */
  const relojes = campo({ etiqueta: t('Tiempos del reloj'), valor: (m().relojes?.length ? m().relojes : [60, 180]).map(seg).join(', '), onInput: marcar, ayuda: t('Hasta cuatro, separados por coma. Ejemplo: 1:00, 3:00. Salen como botones en la mesa.') });
  const parar = interruptor({ etiqueta: t('Parar el reloj al primer voto'), valor: m().pararAlVotar !== false, onChange: marcar });
  const libras = interruptor({ etiqueta: t('Mostrar libras además de kg'), valor: !!m().libras, onChange: marcar });
  const running = interruptor({ etiqueta: t('Subtotal en vivo (running total)'), ayuda: t('La mesa y la pantalla muestran lo que lleva el atleta antes de terminar.'), valor: !!m().runningTotal, onChange: marcar });

  async function guardar() {
    const campos = {};
    if (!nombre.valor().trim()) { nombre.ponerError(t('El meet necesita un nombre.')); nombre.entrada.focus(); return; }
    if (fechaFin.valor() && fecha.valor() && fechaFin.valor() < fecha.valor()) { fechaFin.ponerError(t('No puede ser antes de la fecha de inicio.')); return; }
    const tiempos = relojes.valor().split(/[,;]+/).map(x => x.trim()).filter(Boolean).map(leerTiempo);
    if (!tiempos.length || tiempos.length > 4 || tiempos.some(x => x === null || x < 1)) { relojes.ponerError(t('Escribe de uno a cuatro tiempos, como 1:00, 3:00.')); relojes.entrada.focus(); return; }
    const b = kgDef(), c = Number(collar.valor());
    if (!(b >= 5 && b <= 50)) { barraDef.poner('otra'); pintarDef(); barra.ponerError(t('Entre 5 y 50 kg.')); return; }
    if (reglas.some(x => !(x.kg >= 5 && x.kg <= 50) || !x.levs.length)) { toast(t('Cada regla necesita una barra de 5 a 50 kg y al menos un levantamiento.'), { tipo: 'error' }); return; }
    if (collares.valor() && !(c > 0 && c <= 10)) { collar.ponerError(t('Entre 0,5 y 10 kg.')); return; }
    const limpios = discos.filter(d => d.kg > 0).map(d => ({ kg: d.kg, pares: d.pares, color: specKg(d.kg).color }));
    const lista = plataformas.valor().split(',').map(x => x.trim()).filter(Boolean);
    Object.assign(campos, {
      nombre: nombre.valor().trim(), fecha: fecha.valor(), fechaFin: fechaFin.valor(), sede: sede.valor().trim(), ciudad: ciudad.valor().trim(), pais: pais.valor().trim(),
      organizador: organizador.valor().trim(), descripcion: descripcion.valor().trim(), stream: stream.valor().trim(), federacion: fed.valor(), control: control.valor(), publico: publico.valor(),
      modo: modo.valor(), formula: formula.valor(), plataformas: lista.length ? lista : ['Tarima 1'], barra: b, collar: collares.valor() ? c : (Number(m().collar) > 0 ? Number(m().collar) : 2.5), collares: collares.valor(), barrasReglas: clonar(reglas), barraSentadilla: null, discos: limpios, relojes: tiempos.map(x => Math.round(x)), pararAlVotar: parar.valor(), libras: libras.valor(), runningTotal: running.valor(),
    });
    bGuardar.cargando(true);
    try {
      await st.cambiarMeet(campos);
      delete m().barraSentadilla;
      sucio = false; bGuardar.bloquear(true); reemplazarEstado();
      toast(t('Datos guardados.'), { tipo: 'ok' });
    } catch (e) { avisoError(e); } finally { bGuardar.cargando(false); }
  }

  /* ---- cierre y peligro ---- */
  const cerrado = () => !!m().cerrado;
  const bCerrar = boton({ texto: '…', icono: 'trofeo', variante: 'secundario', onclick: async () => {
    const nuevo = !cerrado();
    if (nuevo && !(await confirmar({ titulo: t('Terminar el meet'), texto: t('Queda como terminado en la lista y en la página pública. Podrás reabrirlo cuando quieras.'), confirmar: t('Terminar meet') }))) return;
    try { await st.cambiarMeet({ cerrado: nuevo }); pintarCierre(); if (nuevo) { mostrarCierre(st); informeAlTerminar(st); } else toast(nuevo ? t('Meet terminado.') : t('Meet reabierto.'), { tipo: 'ok', deshacer: async () => { await st.cambiarMeet({ cerrado: !nuevo }); pintarCierre(); } }); } catch (e) { avisoError(e); }
  } });
  const estadoCierre = el('p.suave.pequeno');
  const pintarCierre = () => { bCerrar.querySelector('.boton-texto').textContent = cerrado() ? t('Reabrir el meet') : t('Terminar el meet'); estadoCierre.textContent = cerrado() ? t('Este meet está terminado.') : t('Este meet sigue abierto.'); };
  pintarCierre();

  const nube = campoEnlaceNube(st);
  /** Un bloque grande con su título y lo que contiene; el índice de arriba lleva a cada uno. */
  const bloque = (id, titulo, ayuda, hijos) => el('div.apilar-grande.org-bloque', { id: `datos-${id}` }, [el('header.org-bloque-cab', {}, [el('h2.org-bloque-titulo', { text: titulo }), el('p.suave.pequeno', { text: ayuda })]), ...hijos]);
  const nodo = el('div.apilar-grande.org-datos', {}, [
    indiceAnclas([{ id: 'datos-meet', texto: t('El meet') }, { id: 'datos-reglas', texto: t('Reglas') }, { id: 'datos-cierre', texto: t('Copia y cierre') }]),
    bloque('meet', t('El meet'), t('Lo que ve el público en la página del meet.'), [
      sec(t('Ficha'), null, [nombre, el('div.formulario-fila', {}, [fecha, fechaFin]), sede, el('div.formulario-fila', {}, [ciudad, pais]), organizador, descripcion, stream, publico, nube.nodo]),
    ]),
    bloque('reglas', t('Reglas'), t('Cómo se compite: federación, fórmula, barra, discos, reloj, mesa y pantallas.'), [
      sec(t('Reglas y puntos'), t('La federación define las clases de peso y las divisiones de edad de los atletas.'), [el('div.formulario-fila', {}, [fed, formula]), control, el('div.campo', {}, [el('span.campo-etiqueta', { text: t('Modo de jueces') }), modo]), plataformas]),
      sec(t('Discos'), t('Con esto la mesa y la pantalla calculan los discos de cada intento.'), [listaDiscos, filaDiscos]),
      sec(t('Barra y collarines'), t('La primera regla que coincide con el atleta y el levantamiento gana; si ninguna, la barra por defecto.'), [barraDef, barra, collares, collar, el('h3.org-sec-subtitulo', { text: t('Reglas de barra') }), el('p.suave.pequeno', { text: t('Ejemplo: barra de 25 kg para Sentadilla y Peso muerto en Hombres, división Open.') }), listaReglas, el('div.fila', {}, [nuevaRegla]), el('h3.org-sec-subtitulo', { text: t('Qué barra se usa') }), resumen]),
      sec(t('Reloj'), null, [relojes, parar]),
      sec(t('Mesa y pantallas'), null, [libras, running]),
    ]),
    bloque('cierre', t('Copia y cierre'), t('Guarda una copia completa (atletas, resultados y registro) o marca el meet como terminado.'), [
      sec(t('Estado del meet'), null, [
        el('div.fila', {}, [bCerrar, boton({ texto: t('Descargar copia (.json)'), icono: 'descargar', variante: 'secundario', onclick: async () => { try { descargar(`${st.id}.json`, JSON.stringify(await api.exportar(st.id), null, 1), 'application/json'); } catch (e) { avisoError(e); } } })]), estadoCierre,
      ]),
      sec(t('Borrar el meet'), t('Borra los atletas, resultados, fotos, clips de repetición, informe e inscripciones. Antes puedes bajar una copia ZIP de todo; no se puede deshacer.'), [
        el('div.fila', {}, [boton({ texto: t('Borrar este meet…'), icono: 'papelera', variante: 'peligro', onclick: () => borrarMeetConCopia({ id: st.id, nombre: m().nombre, estado: m().estado }, () => st.ctx.app.navegar('/organizar')) })]),
      ]),
    ]),
    el('div.org-barra-guardar', {}, [estado, bGuardar]),
  ]);
  return { nodo, alMeet: () => {}, alActivar: () => nube.refrescar() };
}
