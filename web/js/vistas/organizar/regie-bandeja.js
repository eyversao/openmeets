/* ============================================================
   OPENMEETS — Regie · Bandeja de tarjetas para redes
   Genera sola una imagen por cada intento válido destacado, récord y podio final (se elige cuáles) y las deja listas para
   descargar o compartir (Web Share con archivos si el navegador lo permite). Se hace en este equipo: no se sube nada.
   Lo que ya había al abrir la regie no se genera (para eso está «Imagen para redes»): solo lo que pasa mientras está abierta.
   ============================================================ */

import { el, reemplazar } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, select, interruptor, toast } from '../../ui.js';
import { eventosTarjeta, TIPOS_BANDEJA } from '../../nucleo/bandeja.js';
import { FORMATOS, nombreArchivo } from '../../nucleo/tarjeta-social.js';
import { crearTarjeta, descargarBlob, compartirBlob } from '../tarjeta-render.js';

const CLAVE = 'openmeets.bandeja';
const MAX_TARJETAS = 40;
const ROTULO = { intento: 'Marca destacada', record: 'Récord', podio: 'Podio' };

const leer = () => {
  let c = null; try { c = JSON.parse(localStorage.getItem(CLAVE)); } catch { /* sin datos */ }
  return { destacados: c?.destacados !== false, records: c?.records !== false, podios: c?.podios !== false, formato: FORMATOS[c?.formato] ? c.formato : 'feed' };
};

export function crearBandeja(st) {
  let cfg = leer();
  const vistos = new Set();
  const items = [];
  let primera = true, cola = Promise.resolve(), vivo = true;
  const guardar = c => { cfg = { ...cfg, ...c }; try { localStorage.setItem(CLAVE, JSON.stringify(cfg)); } catch { /* sin almacenamiento */ } };

  const interruptores = TIPOS_BANDEJA.map(g => interruptor({ etiqueta: t(g.texto), valor: cfg[g.id], onChange: v => guardar({ [g.id]: v }) }));
  const selFormato = select({ etiqueta: t('Formato'), opciones: [{ valor: 'feed', texto: t('Instagram 1080×1350') }, { valor: 'historia', texto: t('Historia 1080×1920') }], valor: cfg.formato, onChange: v => guardar({ formato: v }) });
  const lista = el('ul.rg-bandeja');
  const vacio = () => el('li.suave.pequeno', { text: t('Aquí irán apareciendo las tarjetas a medida que pasen cosas en la tarima.') });

  function pintar() {
    reemplazar(lista, items.length ? items.map(it => el('li.rg-tarjeta', {}, [
      el('img', { src: it.url, alt: it.titulo, loading: 'lazy' }),
      el('div.apilar', {}, [
        el('b', { text: t(ROTULO[it.tipo]) }), el('span.suave.pequeno', { text: it.titulo }),
        el('div.fila', {}, [
          boton({ texto: t('Descargar'), icono: 'descargar', variante: 'secundario', tam: 'chico', onclick: () => descargarBlob(it.blob, it.archivo) }),
          navigator.share ? boton({ texto: t('Compartir'), icono: 'enlace', variante: 'secundario', tam: 'chico', onclick: async () => { if (!(await compartirBlob(it.blob, it.archivo, st.meet?.nombre || ''))) toast(t('Tu navegador no puede compartir imágenes: usa Descargar.'), { tipo: 'info' }); } }) : null,
          boton({ texto: t('Quitar'), variante: 'fantasma', tam: 'chico', onclick: () => { quitar(it); pintar(); } }),
        ]),
      ]),
    ])) : vacio());
  }
  function quitar(it) { URL.revokeObjectURL(it.url); items.splice(items.indexOf(it), 1); }

  async function generar(ev) {
    if (!vivo) return;
    try {
      const canvas = await crearTarjeta(ev.tipo, { ...st.meet, atletas: st.atletas() }, ev.ref, cfg.formato);
      if (!canvas || !vivo) return;
      const blob = await new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('sin imagen'))), 'image/png'));
      items.unshift({ ...ev, blob, url: URL.createObjectURL(blob), archivo: nombreArchivo(ev.tipo, ev.nombreBase || ev.titulo, cfg.formato) });
      while (items.length > MAX_TARJETAS) quitar(items[items.length - 1]);
      pintar();
    } catch (e) { console.warn('[openmeets] bandeja', e); }
  }

  /** Se llama con cada cambio del meet: lo nuevo y activado entra en la cola de generación (de uno en uno). */
  function revisar() {
    if (!st.meet) return;
    const todos = eventosTarjeta(st.atletas());
    const nuevos = todos.filter(e => !vistos.has(e.clave));
    nuevos.forEach(e => vistos.add(e.clave));
    if (primera) { primera = false; return; }
    for (const e of nuevos) if (cfg[e.grupo]) cola = cola.then(() => generar(e));
  }

  const nodo = el('div.apilar', {}, [
    el('p.suave.pequeno', { text: t('Cuando pase algo de lo que marques, la imagen aparece aquí sola. Se genera en tu equipo: no sale nada a internet.') }),
    el('div.rg-ajustes', {}, [el('div.apilar', {}, interruptores), el('div.apilar', {}, [selFormato])]),
    lista,
  ]);
  pintar();
  return { nodo, revisar, salir() { vivo = false; while (items.length) quitar(items[0]); } };
}
