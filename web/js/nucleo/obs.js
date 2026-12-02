/* ============================================================
   OPENMEETS — Producción automática con OBS (obs-websocket v5, desde el navegador de la regie)
   Protocolo: https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md
   Aquí: la autenticación (SHA-256 con crypto.subtle), el cliente, la configuración (localStorage; la contraseña nunca va al servidor)
   y `momentoObs`, que traduce lo que ve el HUD a un «momento» del meet para elegir la escena de OBS.
   ============================================================ */

import { escenaEfectiva, cuentaRestante } from './regie.js';

export const OBS_URL = 'ws://127.0.0.1:4455';
/** Momentos del meet que se pueden mapear a una escena de OBS. */
export const MOMENTOS = [
  { id: 'atleta', texto: 'Atleta en tarima' },
  { id: 'decision', texto: 'Decisión de los jueces' },
  { id: 'pausa', texto: 'Pausa o cuenta atrás' },
  { id: 'clasif', texto: 'Clasificación' },
  { id: 'fin', texto: 'Fin del meet' },
];
const CLAVE = 'openmeets.obs';

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const sha256 = async texto => b64(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));

/** obs-websocket v5: base64(sha256( base64(sha256(contraseña + salt)) + challenge )). */
export async function autenticacionObs(password, salt, challenge) {
  return sha256((await sha256(String(password) + salt)) + challenge);
}

/**
 * Momento del meet para elegir la escena de OBS (null = no tocar nada), con la misma lógica que el HUD:
 * cuenta atrás o escena Pausa/Patrocinadores → 'pausa'; atleta con la luz revelada o récord → 'decision'; atleta → 'atleta';
 * con el meet terminado y nadie en tarima → 'fin'; el resto de escenas informativas → 'clasif'; «Ocultar todo» → null.
 * `finMeet` = momentoTarima(...).tipo === 'meet'.
 */
export function momentoObs(regie, vt, vivo, ahora, desde, meet, finMeet = false) {
  if (cuentaRestante(regie, ahora) !== null) return 'pausa';
  const esc = escenaEfectiva(regie, vt, vivo, ahora, desde, meet);
  if (esc === 'oculto') return null;
  if (esc === 'pausa' || esc === 'patro') return 'pausa';
  if (esc === 'atleta') return vt?.estado === 'decision' ? 'decision' : 'atleta';
  if (esc === 'record') return 'decision';
  return finMeet && !vt?.hayAtleta ? 'fin' : 'clasif';
}

/** Configuración segura: URL ws(s)://, contraseña, mapa momento → nombre de escena y los dos interruptores. */
export function normalizarConfigObs(c) {
  const x = c && typeof c === 'object' ? c : {};
  const url = typeof x.url === 'string' && /^wss?:\/\/\S+$/i.test(x.url.trim()) ? x.url.trim().slice(0, 200) : OBS_URL;
  const mapa = {};
  for (const m of MOMENTOS) { const e = x.mapa?.[m.id]; if (typeof e === 'string' && e && e.length <= 200) mapa[m.id] = e; }
  return { url, password: typeof x.password === 'string' ? x.password.slice(0, 200) : '', mapa, auto: !!x.auto, conectar: !!x.conectar };
}
export function leerConfigObs(almacen = globalThis.localStorage) {
  try { return normalizarConfigObs(JSON.parse(almacen.getItem(CLAVE))); } catch { return normalizarConfigObs(null); }
}
export function guardarConfigObs(cfg, almacen = globalThis.localStorage) {
  try { almacen.setItem(CLAVE, JSON.stringify(normalizarConfigObs(cfg))); } catch { /* sin almacenamiento */ }
}

const SIN_CONEXION = { cerrar() {}, cambiar: () => Promise.reject(new Error('sin conexión')), escenas: () => [], actual: () => '', conectado: () => false };

/**
 * Cliente de obs-websocket v5. `WS` se puede inyectar (pruebas). Los avisos llegan por `alEstado({ estado, mensaje })`
 * (estado: 'conectando' | 'conectado' | 'cerrado' | 'error') y `alEscenas({ escenas, actual })`.
 */
export function conectarObs({ url = OBS_URL, password = '', WS = globalThis.WebSocket, alEstado = () => {}, alEscenas = () => {}, espera = 8000 } = {}) {
  const pend = new Map();
  let ws = null, n = 0, listo = false, cerrado = false, escenas = [], actual = '';
  const estado = (e, mensaje = '') => alEstado({ estado: e, mensaje });
  const enviar = (op, d) => ws.send(JSON.stringify({ op, d }));

  /** Petición al OBS (op 6): responde con responseData. */
  function pedir(tipo, datos = {}) {
    if (!listo) return Promise.reject(new Error('OBS no está conectado'));
    const requestId = `om-${++n}`;
    return new Promise((ok, no) => {
      const t = setTimeout(() => { pend.delete(requestId); no(new Error('OBS no respondió')); }, espera);
      pend.set(requestId, { ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(e); } });
      enviar(6, { requestType: tipo, requestId, requestData: datos });
    });
  }
  async function leerEscenas() {
    const r = await pedir('GetSceneList');
    escenas = (r.scenes || []).map(s => s.sceneName).reverse(); // OBS las da de la última a la primera
    actual = r.currentProgramSceneName || '';
    alEscenas({ escenas, actual });
  }

  async function mensaje(txt) {
    let m; try { m = JSON.parse(txt); } catch { return; }
    const d = m.d || {};
    if (m.op === 0) { // Hello: con contraseña trae challenge y salt
      const id = { rpcVersion: 1, eventSubscriptions: 4 }; // 4 = Scenes (cambio de escena y de lista)
      if (d.authentication) {
        if (!password) { estado('error', 'OBS pide contraseña.'); cerrado = true; ws.close(); return; }
        id.authentication = await autenticacionObs(password, d.authentication.salt, d.authentication.challenge);
      }
      enviar(1, id);
    } else if (m.op === 2) { // Identified
      listo = true; estado('conectado');
      leerEscenas().catch(() => {});
    } else if (m.op === 5) { // Event
      if (d.eventType === 'CurrentProgramSceneChanged') { actual = d.eventData?.sceneName || actual; alEscenas({ escenas, actual }); }
      else if (d.eventType === 'SceneListChanged') leerEscenas().catch(() => {});
    } else if (m.op === 7) { // RequestResponse
      const p = pend.get(d.requestId); if (!p) return;
      pend.delete(d.requestId);
      if (d.requestStatus?.result) p.ok(d.responseData || {}); else p.no(new Error(d.requestStatus?.comment || `OBS rechazó la petición (${d.requestStatus?.code})`));
    }
  }

  try { ws = new WS(url); } catch { estado('error', 'La dirección de OBS no es válida.'); return SIN_CONEXION; }
  estado('conectando');
  ws.onmessage = e => mensaje(typeof e.data === 'string' ? e.data : '').catch(() => estado('error', 'No se pudo completar el acceso a OBS.'));
  ws.onerror = () => { if (!listo) estado('error', 'No se pudo conectar con OBS. ¿Está abierto con el servidor WebSocket activado (Herramientas → Ajustes del servidor WebSocket)?'); };
  ws.onclose = e => {
    const estabaListo = listo; listo = false;
    for (const p of pend.values()) p.no(new Error('OBS se desconectó'));
    pend.clear();
    if (e?.code === 4009) estado('error', 'Contraseña de OBS incorrecta.');
    else if (!cerrado) estado('cerrado', estabaListo ? 'Se perdió la conexión con OBS.' : '');
  };
  return {
    escenas: () => escenas, actual: () => actual, conectado: () => listo,
    cerrar() { cerrado = true; try { ws.close(); } catch { /* ya cerrado */ } estado('cerrado'); },
    async cambiar(nombre) { await pedir('SetCurrentProgramScene', { sceneName: nombre }); actual = nombre; alEscenas({ escenas, actual }); },
  };
}
