/* ============================================================
   OPENMEETS — Borrar un meet con confirmación y copia
   Un aviso claro de lo que se pierde y tres salidas: «Exportar copia y luego borrar» (baja un ZIP con el JSON del meet, fotos, clips,
   informe e inscripciones y SOLO después borra), «Borrar sin copia» (pide escribir el nombre del meet) y «Cancelar».
   ============================================================ */

import { el } from '../../util.js';
import { t } from '../../i18n.js';
import { api, pedir } from '../../api.js';
import { boton, campo, modal, toast, icono } from '../../ui.js';
import { descargar, avisoError } from './comun.js';
import { reunirCopia, zipDeCopia } from './copia-zip.js';

const deps = { exportar: id => api.exportar(id), json: ruta => pedir('GET', ruta), binario: ruta => api.binario(ruta), texto: ruta => pedir('GET', ruta, undefined, { tipo: 'texto' }) };
const nombreArchivo = id => `${id}-copia-${new Date().toISOString().slice(0, 10)}.zip`;

/** Pide escribir el nombre del meet antes de borrar sin copia. Resuelve true si lo confirman. */
function pedirNombre(resumen) {
  const clave = (resumen.nombre || '').trim() || resumen.id;
  return new Promise(ok => {
    let ya = false;
    const escrito = campo({ etiqueta: t('Escribe «{nombre}» para confirmar', { nombre: clave }), autocompletar: 'off', ayuda: t('Se borra todo el meet y no hay copia. No se puede deshacer.') });
    const b = boton({ texto: t('Borrar sin copia'), icono: 'papelera', variante: 'peligro', deshabilitado: true });
    const coincide = () => escrito.valor().trim().toLowerCase() === clave.toLowerCase();
    escrito.entrada.addEventListener('input', () => b.bloquear(!coincide()));
    escrito.entrada.addEventListener('keydown', e => { if (e.key === 'Enter' && coincide()) { e.preventDefault(); b.click(); } });
    const m = modal({ titulo: t('Borrar sin copia'), contenido: el('div.formulario', {}, [escrito]), acciones: [{ texto: t('Cancelar'), variante: 'fantasma' }], alCerrar: () => ok(ya) });
    b.addEventListener('click', () => { if (!coincide()) return; ya = true; m.cerrar(); });
    m.el.querySelector('.modal-acciones').append(b);
  });
}

/**
 * Flujo completo. `resumen` = { id, nombre, estado }. Llama a `despues()` cuando el meet ya se borró.
 */
export function borrarMeetConCopia(resumen, despues = () => {}) {
    const estado = el('p.suave.pequeno', { role: 'status', 'aria-live': 'polite' });
    const aviso = [
      el('p', {}, [t('Vas a borrar '), el('strong', { text: resumen.nombre || resumen.id }), t('. Se pierde para siempre:')]),
      el('ul.lista-simple', {}, [t('Los atletas y todos sus resultados'), t('Las fotos de los atletas'), t('Los clips de repetición'), t('El informe oficial (PDF)'), t('Las inscripciones')].map(x => el('li', { text: x }))),
      el('p', {}, [icono('alerta', { tam: 16 }), ' ', el('strong', { text: t('No se puede deshacer.') })]),
      resumen.estado === 'en-vivo' ? el('p.campo-error', { role: 'alert', text: t('Este meet está en vivo: si lo borras, la pantalla y los jueces se quedan sin datos.') }) : null,
      el('p.suave.pequeno', { text: t('«Exportar copia» baja un ZIP con el meet completo, las fotos, los clips, el informe y las inscripciones. El meet se borra solo cuando la copia está lista.') }),
      estado,
    ];
    const borrar = () => api.borrarMeet(resumen.id);
    const m = modal({ titulo: t('Borrar este meet'), contenido: el('div.apilar', {}, aviso), acciones: [
      { texto: t('Cancelar'), variante: 'fantasma' },
      { texto: t('Borrar sin copia'), icono: 'papelera', variante: 'peligro', cerrar: false, onclick: async () => {
        m.cerrar(); // un solo diálogo a la vez (cada uno atrapa el foco)
        if (!(await pedirNombre(resumen))) return false;
        try { await borrar(); } catch (e) { avisoError(e); return false; }
        toast(t('«{nombre}» se borró.', { nombre: resumen.nombre || resumen.id }), { tipo: 'ok' }); despues();
        return false;
      } },
      { texto: t('Exportar copia y luego borrar'), icono: 'descargar', variante: 'primario', cerrar: false, onclick: async (e, b) => {
        b.cargando(true);
        try {
          const { archivos, resumen: r } = await reunirCopia(resumen.id, deps, paso => { estado.textContent = t('Preparando la copia… ({paso})', { paso }); });
          descargar(nombreArchivo(resumen.id), zipDeCopia(archivos), 'application/zip'); // un fallo antes de este punto no borra nada
          estado.textContent = t('Copia descargada: {n} archivos. Borrando…', { n: archivos.length });
          await borrar();
          m.cerrar();
          toast(t('Copia guardada ({fotos} fotos, {clips} clips) y «{nombre}» borrado.', { fotos: r.fotos, clips: r.clips, nombre: resumen.nombre || resumen.id }), { tipo: 'ok', ms: 7000 });
          despues();
        } catch (er) { estado.textContent = ''; avisoError(er); } finally { b.cargando(false); }
        return false;
      } },
    ] });
}
