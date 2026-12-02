/* ============================================================
   OPENMEETS — Informe oficial en PDF: se genera aquí, en el navegador de quien organiza, al terminar el meet
   Con servidor local se sube (PUT /api/meets/:id/informe.pdf) para que quede en la página pública y en Resultados;
   en la nube (Firestore) no hay dónde guardarlo: se genera y se descarga.
   ============================================================ */

import { t } from '../../i18n.js';
import { pedir, api } from '../../api.js';
import { detectarNube } from '../../nube/modo.js';
import { boton, toast } from '../../ui.js';
import { estadoMeet } from '../../nucleo/calculo.js';
import { descargar, avisoError } from './comun.js';

const enCurso = new Map();   // id → promesa de la generación en marcha
const reciente = new Map();  // id → ms de la última generación automática
const ESPERA_ESTABLE_MS = 5000;

/** PDF del informe con lo que sabe el servidor (récords e inscripciones; sin ellos, solo con el meet). */
export async function crearInforme(meet) {
  const id = encodeURIComponent(meet.id);
  const leer = async ruta => { try { return await pedir('GET', ruta, undefined, { reintentos: 0 }); } catch { return null; } };
  const [rec, ins] = await Promise.all([leer(`/api/records?meetId=${id}`), leer(`/api/meets/${id}/inscripciones`)]);
  const { informePdf } = await import('../../nucleo/informe-diseno.js');
  return informePdf(meet, { records: rec?.records || null, inscripciones: Array.isArray(ins?.items) ? ins.items : null }, { t });
}

/**
 * Genera el informe del meet y, con servidor local, lo sube. En la nube lo descarga.
 * `auto`: lo pidió el cierre del meet (no repite si acaba de hacerse). → { bytes, subido }.
 */
export function generarInforme(st, { auto = false, descargarSiempre = false } = {}) {
  const id = st.id;
  if (enCurso.has(id)) return enCurso.get(id);
  if (auto && Date.now() - (reciente.get(id) || 0) < 20000) return Promise.resolve(null);
  const p = (async () => {
    const bytes = await crearInforme({ ...st.meet, atletas: st.atletas() });
    const nube = await detectarNube();
    let subido = false;
    if (!nube) { await pedir('PUT', `/api/meets/${encodeURIComponent(id)}/informe.pdf`, bytes, { tipo: 'texto', reintentos: 0 }); subido = true; }
    if (nube || descargarSiempre) descargar(`${id}-informe-oficial.pdf`, bytes, 'application/pdf');
    if (auto) reciente.set(id, Date.now());
    return { bytes, subido };
  })().finally(() => enCurso.delete(id));
  enCurso.set(id, p);
  return p;
}

/** Abre el informe guardado (o lo genera si aún no existe; en la nube lo descarga). */
export async function abrirInforme(st) {
  try {
    if (!(await detectarNube())) {
      if (!enCurso.has(st.id) && (await fetch(api.urlInforme(st.id), { method: 'HEAD' })).ok) { window.open(api.urlInforme(st.id), '_blank', 'noopener'); return; }
      toast(t('Preparando el informe oficial…'));
      await generarInforme(st);
      window.open(api.urlInforme(st.id), '_blank', 'noopener');
    } else { toast(t('Preparando el informe oficial…')); await generarInforme(st); }
  } catch (e) { avisoError(e); }
}

/** Botones de Resultados: abrir y regenerar. */
export const botonesInforme = st => [
  boton({ texto: t('Informe oficial (PDF)'), icono: 'documento', variante: 'secundario', onclick: () => abrirInforme(st) }),
  boton({ texto: t('Regenerar informe'), icono: 'documento', variante: 'fantasma', onclick: async () => {
    try { toast(t('Preparando el informe oficial…')); const r = await generarInforme(st, { descargarSiempre: false }); toast(r?.subido ? t('Informe oficial actualizado.') : t('Informe oficial listo.'), { tipo: 'ok' }); if (r?.subido) window.open(api.urlInforme(st.id), '_blank', 'noopener'); } catch (e) { avisoError(e); }
  } }),
];

/** Tras «Terminar el meet»: genera y sube el informe sin molestar (un aviso al acabar). */
export async function informeAlTerminar(st) {
  try {
    const r = await generarInforme(st, { auto: true });
    if (r) toast(r.subido ? t('Informe oficial listo en la página del meet.') : t('Informe oficial descargado.'), { tipo: 'ok' });
  } catch (e) { console.warn('[openmeets] informe', e); toast(t('No se pudo generar el informe oficial. Puedes hacerlo desde Resultados.'), { tipo: 'error' }); }
}

/**
 * Vigila el estado del meet: cuando pasa a «terminada» y se queda así unos segundos (todos los intentos juzgados, o cerrado a mano),
 * genera el informe solo. Devuelve la función que lo detiene.
 */
export function vigilarTerminada(st) {
  const estado = () => estadoMeet({ ...st.meet, vivo: st.vivos });
  let previo = estado(), espera = 0;
  const baja = st.escuchar(() => {
    const ahora = estado();
    if (ahora === previo) return;
    previo = ahora;
    clearTimeout(espera);
    if (ahora === 'terminada') espera = setTimeout(() => { if (estado() === 'terminada') informeAlTerminar(st); }, ESPERA_ESTABLE_MS);
  });
  return () => { clearTimeout(espera); baja(); };
}
