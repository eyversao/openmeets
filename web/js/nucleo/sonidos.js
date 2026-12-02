/* ============================================================
   OPENMEETS — Sonidos de tarima, sintetizados con WebAudio (sin archivos)
   Todo en try/catch: sin AudioContext (Node, navegador viejo) no hace nada.
   ============================================================ */

const CLAVE = 'openmeets-sonido';
let ctx = null;

const guardado = () => { try { if (typeof document === 'undefined') return true; return globalThis.localStorage?.getItem(CLAVE) !== '0'; } catch { return true; } };
let encendido = guardado();

export const activo = () => encendido;
export function activar(si) {
  encendido = !!si;
  try { if (typeof document !== 'undefined') globalThis.localStorage?.setItem(CLAVE, si ? '1' : '0'); } catch { /* sin almacenamiento */ }
}

function contexto() {
  try {
    if (!ctx) { const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return null; ctx = new A(); }
    return ctx;
  } catch { return null; }
}

/** El navegador exige un gesto del usuario: llámalo desde un clic. */
export function desbloquear() {
  try {
    const c = contexto();
    if (!c) return false;
    if (c.state === 'suspended') c.resume();
    const o = c.createOscillator(), g = c.createGain();
    g.gain.value = 0.0001; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.02);
    return true;
  } catch { return false; }
}

/* Bus común: dry + reverb corta (ruido decreciente) -> compresor/limitador -> salida. Se crea una vez por contexto. */
let bus = null;
function salida(c) {
  if (bus && bus.c === c) return bus.entrada;
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = -14; lim.knee.value = 8; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
  lim.connect(c.destination);
  const entrada = c.createGain(); entrada.connect(lim);
  const len = Math.floor(c.sampleRate * 0.45), ir = c.createBuffer(2, len, c.sampleRate);
  for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const rev = c.createConvolver(); rev.buffer = ir;
  const mojado = c.createGain(); mojado.gain.value = 0.22;
  entrada.connect(rev); rev.connect(mojado); mojado.connect(lim);
  bus = { c, entrada };
  return entrada;
}

/** Una voz: oscilador -> (filtro opcional) -> envolvente (ataque corto, caída exponencial) -> bus. */
function voz(freq, ini, dur, { tipo = 'sine', vol = 0.3, ataque = 0.005, lp = 0, hp = 0 } = {}) {
  const c = contexto();
  if (!c) return;
  const t = c.currentTime + ini;
  const o = c.createOscillator(), g = c.createGain();
  o.type = tipo; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let nodo = o;
  for (const [tf, f] of [['lowpass', lp], ['highpass', hp]]) {
    if (!f) continue;
    const fl = c.createBiquadFilter(); fl.type = tf; fl.frequency.value = f; nodo.connect(fl); nodo = fl;
  }
  nodo.connect(g); g.connect(salida(c));
  o.start(t); o.stop(t + dur + 0.05);
}

const sonarSiempre = f => { try { const c = contexto(); if (!c) return; if (c.state === 'suspended') c.resume(); f(); } catch { /* sin audio */ } };
const sonar = f => { if (encendido) sonarSiempre(f); };

/** Nulo: doble pulso grave y seco (220 → 185 Hz), cuadrada filtrada a ~700 Hz. */
const tonoNulo = () => {
  [[220, 0], [185, 0.2]].forEach(([f, t]) => {
    voz(f, t, 0.18, { tipo: 'square', vol: 0.3, ataque: 0.008, lp: 700 });
    voz(f / 2, t, 0.18, { tipo: 'sawtooth', vol: 0.12, ataque: 0.008, lp: 500 });
  });
};
export const chicharra = () => sonar(tonoNulo);
/** Válido: «ding» de campana limpio: fundamental + parciales ligeramente inarmónicos, cola de ~1,2 s. */
const tonoValido = () => {
  voz(1175, 0, 1.2, { vol: 0.28 });          // D6
  voz(1175 * 2.005, 0, 0.7, { vol: 0.12 });  // octava con inarmonía de campana
  voz(1175 * 3.01, 0, 0.35, { vol: 0.05 });  // brillo
};
export const valido = () => sonar(tonoValido);
/** Pitido corto (avisos a 30 y 10 s): tic sobrio, misma familia. */
export const pitido = () => sonar(() => voz(1175, 0, 0.14, { tipo: 'triangle', vol: 0.2, ataque: 0.004, lp: 3000 }));
/** Fin de tiempo: tres tics, el último más largo y grave. */
export const final = () => sonar(() => {
  [0, 0.25].forEach(t => voz(1175, t, 0.14, { tipo: 'triangle', vol: 0.22, ataque: 0.004, lp: 3000 }));
  voz(880, 0.5, 0.6, { tipo: 'triangle', vol: 0.26, ataque: 0.004, lp: 3000 });
});

/* Avisos a seguidores: los controla su propio panel (no el interruptor de sonido de la tarima) y el contexto sigue sonando con la pestaña en segundo plano. */
/** «Faltan pocos intentos»: dos campanitas que suben (G5, B5); con 1 intento, tres (más cerca). Suave, sin sobresalto. */
const tonoFaltan = n => (n <= 1 ? [784, 988, 1175] : [784, 988]).forEach((f, i) => { voz(f, i * 0.17, 0.55, { vol: 0.22, lp: 4500 }); voz(f * 2.005, i * 0.17, 0.3, { vol: 0.06 }); });
/** Llamado a tarima: arpegio de campana D5-F#5-A5-D6 y acorde final, algo más largo y brillante que el «válido». */
const tonoTarima = () => {
  [587, 740, 880, 1175].forEach((f, i) => voz(f, i * 0.09, 0.5, { vol: 0.2, lp: 5000 }));
  [587, 740, 880, 1175].forEach(f => voz(f, 0.4, 1.4, { vol: 0.1, lp: 4000 }));
  voz(1175 * 2.005, 0.4, 0.8, { vol: 0.07 });
};
/** Reproduce un aviso de seguidor: 'faltan' (con `n`), 'tarima', 'valido' o 'nulo'. */
export const avisar = (tipo, n = 3) => sonarSiempre(tipo === 'faltan' ? () => tonoFaltan(n) : tipo === 'tarima' ? tonoTarima : tipo === 'nulo' ? tonoNulo : tonoValido);
