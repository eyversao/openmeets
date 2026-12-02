/* ============================================================
   OPENMEETS — Foto de perfil y canción del último peso muerto de un atleta.
   Lo usan el teléfono del coach/atleta (con su código, /meets/:id/coach) y el organizador (ficha del atleta en Atletas).
   Foto: se recorta cuadrada al centro y se reduce en el navegador (≈512 px, WebP/JPEG < 300 KB) antes de subirla.
   Canción: solo se guarda el id de Spotify; la vista previa es el embed oficial.
   ============================================================ */

import { el } from '../util.js';
import { t } from '../i18n.js';
import { boton, campo, toast } from '../ui.js';
import { spotifyId } from '../nucleo/validar.js';

export const LADO = 512;
export const OBJETIVO_BYTES = 300 * 1024;
const base = () => String(globalThis.__OPENMEETS_BASE__ || '').replace(/\/+$/, '');
const iniciales = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('') || '?';

/** Imagen → Blob cuadrado de ≈512 px (recorte centrado), WebP si el navegador sabe y JPEG si no, bajando la calidad hasta ≤ 300 KB. */
export async function reducirImagen(archivo) {
  let bmp = null;
  try { bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { /* Safari antiguo: se prueba con <img> */ }
  if (!bmp) {
    const url = URL.createObjectURL(archivo);
    try { bmp = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(t('No se pudo leer esa imagen.'))); i.src = url; }); } finally { URL.revokeObjectURL(url); }
  }
  const w = bmp.width, h = bmp.height, lado = Math.min(w, h), salida = Math.min(LADO, lado);
  const c = document.createElement('canvas'); c.width = c.height = salida;
  c.getContext('2d').drawImage(bmp, (w - lado) / 2, (h - lado) / 2, lado, lado, 0, 0, salida, salida);
  bmp.close?.();
  const blob = (tipo, q) => new Promise(ok => c.toBlob(ok, tipo, q));
  let ultimo = null;
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    let b = await blob('image/webp', q);
    if (!b || b.type !== 'image/webp') b = await blob('image/jpeg', q);
    if (!b) break;
    ultimo = b;
    if (b.size <= OBJETIVO_BYTES) break;
  }
  if (!ultimo) throw new Error(t('No se pudo preparar la foto.'));
  return ultimo;
}

async function llamar(metodo, ruta, { cuerpo, tipo, codigo } = {}) {
  const cab = { Accept: 'application/json', ...(tipo ? { 'Content-Type': tipo } : {}), ...(codigo ? { 'X-Codigo-Coach': codigo } : {}) };
  let r;
  try { r = await fetch(base() + ruta, { method: metodo, credentials: 'same-origin', headers: cab, body: cuerpo }); } catch { throw new Error(t('No hay conexión con OpenMeets. Comprueba la Wi-Fi.')); }
  const j = await r.json().catch(() => null);
  if (!r.ok || j?.ok === false) throw Object.assign(new Error(j?.error || t('No se pudo guardar.')), { estado: r.status });
  return j;
}

/**
 * Bloque «Tu foto» + «Canción para tu último peso muerto».
 * @param {{ meetId: string, atleta: { id: string, nombre?: string, foto?: string, cancion?: { spotify?: string } }, codigo?: string, onCambio?: (c: { foto?: string, cancion?: object|null }) => void }} o
 *   `codigo` vacío = organizador (usa su sesión).
 */
export function bloquePerfil({ meetId, atleta, codigo = '', onCambio = () => {} }) {
  if (!document.querySelector('link[href="/css/perfil-atleta.css"]')) document.head.append(el('link', { rel: 'stylesheet', href: '/css/perfil-atleta.css' }));
  const ruta = k => `/api/meets/${encodeURIComponent(meetId)}/${k}/${encodeURIComponent(atleta.id)}`;
  const est = { foto: atleta.foto || '', spotify: atleta.cancion?.spotify || '' };

  /* ---------- foto ---------- */
  const marco = el('div.perfil-foto');
  const aviso = el('p.perfil-aviso', { role: 'status', 'aria-live': 'polite' });
  const pintarFoto = (url = est.foto) => marco.replaceChildren(url ? el('img', { src: url, alt: t('Foto de {nombre}', { nombre: atleta.nombre || '' }), decoding: 'async' }) : el('span.perfil-ini', { 'aria-hidden': 'true', text: iniciales(atleta.nombre) }));
  const entradaArchivo = captura => { const i = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', tabindex: '-1' }); if (captura) i.setAttribute('capture', 'user'); return i; };
  const galeria = entradaArchivo(false), camara = entradaArchivo(true);
  const bQuitar = boton({ texto: t('Quitar foto'), icono: 'papelera', variante: 'fantasma', tam: 'chico', onclick: quitarFoto });
  const bElegir = boton({ texto: t('Elegir imagen'), variante: 'secundario', tam: 'chico', onclick: () => galeria.click() });
  const bCamara = boton({ texto: t('Hacer foto'), variante: 'secundario', tam: 'chico', onclick: () => camara.click() });
  const botonesFoto = [bElegir, bCamara, bQuitar];
  const ocupado = si => botonesFoto.forEach(b => b.cargando?.(si));
  const refrescar = () => { bQuitar.hidden = !est.foto; };
  async function subir(archivo) {
    if (!archivo) return;
    aviso.dataset.tipo = ''; aviso.textContent = '';
    ocupado(true);
    try {
      const blob = await reducirImagen(archivo);
      pintarFoto(URL.createObjectURL(blob)); // vista previa inmediata
      const r = await llamar('PUT', ruta('foto'), { cuerpo: blob, tipo: blob.type, codigo });
      est.foto = r.foto; pintarFoto(); onCambio({ foto: r.foto });
      aviso.dataset.tipo = 'ok'; aviso.textContent = t('Foto guardada. Saldrá en la transmisión.');
    } catch (e) { pintarFoto(); aviso.dataset.tipo = 'mal'; aviso.textContent = e.message; toast(e.message, { tipo: 'error' }); } finally { ocupado(false); refrescar(); galeria.value = ''; camara.value = ''; }
  }
  async function quitarFoto() {
    ocupado(true);
    try { await llamar('DELETE', ruta('foto'), { codigo }); est.foto = ''; pintarFoto(); onCambio({ foto: '' }); aviso.dataset.tipo = 'ok'; aviso.textContent = t('Foto quitada.'); } catch (e) { aviso.dataset.tipo = 'mal'; aviso.textContent = e.message; } finally { ocupado(false); refrescar(); }
  }
  galeria.addEventListener('change', () => subir(galeria.files?.[0]));
  camara.addEventListener('change', () => subir(camara.files?.[0]));
  pintarFoto(); refrescar();

  /* ---------- canción ---------- */
  const entrada = campo({ etiqueta: t('Canción para tu último peso muerto'), tipo: 'url', placeholder: 'https://open.spotify.com/track/…', valor: est.spotify ? `https://open.spotify.com/track/${est.spotify}` : '', ayuda: t('Pega el enlace de Spotify de la canción (o spotify:track:…). Suena cuando cargan tu 3.er intento de peso muerto.') });
  const previa = el('div.perfil-previa');
  const pintarPrevia = id => previa.replaceChildren(...(id ? [el('iframe', { src: `https://open.spotify.com/embed/track/${id}`, title: t('Vista previa de la canción'), width: '100%', height: '152', loading: 'lazy', allow: 'encrypted-media; clipboard-write', style: { border: '0', borderRadius: '12px' } })] : []));
  const bGuardar = boton({ texto: t('Guardar canción'), icono: 'check', variante: 'primario', tam: 'chico', onclick: guardarCancion });
  const bQuitarC = boton({ texto: t('Quitar canción'), icono: 'papelera', variante: 'fantasma', tam: 'chico', onclick: () => guardarCancion(true) });
  const avisoC = el('p.perfil-aviso', { role: 'status', 'aria-live': 'polite' });
  entrada.entrada.addEventListener('input', () => { const id = spotifyId(entrada.valor()); pintarPrevia(id); bGuardar.bloquear(!id || id === est.spotify); entrada.ponerError?.(''); });
  async function guardarCancion(quitar = false) {
    const id = quitar === true ? '' : spotifyId(entrada.valor());
    if (quitar !== true && !id) { entrada.ponerError(t('Pega un enlace de una canción de Spotify (open.spotify.com/track/…).')); return; }
    bGuardar.cargando(true); bQuitarC.cargando(true); avisoC.textContent = '';
    try {
      await llamar('PUT', ruta('cancion'), { cuerpo: JSON.stringify({ spotify: id || null }), tipo: 'application/json', codigo });
      est.spotify = id; if (!id) { entrada.poner(''); pintarPrevia(''); }
      bGuardar.bloquear(true); bQuitarC.hidden = !id; onCambio({ cancion: id ? { spotify: id } : null });
      avisoC.dataset.tipo = 'ok'; avisoC.textContent = id ? t('Canción guardada.') : t('Canción quitada.');
    } catch (e) { avisoC.dataset.tipo = 'mal'; avisoC.textContent = e.message; toast(e.message, { tipo: 'error' }); } finally { bGuardar.cargando(false); bQuitarC.cargando(false); }
  }
  pintarPrevia(est.spotify); bGuardar.bloquear(true); bQuitarC.hidden = !est.spotify;

  return el('section.perfil-bloque', { 'aria-label': t('Foto y canción') }, [
    el('div.perfil-fila', {}, [marco, el('div.perfil-acciones', {}, [el('strong', { text: t('Tu foto de perfil') }), el('p.perfil-nota', { text: t('Se recorta cuadrada y se reduce sola. Es la que sale en la transmisión.') }), el('div.perfil-botones', {}, [...botonesFoto, galeria, camara]), aviso])]),
    entrada, previa, el('div.perfil-botones', {}, [bGuardar, bQuitarC]), avisoC,
    el('p.perfil-nota', { text: t('Para oír la canción completa, el navegador del PC de sonido debe tener la sesión de Spotify iniciada; sin sesión solo suena una vista previa de 30 s.') }),
  ]);
}
