// Transmisión: OBS (autenticación v5, cliente, mapa de momentos), bandeja de tarjetas y búfer circular de la repetición.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { autenticacionObs, momentoObs, conectarObs, normalizarConfigObs, leerConfigObs, guardarConfigObs, OBS_URL } from '../web/js/nucleo/obs.js';
import { REGIE_INICIAL, normalizarRegie } from '../web/js/nucleo/regie.js';
import { eventosTarjeta, intentosDestacados, MIN_COMPARAR } from '../web/js/nucleo/bandeja.js';
import { datosTarjeta, TARJETAS } from '../web/js/nucleo/tarjeta-social.js';
import { nuevoAtleta } from '../web/js/nucleo/competencia.js';
import { elegirGrabadora, claveRepeticion, VIDA_MS } from '../web/js/nucleo/repeticion.js';

/* ---------- autenticación: la fórmula del protocolo, calculada aparte con node:crypto ---------- */
const b64sha = t => createHash('sha256').update(t).digest('base64');
const esperado = (p, salt, ch) => b64sha(b64sha(p + salt) + ch);
assert.equal(await autenticacionObs('secreto', 'sal-de-prueba', 'reto-de-prueba'), esperado('secreto', 'sal-de-prueba', 'reto-de-prueba'));
assert.notEqual(await autenticacionObs('otra', 'sal-de-prueba', 'reto-de-prueba'), esperado('secreto', 'sal-de-prueba', 'reto-de-prueba'));

/* ---------- momento del meet → escena ---------- */
const T0 = 1_000_000;
const vt = (o = {}) => ({ hayAtleta: true, estado: 'listo', recFase: '', siguientes: [], ...o });
const auto = o => normalizarRegie({ modo: 'auto', ...o });
assert.equal(momentoObs(auto({}), vt(), {}, T0, T0, {}), 'atleta');
assert.equal(momentoObs(auto({}), vt({ estado: 'reloj' }), {}, T0, T0, {}), 'atleta');
assert.equal(momentoObs(auto({}), vt({ estado: 'decision' }), { lucesTs: T0 }, T0, T0, {}), 'decision');
assert.equal(momentoObs(auto({ escena: 'pausa' }), vt(), {}, T0, T0, {}), 'pausa');
assert.equal(momentoObs(auto({ escena: 'patro' }), vt(), {}, T0, T0, {}), 'pausa');
assert.equal(momentoObs(auto({ cuenta: { fin: T0 + 60000 } }), vt(), {}, T0, T0, {}), 'pausa', 'la cuenta atrás manda');
assert.equal(momentoObs(auto({ escena: 'clasif' }), vt(), {}, T0, T0, {}), 'clasif');
assert.equal(momentoObs(auto({ escena: 'oculto' }), vt(), {}, T0, T0, {}), null, 'ocultar todo no cambia OBS');
assert.equal(momentoObs(auto({}), vt({ hayAtleta: false, siguientes: [{ nombre: 'Ana', kg: 100 }] }), null, T0, T0, { atletas: [] }), 'clasif', 'sin atleta, siguientes → clasificación');
assert.equal(momentoObs(auto({ escena: 'podio' }), vt({ hayAtleta: false }), null, T0, T0, {}, true), 'fin');
assert.equal(momentoObs(normalizarRegie({ modo: 'manual', escena: 'podio' }), vt(), {}, T0, T0, {}), 'clasif', 'manual: la que fijó el operador');
assert.equal(momentoObs(REGIE_INICIAL, vt({ hayAtleta: false }), null, T0, T0, { atletas: [] }), null, 'nada que enseñar');

/* ---------- configuración ---------- */
assert.deepEqual(normalizarConfigObs({ url: 'http://x', mapa: { atleta: 'Cam 1', hack: 'x', fin: 7 }, auto: 1 }), { url: OBS_URL, password: '', mapa: { atleta: 'Cam 1' }, auto: true, conectar: false });
assert.equal(normalizarConfigObs({ url: ' wss://obs.local:4455 ' }).url, 'wss://obs.local:4455');
const mem = new Map(); const almacen = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
guardarConfigObs({ password: 'p', mapa: { fin: 'Final' }, conectar: true }, almacen);
assert.deepEqual(leerConfigObs(almacen), { url: OBS_URL, password: 'p', mapa: { fin: 'Final' }, auto: false, conectar: true });
assert.deepEqual(leerConfigObs({ getItem: () => 'no es json' }).mapa, {});

/* ---------- cliente contra un OBS de mentira ---------- */
const espera = ms => new Promise(r => setTimeout(r, ms));
function fabricaObs({ conClave }) {
  const visto = { enviados: [], cambios: [] };
  class WSFalso {
    constructor(url) {
      visto.url = url; this.cerrado = false; setTimeout(() => this.onopen?.(), 0);
      setTimeout(() => this.recibir({ op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1, ...(conClave ? { authentication: { challenge: 'reto', salt: 'sal' } } : {}) } }), 1);
    }
    recibir(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    send(t) {
      const m = JSON.parse(t); visto.enviados.push(m);
      if (m.op === 1) {
        if (conClave && m.d.authentication !== esperado('clave', 'sal', 'reto')) { setTimeout(() => this.onclose?.({ code: 4009 }), 0); return; }
        setTimeout(() => this.recibir({ op: 2, d: { negotiatedRpcVersion: 1 } }), 0);
      } else if (m.op === 6) {
        const { requestType, requestId, requestData } = m.d;
        const ok = d => setTimeout(() => this.recibir({ op: 7, d: { requestType, requestId, requestStatus: { result: true, code: 100 }, responseData: d } }), 0);
        if (requestType === 'GetSceneList') ok({ currentProgramSceneName: 'Tarima', scenes: [{ sceneName: 'Fin' }, { sceneName: 'Tarima' }] });
        else if (requestType === 'SetCurrentProgramScene') { visto.cambios.push(requestData.sceneName); ok({}); }
        else setTimeout(() => this.recibir({ op: 7, d: { requestType, requestId, requestStatus: { result: false, code: 600, comment: 'No existe' } } }), 0);
      }
    }
    close() { this.cerrado = true; setTimeout(() => this.onclose?.({ code: 1000 }), 0); }
  }
  return { WSFalso, visto };
}
{
  const { WSFalso, visto } = fabricaObs({ conClave: true });
  const estados = []; let lista = null;
  const obs = conectarObs({ url: 'ws://127.0.0.1:4455', password: 'clave', WS: WSFalso, alEstado: e => estados.push(e.estado), alEscenas: l => { lista = l; } });
  await espera(40);
  assert.deepEqual(estados, ['conectando', 'conectado']);
  assert.equal(visto.enviados[0].d.authentication, esperado('clave', 'sal', 'reto'));
  assert.equal(visto.enviados[0].d.rpcVersion, 1);
  assert.deepEqual(lista, { escenas: ['Tarima', 'Fin'], actual: 'Tarima' }, 'el orden de OBS se invierte para verlas como en su panel');
  await obs.cambiar('Fin');
  assert.deepEqual(visto.cambios, ['Fin']); assert.equal(obs.actual(), 'Fin');
  obs.cerrar();
  await espera(10);
  assert.equal(estados.at(-1), 'cerrado');
  await assert.rejects(() => obs.cambiar('Tarima'), /no está conectado/);
}
{
  const { WSFalso } = fabricaObs({ conClave: true });
  const e = [];
  conectarObs({ password: 'mala', WS: WSFalso, alEstado: x => e.push(x) });
  await espera(40);
  assert.equal(e.at(-1).estado, 'error'); assert.match(e.at(-1).mensaje, /incorrecta/);
  const sin = [];
  conectarObs({ password: '', WS: fabricaObs({ conClave: true }).WSFalso, alEstado: x => sin.push(x) });
  await espera(40);
  assert.match(sin.at(-1).mensaje, /pide contraseña/);
  const f = fabricaObs({ conClave: false });
  const o = conectarObs({ WS: f.WSFalso }); await espera(40);
  assert.equal(o.conectado(), true); await o.cambiar('Fin'); assert.equal(f.visto.cambios.at(-1), 'Fin');
}

/* ---------- bandeja de tarjetas ---------- */
const at = (id, sexo, intentos, extra = {}) => ({ ...nuevoAtleta(), id, nombre: id.toUpperCase(), sexo, division: 'Open', clase: '83', peso: 80, levantes: ['S'], intentos: { S: intentos.map(([kg, r, rec]) => ({ kg, r, ...(rec ? { rec } : {}) })), B: [], D: [] }, ...extra });
const atletas = [
  at('a1', 'M', [[200, 1], [210, 1], [220, -1]]),
  at('a2', 'M', [[180, 1], [190, 1], [200, 1]]),
  at('a3', 'M', [[170, 1], [185, 1], [215, 1]]),
  at('m1', 'F', [[100, 1], [105, 1], [110, 1]]),
];
const dest = intentosDestacados(atletas);
assert.deepEqual(dest.map(x => `${x.aid}:${x.n}:${x.kg}`), ['a3:2:215'], 'el de 215 lidera a los hombres; las mujeres no llegan a 3 atletas');
assert.equal(MIN_COMPARAR, 3);
const ev = eventosTarjeta(atletas);
assert.ok(ev.some(e => e.tipo === 'intento' && e.ref.aid === 'a3'));
assert.deepEqual(eventosTarjeta(atletas, { destacados: false, records: true, podios: false }), [], 'sin récords y con los grupos apagados no hay nada');
const conRecord = [...atletas.slice(0, 2), at('a3', 'M', [[170, 1], [185, 1], [215, 1, 'nacional']]), atletas[3]];
const evR = eventosTarjeta(conRecord);
assert.ok(evR.some(e => e.tipo === 'record' && e.ref.aid === 'a3' && e.clave.startsWith('rec:a3:S:215')));
assert.ok(!evR.some(e => e.tipo === 'intento' && e.ref.aid === 'a3'), 'un récord no duplica su tarjeta como destacado');
assert.equal(new Set(eventosTarjeta(atletas).map(e => e.clave)).size, eventosTarjeta(atletas).length, 'claves únicas');
const dt = datosTarjeta('intento', { nombre: 'Copa', atletas }, { aid: 'a3', lev: 'S', n: 2 });
assert.equal(dt.kg, 215); assert.equal(dt.nombre, 'A3'); assert.equal(typeof TARJETAS.intento, 'function');
assert.equal(datosTarjeta('intento', { atletas }, { aid: 'a1', lev: 'S', n: 2 }), null, 'un nulo no tiene tarjeta');
const diseno = TARJETAS.intento(dt, 'feed');
assert.ok(diseno.bloques.length > 5 && diseno.h === 1350);

/* ---------- repetición: búfer circular y clave ---------- */
const ahora = 100_000;
assert.equal(elegirGrabadora([], ahora, ahora), -1);
assert.equal(elegirGrabadora([ahora - 20000, ahora - 5000], ahora - 15000, ahora), 0, 'la más reciente que ya grababa en «Barra cargada»');
assert.equal(elegirGrabadora([ahora - 25000, ahora - 10000], ahora - 8000, ahora), 0, 'siempre al menos 12 s hacia atrás');
assert.equal(elegirGrabadora([ahora - 28000, ahora - 14000], ahora - 90000, ahora), 0, 'si no llega tan atrás, la más antigua');
assert.equal(elegirGrabadora([ahora - 14000, ahora - 29000], ahora - 20000, ahora), 1, 'las dos empezaron después del inicio de la barra: la más antigua es la que más lo cubre');
assert.equal(elegirGrabadora([ahora - 14000, ahora - 29000], NaN, ahora), 0, 'sin inicio conocido: la más reciente con al menos 12 s');
assert.ok(VIDA_MS <= 30000);
assert.equal(claveRepeticion('at-1', 'S', 0), 'at-1_S_0'); assert.equal(claveRepeticion('at-1', 'X', 0), ''); assert.equal(claveRepeticion('at-1', 'B', 3), '');
console.log('transmision-obs: ok');
