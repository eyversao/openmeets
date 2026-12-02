/* ============================================================
   OPENMEETS — Regie · Producción automática con OBS (obs-websocket v5 desde este navegador)
   Conecta con OBS (ws://127.0.0.1:4455 por defecto), lista sus escenas reales y, en AUTO, cambia la escena de programa
   según el momento del meet (atleta, decisión, pausa, clasificación, fin). Todo queda en localStorage: nada va al servidor.
   ============================================================ */

import { el, reemplazar } from '../../util.js';
import { t } from '../../i18n.js';
import { boton, campo, select, interruptor, toast } from '../../ui.js';
import { MOMENTOS, OBS_URL, conectarObs, leerConfigObs, guardarConfigObs } from '../../nucleo/obs.js';

const ESTADOS = { conectando: 'Conectando con OBS…', conectado: 'Conectado a OBS', cerrado: 'Sin conexión con OBS', error: 'No se pudo conectar con OBS' };
const REINTENTO_MS = 5000;

/** `momento()` → momento actual del meet (o null); `modoAuto()` → ¿la regie está en AUTO? */
export function crearPanelObs({ momento, modoAuto }) {
  let cfg = leerConfigObs();
  let obs = null, estado = 'cerrado', mensaje = '', escenas = [], actual = '', ultimo = '', reintento = 0, cambiando = false;
  const guardar = c => { cfg = { ...cfg, ...c }; guardarConfigObs(cfg); };

  const pildora = el('p.suave.pequeno', { role: 'status' });
  const cUrl = campo({ etiqueta: t('Dirección de OBS (WebSocket)'), valor: cfg.url, placeholder: OBS_URL, maxlength: 200, onChange: v => guardar({ url: v.trim() || OBS_URL }) });
  const cClave = campo({ etiqueta: t('Contraseña de OBS (si la tiene)'), tipo: 'password', valor: cfg.password, maxlength: 200, autocompletar: 'off', ayuda: t('Se guarda solo en este navegador y nunca se envía al servidor de OpenMeets.'), onChange: v => guardar({ password: v }) });
  const bConectar = boton({ texto: t('Conectar'), variante: 'primario', onclick: () => { guardar({ conectar: true, url: cUrl.valor().trim() || OBS_URL, password: cClave.valor() }); conectar(); } });
  const bDesconectar = boton({ texto: t('Desconectar'), variante: 'fantasma', onclick: () => { guardar({ conectar: false }); desconectar(); } });
  const swAuto = interruptor({ etiqueta: t('Cambiar la escena de OBS sola'), ayuda: t('Solo en modo AUTO: sigue el momento del meet y elige la escena que tengas asignada abajo.'), valor: cfg.auto, onChange: v => { guardar({ auto: v }); ultimo = ''; } });
  const selects = new Map(MOMENTOS.map(m => [m.id, select({ etiqueta: t(m.texto), opciones: [{ valor: '', texto: t('— no cambiar —') }], valor: '', onChange: v => { const mapa = { ...cfg.mapa }; if (v) mapa[m.id] = v; else delete mapa[m.id]; guardar({ mapa }); ultimo = ''; } })]));
  const nota = el('p.suave.pequeno', { text: t('En OBS: Herramientas → Ajustes del servidor WebSocket → activar. Desde una página https algunos navegadores bloquean ws://; ábrela desde el equipo de la mesa.') });

  function pintar() {
    pildora.textContent = `${t(ESTADOS[estado])}${mensaje ? ` · ${t(mensaje)}` : ''}${estado === 'conectado' && actual ? ` · ${t('Escena actual')}: ${actual}` : ''}`;
    bConectar.hidden = estado === 'conectado' || estado === 'conectando';
    bDesconectar.hidden = bConectar.hidden === false && !cfg.conectar;
    for (const [id, s] of selects) {
      const guardada = cfg.mapa[id] || '';
      const nombres = [...new Set([...escenas, ...(guardada ? [guardada] : [])])];
      const firma = nombres.join('\n');
      if (s._firma !== firma) { s._firma = firma; reemplazar(s.entrada, [el('option', { value: '', text: t('— no cambiar —') }), ...nombres.map(n => el('option', { value: n, text: escenas.includes(n) || !escenas.length ? n : `${n} (${t('no está en OBS')})` }))]); }
      s.poner(guardada);
      s.entrada.disabled = !escenas.length && !guardada;
    }
  }

  function conectar() {
    clearTimeout(reintento); obs?.cerrar(); escenas = []; actual = ''; ultimo = '';
    obs = conectarObs({
      url: cfg.url, password: cfg.password,
      alEstado: e => {
        estado = e.estado; mensaje = e.mensaje || '';
        if (estado === 'conectado') ultimo = '';
        // Si se cae sin que lo pidiéramos, reintenta solo (un error de contraseña no se reintenta).
        if (estado === 'cerrado' && cfg.conectar && mensaje) reintento = setTimeout(conectar, REINTENTO_MS);
        pintar();
      },
      alEscenas: l => { escenas = l.escenas; actual = l.actual; pintar(); },
    });
  }
  function desconectar() { clearTimeout(reintento); obs?.cerrar(); obs = null; estado = 'cerrado'; mensaje = ''; escenas = []; actual = ''; pintar(); }

  /** Cada segundo: si el momento cambió y hay escena asignada, la pone en OBS. Solo al cambiar de momento, para no pelear con quien toque OBS a mano. */
  async function tic() {
    if (!obs?.conectado() || !cfg.auto || !modoAuto() || cambiando) return;
    const m = momento();
    if (!m || m === ultimo) return;
    const escena = cfg.mapa[m];
    ultimo = m;
    if (!escena || escena === obs.actual()) return;
    cambiando = true;
    try { await obs.cambiar(escena); } catch (e) { toast(t('OBS no pudo cambiar a «{e}»: {m}', { e: escena, m: e.message }), { tipo: 'error' }); } finally { cambiando = false; }
  }

  const nodo = el('div.apilar', {}, [
    pildora,
    el('div.rg-ajustes', {}, [el('div.apilar', {}, [cUrl, cClave, el('div.fila', {}, [bConectar, bDesconectar])]), el('div.apilar', {}, [swAuto, nota])]),
    el('h3', { text: t('Escena de OBS para cada momento') }),
    el('div.rg-ajustes', {}, [...selects.values()]),
  ]);
  pintar();
  if (cfg.conectar) conectar();
  return { nodo, tic, salir() { clearTimeout(reintento); obs?.cerrar(); obs = null; } };
}
