/* ============================================================
   OPENMEETS — Puesto Música  (/meets/:id/musica?t=<plataforma>)
   Para el PC del sonido. Con «Activar música» (el gesto que desbloquea el audio) escucha el vivo de la tarima y, cuando el atleta
   está en su 3.er intento de peso muerto y la mesa pulsa «Barra cargada» (el reloj corre), suena su canción de Spotify; al llegar la
   decisión o pasar a otro atleta se pausa. Opcional: una playlist del evento que suena el resto del tiempo y se reanuda después.
   Usa el reproductor embebido de Spotify (iFrame API): la canción completa solo suena si ese navegador tiene la sesión de Spotify
   iniciada; sin sesión, el embed da una vista previa de 30 s. No hay OAuth. El embed no deja bajar el volumen: la pausa es directa.
   ============================================================ */

import { el } from '../util.js';
import { t } from '../i18n.js';
import { boton, campo, pildoraConexion } from '../ui.js';
import { conectarTarima } from './pantalla.js';
import { vistaTarima } from './pantalla-datos.js';
import { decidirMusica } from '../nucleo/musica.js';

const API = 'https://open.spotify.com/embed/iframe-api/v1';
const clave = id => `openmeets.musica.${id}`;
const leer = id => { try { return localStorage.getItem(clave(id)) || ''; } catch { return ''; } };
const guardar = (id, v) => { try { localStorage.setItem(clave(id), v); } catch { /* sin almacenamiento */ } };
/** Id de lista de reproducción, álbum o pista desde su enlace o URI → { tipo, id } | null. */
export function listaSpotify(x) {
  const m = /^(?:spotify:(playlist|album)|https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2,5}(?:-[A-Za-z]{2,4})?\/)?(?:embed\/)?(playlist|album))[:/]([A-Za-z0-9]{22})(?:[?#/].*)?$/.exec(String(x || '').trim());
  return m ? { tipo: m[1] || m[2], id: m[3] } : null;
}

let apiPromesa = null;
function cargarApi() {
  apiPromesa ||= new Promise((ok, no) => {
    globalThis.onSpotifyIframeApiReady = ok;
    document.head.append(el('script', { src: API, async: true, onerror: () => { apiPromesa = null; no(new Error(t('No se pudo cargar el reproductor de Spotify. Comprueba que este equipo tiene internet.'))); } }));
    setTimeout(() => { apiPromesa = null; no(new Error(t('Spotify tardó demasiado en responder.'))); }, 20000);
  });
  return apiPromesa;
}

export default async function (ctx) {
  const { id } = ctx.params;
  ctx.app.titulo(t('Música'));
  ctx.app.estilos('musica');
  const raiz = ctx.raiz;
  raiz.classList.add('mus');

  let activa = false, actual = null, sonando = false, listaPausada = false, listaSuena = false, api = null, ctlCancion = null, ctlLista = null, tarima = null;
  const hechas = new Set();

  const estado = el('p.mus-estado', { role: 'status', 'aria-live': 'polite', text: t('Pulsa «Activar música» para empezar.') });
  const zCancion = el('div.mus-player', { hidden: true }), zLista = el('div.mus-player', { hidden: true });
  const conexion = pildoraConexion('reconectando');
  const bActivar = boton({ texto: t('Activar música'), icono: 'play', variante: 'primario', tam: 'grande', onclick: activar });
  const bParar = boton({ texto: t('Pausar todo'), icono: 'pausa', variante: 'secundario', onclick: () => { parar(); if (listaSuena) ctlLista?.pause(); estado.textContent = t('Música en pausa.'); } });
  const cLista = campo({ etiqueta: t('Playlist del evento (opcional)'), tipo: 'url', placeholder: 'https://open.spotify.com/playlist/…', valor: leer(id), ayuda: t('Suena el resto del tiempo, se pausa mientras suena la canción del atleta y se reanuda después.') });
  const avisoSesion = el('p.mus-nota', { text: t('Para oír la canción completa, este navegador debe tener la sesión de Spotify iniciada. Sin sesión, Spotify solo da una vista previa de 30 s.') });
  const lista = el('ul.mus-lista');

  /** Spotify marca el iframe como sin autoplay: se le da el permiso en cuanto aparece (el clic en «Activar música» lo respalda). */
  const permitirAutoplay = zona => {
    const o = new MutationObserver(() => { const f = zona.querySelector('iframe'); if (f) { f.setAttribute('allow', 'autoplay; encrypted-media; clipboard-write'); o.disconnect(); } });
    o.observe(zona, { childList: true, subtree: true });
  };
  const crear = (zona, uri) => new Promise(ok => { zona.hidden = false; const hueco = el('div'); zona.replaceChildren(hueco); permitirAutoplay(zona); api.createController(hueco, { uri, width: '100%', height: 152 }, ok); });

  async function activar() {
    bActivar.cargando(true);
    try {
      api = await cargarApi();
      activa = true;
      bActivar.hidden = true; bParar.hidden = false;
      estado.textContent = t('Música activa: esperando el 3.er peso muerto.');
      await ponerLista();
      revisar();
    } catch (e) { estado.textContent = e.message; } finally { bActivar.cargando(false); }
  }

  async function ponerLista() {
    const l = listaSpotify(cLista.valor());
    guardar(id, l ? cLista.valor().trim() : '');
    if (!l || !api) { ctlLista?.pause(); zLista.hidden = !ctlLista; return; }
    const uri = `spotify:${l.tipo}:${l.id}`;
    if (!ctlLista) {
      ctlLista = await crear(zLista, uri);
      ctlLista.addListener('playback_update', e => { listaSuena = !e.data?.isPaused; });
    } else ctlLista.loadUri(uri);
    if (!sonando) ctlLista.play();
  }
  cLista.entrada.addEventListener('change', () => { if (activa) ponerLista().catch(() => {}); else guardar(id, listaSpotify(cLista.valor()) ? cLista.valor().trim() : ''); });

  async function sonar(spotify, nombre) {
    const uri = `spotify:track:${spotify}`;
    sonando = true;
    if (listaSuena && ctlLista) { ctlLista.pause(); listaPausada = true; }
    estado.textContent = t('Suena la canción de {nombre}.', { nombre });
    if (!ctlCancion) { ctlCancion = await crear(zCancion, uri); ctlCancion.addListener('ready', () => { if (sonando) ctlCancion.play(); }); } else ctlCancion.loadUri(uri);
    if (sonando) ctlCancion.play();
  }
  function parar() {
    const eraAtleta = sonando;
    sonando = false; actual = null;
    ctlCancion?.pause();
    if (listaPausada) { listaPausada = false; ctlLista?.resume(); }
    if (eraAtleta && activa) estado.textContent = t('Música activa: esperando el 3.er peso muerto.');
  }

  function revisar() {
    const meet = tarima?.s.meet;
    conexion.poner(tarima?.canal.estado() || 'reconectando');
    if (!meet) return;
    pintarLista(meet);
    if (!activa) return;
    const d = decidirMusica(vistaTarima(meet, tarima.vivo()), meet, actual, hechas);
    if (!d) return;
    if (d.accion === 'parar') { parar(); return; }
    actual = { clave: d.clave, aid: d.aid }; hechas.add(d.clave);
    sonar(d.spotify, meet.atletas.find(a => a.id === d.aid)?.nombre || '').catch(e => { estado.textContent = e.message; });
  }

  let firma = '';
  function pintarLista(meet) {
    const con = (meet.atletas || []).filter(a => a.cancion?.spotify);
    const f = JSON.stringify(con.map(a => [a.id, a.nombre, a.cancion.spotify]));
    if (f === firma) return;
    firma = f;
    lista.replaceChildren(...(con.length ? con.map(a => el('li.mus-item', {}, [el('span', { text: a.nombre }), boton({ texto: t('Probar'), icono: 'play', variante: 'fantasma', tam: 'chico', onclick: () => { if (!activa) { estado.textContent = t('Primero pulsa «Activar música».'); return; } actual = null; sonar(a.cancion.spotify, a.nombre).catch(e => { estado.textContent = e.message; }); } })])) : [el('li.mus-nota', { text: t('Ningún atleta ha elegido canción todavía. Se eligen en su enlace de coach.') })]));
  }

  tarima = conectarTarima(id, { plataforma: ctx.consulta.get('t') || '', alCambio: revisar });
  bParar.hidden = true;
  raiz.replaceChildren(el('main.mus-pagina', {}, [
    el('header.mus-cab', {}, [el('h1.titular', {}, [el('span.resaltado', { text: t('Música') })]), conexion]),
    el('p.mus-nota', { text: t('Puesto para el PC del sonido: deja esta pestaña abierta. Suena la canción de cada atleta en su 3.er intento de peso muerto cuando la mesa carga la barra.') }),
    el('div.mus-acciones', {}, [bActivar, bParar]), estado,
    cLista, avisoSesion,
    el('h2.mus-sub', { text: t('Canciones de los atletas') }), lista,
    zCancion, zLista,
  ]));
  revisar();
  ctx.alSalir(() => { tarima.cerrar(); sonando = false; try { ctlCancion?.destroy?.(); ctlLista?.destroy?.(); } catch { /* ya cerrados */ } });
}
