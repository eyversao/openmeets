/* ============================================================
   OPENMEETS — Vista «Puestos» (/organizar/:id/puestos): una tarjeta por encargado
   Qué hace cada puesto, abrirlo aquí, mandarlo a otro teléfono o PC (QR + enlace), crear su acceso con PIN
   y ver su estado en vivo. Absorbe lo que era la pestaña «Equipo» (accesos y auditoría, en equipo.js).
   ============================================================ */

import { el, reemplazar } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, select, pildora } from '../../ui.js';
import { resumenPesaje } from '../../nucleo/inscripcion.js';
import { estadoPlataforma } from '../../nucleo/federacion.js';
import * as A from '../../nucleo/jueces-acceso.js';
import { crearEquipo, mostrarEnlace } from './equipo.js';
import { enlaceExterno } from './comun.js';

const TONO = { activa: 'ok', parada: 'mal', espera: 'info', terminada: 'senal', 'sin-datos': 'aviso' };
const TEXTO = { activa: 'En marcha', parada: 'Parada', espera: 'En espera', terminada: 'Terminada', 'sin-datos': 'Sin datos' };

/** Los puestos. `tab`: pestaña de Organizar donde se abre aquí; `ruta`: pantalla suelta (con `?t=` si depende de la tarima); `rol`: acceso con PIN que lo maneja. */
const PUESTOS = [
  { id: 'pesaje', titulo: 'Pesaje', icono: 'barra', texto: 'Anota peso corporal, clase, rack y la apertura de los intentos.', tab: 'pesaje', rol: 'pesaje' },
  { id: 'mesa', titulo: 'Mesa', icono: 'luces', texto: 'Dirige la tarima: reloj, pesos, Válido y Nulo, y el orden de salida.', tab: 'mesa', rol: 'mesa' },
  { id: 'jueces', titulo: 'Jueces', icono: 'juez', texto: 'Aprueba a los tres jueces y sus mandos antes de empezar.', tab: 'jueces', rol: 'jueces' },
  { id: 'cargadores', titulo: 'Cargadores', icono: 'barra', texto: 'Pantalla para quien carga la barra: discos de cada intento. Ajusta racks y comborack en Calentamiento.', ruta: 'cargadores', tarima: true, rol: 'cargadores', tab2: 'racks' },
  { id: 'calentamiento', titulo: 'Calentamiento', icono: 'reloj', texto: 'Alturas de rack y comborack de cada atleta, por flight. También tiene la pantalla de quién sale y cuándo.', tab: 'racks', ruta: 'calentamiento', tarima: true, rol: 'cargadores' },
  { id: 'transmision', titulo: 'Transmisión', icono: 'en-vivo', texto: 'Escenas y rótulos de la retransmisión (OBS).', tab: 'regie', rol: 'transmision' },
  { id: 'locutor', titulo: 'Locutor', icono: 'pin', texto: 'Hoja del locutor: marcas, récords y quién sigue.', ruta: 'locutor', tarima: true, rol: 'locutor' },
  { id: 'pantalla', titulo: 'Pantalla de tarima', icono: 'pantalla', texto: 'Lo que ve el público: atleta, peso, luces y resultado.', ruta: 'pantalla', tarima: true },
  { id: 'camara', titulo: 'Cámara', icono: 'ojo', texto: 'Teléfono que graba la repetición del intento para los jueces.', ruta: 'camara', tarima: true },
  { id: 'musica', titulo: 'Música', icono: 'play', texto: 'PC del sonido: suena la canción de Spotify de cada atleta en su último peso muerto cuando cargan la barra.', ruta: 'musica', tarima: true },
  { id: 'coach', titulo: 'Coach y atletas', icono: 'usuarios', texto: 'Los atletas y sus coaches declaran sus intentos desde el teléfono.', ruta: 'coach' },
];

export async function montar(st) {
  const eq = st.sinRoles ? null : await crearEquipo(st).catch(() => null);   // en la nube no hay accesos de equipo
  const rolesOk = !!eq?.esOrg;
  const raiz = el('div.apilar-grande.org-puestos');
  let plat = st.plataformas()[0];
  const huecos = {};                                                           // id → nodo con el estado en vivo

  const rutaDe = (p, ruta) => `/meets/${encodeURIComponent(st.id)}/${ruta}${p.tarima ? `?t=${encodeURIComponent(plat)}` : ''}`;
  const hrefDe = p => (p.tab ? `/organizar/${encodeURIComponent(st.id)}/${p.tab}` : rutaDe(p, p.ruta));

  function estadoVivo(p) {
    const vivo = st.vivos[plat] || st.meet.vivo?.[plat] || null;
    const e = estadoPlataforma(st.meet, plat, vivo, Date.now());
    if (p.id === 'pesaje') {
      const r = resumenPesaje(st.atletas());   // mismo criterio que la pestaña Pesaje
      return r.total ? [el('span.suave.pequeno', { text: t('{n} de {total} pesados', { n: r.pesados, total: r.total }) })] : [];
    }
    if (p.id === 'mesa') return [pildora({ texto: t(TEXTO[e.estado]), tono: TONO[e.estado], punto: e.estado === 'activa' }), e.actual ? el('span.suave.pequeno.truncar', { text: e.actual.nombre }) : null];
    if (p.id === 'jueces') {
      const on = e.jueces.filter(j => j.conectado).length;
      const sol = A.necesitaAprobacion(st.meet) ? st.registro.solicitudes(st.presencias).length : 0;
      return [pildora({ texto: t('{n} de 3 conectados', { n: on }), tono: on === 3 ? 'ok' : on ? 'aviso' : 'info' }), sol ? pildora({ texto: t('{n} por aprobar', { n: sol }), tono: 'aviso' }) : null];
    }
    return [];
  }
  const pintarEstados = () => { for (const p of PUESTOS) if (huecos[p.id]) reemplazar(huecos[p.id], estadoVivo(p)); };

  function tarjeta(p) {
    const abrir = p.tab && st.mostrar
      ? boton({ texto: t('Abrir aquí'), icono: p.icono, variante: 'primario', tam: 'chico', onclick: () => st.irA(p.tab) })
      : enlaceExterno(rutaDe(p, p.ruta), t('Abrir aquí'), p.icono);
    huecos[p.id] = el('div.org-puesto-estado');
    return el('article.panel.org-puesto', { 'aria-label': t(p.titulo) }, [
      el('header.org-puesto-cab', {}, [el('h3.org-puesto-titulo', { text: t(p.titulo) }), huecos[p.id]]),
      el('p.suave.pequeno', { text: t(p.texto) }),
      el('div.org-puesto-acciones', {}, [
        abrir,
        p.tab2 && st.mostrar ? boton({ texto: t('Racks y comborack'), icono: 'barra', variante: 'secundario', tam: 'chico', onclick: () => st.irA(p.tab2) }) : null,
        p.tab && p.ruta ? enlaceExterno(rutaDe(p, p.ruta), t('Pantalla de salidas'), 'pantalla') : null,
        boton({ texto: t('Enviar al teléfono'), icono: 'enlace', variante: 'secundario', tam: 'chico', onclick: () => mostrarEnlace(st, { titulo: t(p.titulo), ruta: hrefDe(p) }) }),
        rolesOk && p.rol ? boton({ texto: t('Crear acceso'), icono: 'plus', variante: 'fantasma', tam: 'chico', onclick: () => eq.nuevoAcceso(p.rol, plat) }) : null,
      ]),
    ]);
  }

  const lista = el('div.org-puestos-rejilla');
  const pintar = () => { reemplazar(lista, PUESTOS.map(tarjeta)); pintarEstados(); };
  const selPlat = st.plataformas().length > 1 ? select({ etiqueta: t('Plataforma de las pantallas y enlaces'), opciones: st.plataformas(), valor: plat, onChange: v => { plat = v; pintar(); } }) : null;

  const acceso = (rol, texto) => boton({ texto, icono: 'plus', variante: 'secundario', tam: 'chico', onclick: () => eq.nuevoAcceso(rol) });
  reemplazar(raiz, [
    el('p.suave', { text: t('Cada encargado tiene su puesto: ábrelo aquí, mándalo a su teléfono o crea su acceso con PIN.') }),
    selPlat, lista,
    rolesOk ? el('section.panel.org-seccion', {}, [
      el('h2.org-sec-titulo', { text: t('Accesos del equipo') }),
      el('div.fila', {}, [acceso('director', t('Director técnico')), acceso('lectura', t('Solo lectura'))]),
      eq.accesos,
    ]) : null,
    eq ? eq.seccionAuditoria : null,
  ]);
  pintar();
  eq?.refrescar();
  const pulso = setInterval(() => { if (st.tab === 'puestos') pintarEstados(); }, 2000);
  return { nodo: raiz, alActivar() { pintar(); eq?.refrescar(); }, salir() { clearInterval(pulso); } };
}
