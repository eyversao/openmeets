/* ============================================================
   OPENMEETS — Campos del documento de identidad (cédula, pasaporte…) para la ficha del atleta y el pesaje.
   DATO SENSIBLE: lo guarda el servidor en meet.privado.documentos y nunca sale en pantallas, CSV públicos, informes ni el canal en vivo.
   ============================================================ */

import { el } from '../../util.js';
import { t } from '../../i18n.js';
import { campo, select } from '../../ui.js';
import { TIPOS_DOC, limpiarDocumento } from '../../nucleo/validar.js';

const NOMBRE = { CC: 'Cédula de ciudadanía', TI: 'Tarjeta de identidad', CE: 'Cédula de extranjería', PAS: 'Pasaporte', ID: 'Otro ID nacional', otro: 'Otro documento' };

/** Bloque de campos con el documento `actual` ({ tipo, numero, pais } o undefined). `valor()` devuelve el documento limpio o null (sin número) y lanza si no vale. */
export function camposDocumento(actual, { ayuda } = {}) {
  const tipo = select({ etiqueta: t('Tipo de documento'), opciones: TIPOS_DOC.map(v => ({ valor: v, texto: t(NOMBRE[v]) })), valor: actual?.tipo || 'CC' });
  const numero = campo({ etiqueta: t('Número de documento'), valor: actual?.numero || '', ayuda: ayuda ?? t('Solo lo ve el organizador. Une su ficha y su foto entre meets; nunca sale en pantallas, CSV ni informes.'), maxlength: 40 });
  const pais = campo({ etiqueta: t('País del documento (si es extranjero)'), valor: actual?.pais || '', placeholder: 'CO, VE, AR…', maxlength: 3 });
  const nodo = el('div.formulario', {}, [el('div.formulario-fila', {}, [tipo, numero]), pais]);
  return {
    nodo, numero,
    valor() {
      try { return limpiarDocumento({ tipo: tipo.valor(), numero: numero.valor(), pais: pais.valor() }); } catch (e) { numero.ponerError(t(e.message)); numero.entrada.focus(); throw e; }
    },
  };
}

/** ¿Cambió el documento respecto al guardado? */
export const documentoCambio = (a, b) => JSON.stringify(a || null) !== JSON.stringify(b || null);
