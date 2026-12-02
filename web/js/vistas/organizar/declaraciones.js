/* ============================================================
   OPENMEETS — Declaraciones desde el teléfono del coach, en la mesa
   Muestra las declaraciones que llegan al instante (canal en vivo): aceptar o rechazar las pendientes,
   o el aviso de las que se aplicaron solas, según el modo del meet. En la nube no existe (devuelve null).
   ============================================================ */

import { el, reemplazar, numero, hora } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, segmentado, pildora, toast } from '../../ui.js';
import { LEVANTES } from '../../nucleo/competencia.js';
import { MODOS, NOMBRE_MODO } from '../../nucleo/declaraciones.js';
import { decl } from '../../declaraciones-api.js';
import { avisoError } from './comun.js';

const MODO_CORTO = { mesa: 'La mesa aprueba', auto: 'Se aplican solas', apagada: 'Desactivadas' };
const kgT = n => `${numero(n, { max: 2 })} kg`;

/** @returns {Promise<{ nodo: HTMLElement, salir: () => void } | null>} */
export async function montarDeclaraciones(st) {
  if (!(await decl.disponible())) return null;
  let d;
  try { d = await decl.lista(st.id); } catch { return null; } // sin permiso o sin servidor: la mesa sigue sin esta función
  st.ctx.app.estilos('declaraciones');
  const e = { modo: d.modo, items: new Map(d.items.map(x => [x.id, x])) };
  const lista = el('div.decl-lista');
  const titulo = el('span.decl-titulo');
  const caja = el('details.decl', {}, [el('summary.decl-resumen', {}, [titulo]), el('div.decl-cuerpo', {}, [
    segmentado({ etiqueta: t('Declaraciones desde el teléfono'), opciones: MODOS.map(m => ({ valor: m, texto: t(MODO_CORTO[m]) })), valor: e.modo, onChange: async v => { try { await decl.modo(st.id, v); e.modo = v; pintar(); } catch (er) { avisoError(er); } } }),
    el('p.suave.pequeno', { text: t('Los coaches entran con el QR o el código de cada atleta (pestaña Atletas → Códigos y credenciales).') }),
    lista,
  ])]);

  const nombreLev = x => `${t(LEVANTES[x.lev])} ${x.n + 1}`;
  const republicar = () => setTimeout(() => st.mesa?.publicar?.(), 400);
  async function resolver(x, estado) {
    try { const r = await decl.resolver(st.id, x.id, estado); e.items.set(x.id, r.item); pintar(); if (estado === 'aceptada') republicar(); } catch (er) { avisoError(er); }
  }

  function fila(x) {
    const cambio = `${x.de > 0 ? `${kgT(x.de)} → ` : ''}${kgT(x.kg)}`;
    return el('div.decl-fila', { dataset: { estado: x.estado } }, [
      el('div.decl-quien', {}, [el('strong.truncar', { text: x.nombre }), el('span.suave.pequeno', { text: `${nombreLev(x)} · ${cambio} · ${hora(x.ts)}` })]),
      x.estado === 'pendiente'
        ? el('div.decl-acciones', {}, [boton({ texto: t('Aceptar'), icono: 'check', variante: 'primario', tam: 'chico', onclick: () => resolver(x, 'aceptada') }), boton({ texto: t('Rechazar'), variante: 'secundario', tam: 'chico', onclick: () => resolver(x, 'rechazada') })])
        : pildora({ texto: t({ aplicada: 'Aplicada sola', aceptada: 'Aceptada', rechazada: 'Rechazada' }[x.estado] || x.estado), tono: x.estado === 'rechazada' ? 'aviso' : 'ok' }),
    ]);
  }

  function pintar() {
    const todos = [...e.items.values()].sort((a, b) => b.ts - a.ts);
    const pend = todos.filter(x => x.estado === 'pendiente');
    const resto = todos.filter(x => x.estado !== 'pendiente').slice(0, 8);
    titulo.textContent = e.modo === 'apagada' ? t('Declaraciones desde el teléfono: desactivadas') : pend.length ? t(pend.length === 1 ? '1 declaración por aprobar' : '{n} declaraciones por aprobar', { n: pend.length }) : t('Declaraciones desde el teléfono · {modo}', { modo: t(MODO_CORTO[e.modo]) });
    caja.classList.toggle('decl-hay', pend.length > 0);
    reemplazar(lista, [...pend, ...resto].map(fila));
    if (!todos.length) lista.append(el('p.suave.pequeno', { text: t('Aún no ha llegado ninguna.') }));
  }

  const baja = st.canal.escucharDeclaraciones(x => {
    const nueva = !e.items.has(x.id);
    e.items.set(x.id, x);
    pintar();
    if (!nueva) return;
    if (x.estado === 'pendiente') { caja.open = true; toast(t('{nombre} declaró {kg} en {lev}.', { nombre: x.nombre, kg: kgT(x.kg), lev: nombreLev(x) }), { tipo: 'info' }); }
    else if (x.estado === 'aplicada') { toast(t('{nombre}: {kg} en {lev} (declarado desde el teléfono).', { nombre: x.nombre, kg: kgT(x.kg), lev: nombreLev(x) }), { tipo: 'ok' }); republicar(); }
  });
  pintar();
  return { nodo: caja, salir: baja };
}
