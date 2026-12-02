/* ============================================================
   OPENMEETS — Pestaña «Calentamiento / Racks» (/organizar/:id/racks): pensada para la tableta de calentamiento.
   Por flight y levantamiento: altura del rack (− / + y entrada directa) y comborack (normal, abatido ambos lados, un lado o personalizado).
   Guarda al instante en cada atleta (rack y comborack); lo demás del atleta no se toca.
   ============================================================ */

import { el, reemplazar, contiene, rebote } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, campo, segmentado, select, vacio, toast } from '../../ui.js';
import { inactivo, ORDEN_LEV } from '../../nucleo/competencia.js';
import { MODOS_COMBO, NOMBRE_COMBO, comboDe, ponerCombo } from '../../nucleo/comborack.js';
import { imagenCombo } from '../comborack-img.js';
import { ordenarAtletas } from './logica.js';
import { registro } from '../../nucleo/comandos.js';

const LEV = { S: 'Sentadilla', B: 'Banca' };
const clave = a => `${a.plataforma || ''}|${a.sesion || ''}|${a.grupo || ''}`;
const nombreFlight = a => [a.plataforma, `${t('Sesión')} ${a.sesion || '1'}`, `${t('Flight')} ${a.grupo || 'A'}`].filter(Boolean).join(' · ');
const entero = s => { const n = Math.round(Number(String(s).replace(',', '.'))); return Number.isFinite(n) && n >= 0 && n <= 99 ? n : null; };

/** Un número grande con − y + (los toques de la tableta); onCambio recibe el número o null si queda vacío. */
function contador({ etiqueta, valor, onCambio }) {
  const entrada = el('input.entrada.rk-num', { type: 'text', inputmode: 'numeric', 'aria-label': etiqueta, value: valor ?? '', autocomplete: 'off', maxlength: 2 });
  const poner = v => { entrada.value = v ?? ''; onCambio(v); };
  const paso = d => poner(Math.min(99, Math.max(0, (entero(entrada.value) ?? 0) + d)));
  entrada.addEventListener('change', () => { const v = entrada.value.trim() === '' ? null : entero(entrada.value); if (v === null && entrada.value.trim() !== '') { entrada.value = ''; } onCambio(v); });
  entrada.addEventListener('focus', () => entrada.select());
  entrada.addEventListener('keydown', ev => { const d = ev.key === '+' || ev.key === '=' ? 1 : ev.key === '-' ? -1 : 0; if (d && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); paso(d); } }); // + y − también con el cursor en el número
  return el('div.rk-contador', { role: 'group', 'aria-label': etiqueta }, [
    boton({ icono: 'menos', variante: 'secundario', tam: 'grande', etiqueta: t('Bajar una muesca: {n}', { n: etiqueta }), onclick: () => paso(-1) }),
    entrada,
    boton({ icono: 'plus', variante: 'secundario', tam: 'grande', etiqueta: t('Subir una muesca: {n}', { n: etiqueta }), onclick: () => paso(1) }),
  ]);
}

export function montar(st) {
  const e = { flight: '', lev: 'S', texto: '' };
  const lista = el('div.rk-lista');
  const barra = el('div.rk-barra');
  const atletas = () => st.atletas();

  function tarjeta(a) {
    const lev = e.lev;
    const guardar = () => st.ponerAtleta(a);
    const guardarLuego = rebote(guardar, 500);
    const cambiarRack = v => { a.rack = { ...(a.rack || {}), [lev]: v }; guardar(); };
    const grupo = el('div.rk-opciones', { role: 'radiogroup', 'aria-label': t('Comborack de {nombre}', { nombre: a.nombre }) });
    const texto = campo({ etiqueta: t('Cómo queda'), valor: comboDe(a, lev).texto, maxlength: 40, placeholder: t('Ej.: abatido con pestañas por dentro'), autocompletar: 'off' });
    texto.entrada.addEventListener('input', () => { ponerCombo(a, lev, { texto: texto.valor().trim() }); guardarLuego(); });
    const cajaTexto = el('div.rk-texto', {}, [texto]);
    const seguros = lev === 'B' ? el('div.rk-seguros', {}, [el('span.etiqueta', { text: t('Seguros de banca') }), contador({ etiqueta: t('Altura de los seguros de banca'), valor: comboDe(a, lev).seg, onCambio: v => { ponerCombo(a, lev, { seg: v }); guardar(); } })]) : null;
    const opciones = MODOS_COMBO.map(m => el('button.rk-opcion', { type: 'button', role: 'radio', dataset: { modo: m }, onclick: () => {
      ponerCombo(a, lev, { modo: m }); pintar(); guardar();
      if (m === 'personalizado') texto.entrada.focus();
    } }, [imagenCombo(m, { tam: 104 }), el('span', { text: t(NOMBRE_COMBO[m]) })]));
    reemplazar(grupo, opciones);
    function pintar() {
      const { modo } = comboDe(a, lev);
      for (const b of opciones) { const on = b.dataset.modo === modo; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.classList.toggle('activo', on); b.tabIndex = on ? 0 : -1; }
      cajaTexto.hidden = modo !== 'personalizado';
    }
    pintar();
    return el('article.rk-atleta.panel', { 'aria-label': a.nombre }, [
      el('header.rk-cab', {}, [el('span.rk-lote.datos', { text: a.lote ? `#${a.lote}` : '—' }), el('strong.truncar', { text: a.nombre }), el('span.suave.pequeno.truncar', { text: nombreFlight(a) })]),
      el('div.rk-cuerpo', {}, [
        el('div.rk-altura', {}, [el('span.etiqueta', { text: t('Altura del rack') }), contador({ etiqueta: t('Altura del rack de {nombre}', { nombre: a.nombre }), valor: a.rack?.[lev], onCambio: cambiarRack })]),
        // El comborack solo se abate en sentadilla; en banca solo cuentan la altura y los seguros.
        lev === 'S' ? el('div.rk-combo', {}, [el('span.etiqueta', { text: t('Comborack') }), grupo, cajaTexto]) : seguros,
      ]),
    ]);
  }

  function pintarLista() {
    const todos = ordenarAtletas(atletas()).filter(a => !inactivo(a) && (a.levantes || ORDEN_LEV).includes(e.lev));
    const q = e.texto.trim();
    const vis = todos.filter(a => (!e.flight || clave(a) === e.flight) && (!q || contiene(`${a.nombre} ${a.club}`, q) || String(a.lote) === q.replace('#', '')));
    if (!todos.length) { reemplazar(lista, vacio({ icono: 'usuarios', titulo: t('Nadie levanta esto'), texto: t('No hay atletas con este levantamiento.') })); return; }
    if (!vis.length) { reemplazar(lista, vacio({ icono: 'buscar', titulo: t('Nadie coincide'), texto: t('Busca por nombre, club o número de lote.') })); return; }
    reemplazar(lista, vis.map(tarjeta));
  }

  function pintarBarra() {
    const flights = [...new Map(ordenarAtletas(atletas()).filter(a => !inactivo(a)).map(a => [clave(a), nombreFlight(a)]))];
    if (e.flight && !flights.some(([k]) => k === e.flight)) e.flight = '';
    reemplazar(barra, [
      segmentado({ etiqueta: t('Levantamiento'), opciones: Object.entries(LEV).map(([valor, tx]) => ({ valor, texto: t(tx) })), valor: e.lev, onChange: v => { e.lev = v; pintarLista(); } }),
      select({ etiqueta: t('Flight'), opciones: [{ valor: '', texto: t('Todos') }, ...flights.map(([valor, texto]) => ({ valor, texto }))], valor: e.flight, onChange: v => { e.flight = v; pintarLista(); } }),
      campo({ etiqueta: t('Buscar atleta'), tipo: 'search', valor: e.texto, placeholder: t('Nombre, club o lote'), onInput: v => { e.texto = v; pintarLista(); } }),
    ]);
  }

  const nodo = el('div.rk', {}, [
    el('div.rk-intro', {}, [el('h2.org-sec-titulo', { text: t('Calentamiento · Racks') }), el('p.suave.pequeno', { text: t('Ajusta la altura del rack y cómo queda el comborack de cada atleta. Se guarda al tocar y lo ven la mesa, la pantalla y los cargadores.') })]),
    barra, lista,
  ]);
  pintarBarra(); pintarLista();
  /** + / −: sube o baja la muesca del rack de la tarjeta donde está el cursor (pulsa dentro de la tarjeta de un atleta). */
  const muesca = d => {
    const botones = document.activeElement?.closest?.('.rk-atleta')?.querySelectorAll('.rk-altura .rk-contador button');
    if (!botones || botones.length < 2) { toast(t('Toca la tarjeta de un atleta para subir o bajar su rack con + y −.'), { tipo: 'info' }); return; }
    botones[d > 0 ? 1 : 0].click();
  };
  const activoRacks = () => st.tab === 'racks';
  const quitarAtajos = registro.registrar([
    { id: 'racks:mas', grupo: 'acciones', vista: t('Calentamiento'), titulo: t('Subir una muesca el rack del atleta'), atajo: ['+', '='], repetir: true, activo: activoRacks, ejecutar: () => muesca(1) },
    { id: 'racks:menos', grupo: 'acciones', vista: t('Calentamiento'), titulo: t('Bajar una muesca el rack del atleta'), atajo: '-', repetir: true, activo: activoRacks, ejecutar: () => muesca(-1) },
  ]);
  let n = 0;
  // Un cambio de fuera repinta la lista, salvo que el encargado esté tocando una tarjeta (no perder el foco).
  const baja = st.escuchar(() => { clearTimeout(n); n = setTimeout(() => { if (!document.activeElement?.closest?.('.rk-lista')) { pintarBarra(); pintarLista(); } }, 120); });
  return { nodo, salir: () => { baja(); clearTimeout(n); quitarAtajos(); }, alActivar: () => { pintarBarra(); pintarLista(); } };
}
