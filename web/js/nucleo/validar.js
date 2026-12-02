// OpenMeets · validación de meets y atletas. Pura (sin node: ni DOM): la usan el servidor local y la versión en la nube (navegador).
import { sha256hex } from './sha256.js';
export const LIMITES = { normal: 256 * 1024, canal: 64 * 1024, lote: 1024 * 1024, importar: 8 * 1024 * 1024 };
export const MAX_ATLETAS = 1000;
export const LEVS = ['S', 'B', 'D'];
export const EQUIPOS = ['raw', 'wraps', 'single', 'multi', 'equipado']; // 'equipado' es el valor de antes de separar single y multi: se conserva y se lee según la federación
export const NOMBRE_LEV = { S: 'sentadilla', B: 'banca', D: 'peso muerto' };
export const POS = ['izq', 'cen', 'der'];
const NIVELES_REC = ['mundial', 'nacional', 'ibero', 'regional', 'otro']; // igual que web/js/nucleo/competencia.js
export const ESTADOS_ATLETA = ['activo', 'retirado', 'no_presentado'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export const ID_SEGURO = /^[a-z0-9][a-z0-9-]{0,59}$/;
export const idSeguro = id => typeof id === 'string' && ID_SEGURO.test(id);

export class ErrorApi extends Error { constructor(estado, mensaje) { super(mensaje); this.estado = estado; } }
export const mal = (estado, mensaje) => { throw new ErrorApi(estado, mensaje); };

/** n bytes aleatorios en hexadecimal (crypto global: Node 20+ y navegadores). */
export const hexAleatorio = n => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
/** Entero uniforme en [0, max) sin sesgo de módulo. */
export function enteroAleatorio(max) {
  const tope = Math.floor(0x100000000 / max) * max;
  const u = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(u); while (u[0] >= tope);
  return u[0] % max;
}

/* ---------- Validación ---------- */
export const txt = (x, max) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
export const num = (x, min, max, def = null) => { const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x; return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : def; };
export const fecha = x => (typeof x === 'string' && FECHA.test(x) ? x : '');
export const objeto = x => !!x && typeof x === 'object' && !Array.isArray(x);
export const url = x => { const t = txt(x, 300); return /^https?:\/\//i.test(t) ? t : ''; };

export function limpiarIntento(i) {
  if (!objeto(i)) return { kg: null, r: null, rec: false, alFinal: false };
  const o = { kg: num(i.kg, 0, 1000), r: i.r === 1 || i.r === -1 ? i.r : null, rec: i.rec === true || NIVELES_REC.includes(i.rec) ? i.rec : false, alFinal: !!i.alFinal };
  if (o.rec === 'otro' && txt(i.recTexto, 40)) o.recTexto = txt(i.recTexto, 40);
  if (i.cambios !== undefined) o.cambios = num(i.cambios, 0, 99, 0);
  if (Array.isArray(i.historial)) o.historial = i.historial.slice(-30).filter(objeto).map(h => ({ ts: num(h.ts, 0, 9e15, 0), de: h.de ?? null, a: h.a ?? null, motivo: txt(h.motivo, 120), por: txt(h.por, 60) }));
  if (i.extra === true) o.extra = true; // intento repetido por error de carga (no suma intentos)
  if (objeto(i.jurado)) o.jurado = { antes: i.jurado.antes === 1 ? 1 : -1, motivo: txt(i.jurado.motivo, 120), ts: num(i.jurado.ts, 0, 9e15, 0) }; // decisión revocada por el jurado
  return o;
}

/** Comborack por levantamiento: { S: { modo, texto }, B: { modo, texto, seg } }. 'normal' (sin abatir) es lo habitual y no se guarda; seg = altura de los seguros de banca. */
export const MODOS_COMBO = ['normal', 'ambos', 'izq', 'der', 'personalizado'];
export function limpiarComborack(c) {
  const o = {};
  for (const l of ['S', 'B']) {
    const x = c[l]; if (!objeto(x)) continue;
    const e = {};
    if (l === 'S' && MODOS_COMBO.includes(x.modo) && x.modo !== 'normal') e.modo = x.modo; // abatir: solo sentadilla
    if (e.modo === 'personalizado' && txt(x.texto, 40)) e.texto = txt(x.texto, 40);
    if (l === 'B') { const s = num(x.seg, 0, 99); if (s !== null) e.seg = s; }
    if (Object.keys(e).length) o[l] = e;
  }
  return o;
}

/** Id de Spotify (22 caracteres base62) desde una URL de pista (con intl-xx/, embed/ y parámetros), «spotify:track:<id>» o el id suelto. '' si no vale. */
export function spotifyId(x) {
  const s = typeof x === 'string' ? x.trim() : '';
  const m = /^(?:spotify:track:|https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2,5}(?:-[A-Za-z]{2,4})?\/)?(?:embed\/)?track\/)?([A-Za-z0-9]{22})(?:[?#/].*)?$/.exec(s);
  return m ? m[1] : '';
}
/** Ruta que sirve la foto subida de un atleta (`?v=` rompe la caché). Solo se acepta la de ese mismo atleta. */
export const fotoSubida = (x, aid) => (typeof x === 'string' && x.length <= 200 && new RegExp(`^/api/meets/[a-z0-9][a-z0-9-]{0,59}/foto/${aid}\\?v=[0-9a-f]{8}$`).test(x) ? x : '');

export function limpiarAtleta(a, id) {
  if (!objeto(a)) mal(400, 'Atleta no válido');
  const aid = id || a.id;
  if (!idSeguro(aid)) mal(400, 'El identificador del atleta solo puede llevar a-z, 0-9 y guiones');
  const intentos = {};
  for (const l of LEVS) intentos[l] = (Array.isArray(a.intentos?.[l]) ? a.intentos[l] : []).slice(0, 4).map(limpiarIntento);
  const o = {
    id: aid, nombre: txt(a.nombre, 80), sexo: a.sexo === 'F' ? 'F' : 'M', nacimiento: fecha(a.nacimiento) || null, club: txt(a.club, 80),
    division: txt(a.division, 40) || 'Open', equipamiento: EQUIPOS.includes(a.equipamiento) ? a.equipamiento : 'raw', peso: num(a.peso, 0, 500),
    clase: txt(a.clase, 12), plataforma: txt(a.plataforma, 40), sesion: txt(String(a.sesion ?? ''), 20), grupo: txt(String(a.grupo ?? ''), 20),
    lote: num(a.lote, 0, 9999), rack: { S: num(a.rack?.S, 0, 99), B: num(a.rack?.B, 0, 99) }, intentos,
  };
  if (Array.isArray(a.levantes)) { const l = LEVS.filter(x => a.levantes.includes(x)); if (l.length) o.levantes = l; } // modalidad: sin el campo (o vacío) hace los tres
  if (a.pais !== undefined) o.pais = txt(a.pais, 60);
  if (a.foto !== undefined) o.foto = urlHttp(a.foto) || fotoSubida(a.foto, aid); // foto del atleta para la lifter card (URL, o la subida por el atleta)
  const sp = spotifyId(a.cancion?.spotify); if (sp) o.cancion = { spotify: sp }; // canción del último peso muerto: solo el id de Spotify
  if (idSeguro(a.atletaId)) o.atletaId = a.atletaId; // ficha de atleta estable entre meets (perfiles)
  if (a.notas !== undefined) o.notas = txt(a.notas, 500);
  if (Array.isArray(a.divisionesExtra)) o.divisionesExtra = [...new Set(a.divisionesExtra.slice(0, 30).map(c => txt(c, 24)).filter(Boolean))]; // códigos de divisiones de premiación (meet.divisiones)
  if (ESTADOS_ATLETA.includes(a.estado) && a.estado !== 'activo') o.estado = a.estado; // activo es lo normal: no se guarda
  if (objeto(a.comborack)) { const c = limpiarComborack(a.comborack); if (Object.keys(c).length) o.comborack = c; } // calentamiento: comborack por levantamiento
  if (objeto(a.pesaje)) o.pesaje = { hora: num(a.pesaje.hora, 0, 9e15, 0), por: txt(a.pesaje.por, 60), equipo: !!a.pesaje.equipo, licencia: !!a.pesaje.licencia }; // modo pesaje
  return o;
}

/** Regla de barra: kg + levantamientos + filtros opcionales (sexo, equipamiento, divisiones, clases). null si el peso no vale. */
function limpiarReglaBarra(r) {
  const kg = num(r.kg, 5, 50);
  if (kg === null) return null;
  const lista = (v, n, m) => [...new Set((Array.isArray(v) ? v : []).slice(0, n).map(x => txt(String(x ?? ''), m)).filter(Boolean))];
  const levs = LEVS.filter(l => Array.isArray(r.levs) && r.levs.includes(l));
  const o = { kg, levs: levs.length ? levs : [...LEVS] };
  if (r.sexo === 'F' || r.sexo === 'M') o.sexo = r.sexo;
  if (EQUIPOS.includes(r.equipamiento)) o.equipamiento = r.equipamiento;
  const dv = lista(r.divisiones, 10, 40), cl = lista(r.clases, 10, 12);
  if (dv.length) o.divisiones = dv;
  if (cl.length) o.clases = cl;
  return o;
}

/** Campos editables del meet. Con `parcial` solo devuelve los que vienen en el cuerpo. */
export function limpiarCampos(b, parcial = true) {
  if (!objeto(b)) mal(400, 'Cuerpo no válido');
  const o = {};
  const tiene = k => b[k] !== undefined;
  const poner = (k, f) => { if (tiene(k)) o[k] = f(b[k]); };
  poner('nombre', v => { const t = txt(v, 120); if (!t) mal(400, 'El meet necesita un nombre'); return t; });
  poner('fecha', v => (v === '' || v === null ? '' : fecha(v) || mal(400, 'La fecha debe ser AAAA-MM-DD')));
  poner('fechaFin', v => (v === '' || v === null ? '' : fecha(v) || mal(400, 'La fecha final debe ser AAAA-MM-DD')));
  for (const [k, m] of [['sede', 120], ['ciudad', 80], ['pais', 80], ['organizador', 120], ['descripcion', 2000], ['federacion', 60]]) poner(k, v => txt(v, m));
  poner('stream', url);
  poner('modo', v => (v === 'otra' ? 'otra' : 'IPF'));
  poner('aprobacion', v => (['abierta', 'mesa', 'codigo'].includes(v) ? v : 'mesa'));
  poner('unidades', () => 'kg');
  poner('formula', v => (['GL', 'DOTS', 'Wilks', 'Wilks 2020', 'IPF'].includes(v) ? v : 'GL'));
  poner('control', v => (v === 'testeada' || v === 'no_testeada' ? v : '')); // antidopaje: ¿meet testeado o no?
  poner('barra', v => num(v, 5, 50, 20));
  poner('barraSentadilla', v => num(v, 5, 50));
  poner('collar', v => num(v, 0, 10, 2.5));
  poner('collares', v => v !== false && v !== 0 && v !== 'false'); // ¿hay collarines de competición? Sin ellos pesan 0
  poner('barrasReglas', v => (Array.isArray(v) ? v.slice(0, 10).filter(objeto).map(limpiarReglaBarra).filter(Boolean) : [])); // la primera que coincide gana
  poner('discos', v => (Array.isArray(v) ? v.slice(0, 20).filter(objeto).map(d => ({ kg: num(d.kg, 0.05, 50, 0), pares: num(d.pares, 0, 50, 0), color: txt(d.color, 20) })) : []));
  poner('relojes', v => (Array.isArray(v) ? v.slice(0, 4).map(n => num(n, 1, 3600)).filter(n => n !== null) : [60, 180]));
  poner('pararAlVotar', v => !!v);
  poner('libras', v => !!v); // mostrar libras además de kg
  poner('runningTotal', v => !!v); // subtotal en vivo en mesa y pantalla
  poner('plataformas', v => { const l = (Array.isArray(v) ? v : []).slice(0, 12).map(p => txt(p, 40)).filter(Boolean); return l.length ? l : ['Tarima 1']; });
  poner('sesiones', v => (Array.isArray(v) ? v.slice(0, 30).filter(objeto).map(s => ({ id: txt(String(s.id ?? ''), 20), nombre: txt(s.nombre, 60), fecha: fecha(s.fecha), hora: txt(s.hora, 5), plataforma: txt(s.plataforma, 40) })).filter(s => s.id) : []));
  poner('masterEdad', v => !!v); // coeficiente de edad (McCulloch) en el mejor atleta
  poner('divisiones', v => { // catálogo de divisiones de premiación
    const vistos = new Set();
    return (Array.isArray(v) ? v.slice(0, 200).filter(objeto) : []).map(d => {
      const o = { codigo: txt(d.codigo, 24), nombre: txt(d.nombre, 80), modalidad: EQUIPOS.includes(d.modalidad) ? d.modalidad : '', eventos: /^S?B?D?$/.test(d.eventos) && d.eventos ? d.eventos : 'SBD' };
      if (d.sexo === 'F' || d.sexo === 'M') o.sexo = d.sexo;
      for (const k of ['edadMin', 'edadMax']) { const n = num(d[k], 0, 120); if (n !== null) o[k] = Math.round(n); }
      if (d.oculta) o.oculta = true;
      return o;
    }).filter(d => d.codigo && !vistos.has(d.codigo) && vistos.add(d.codigo));
  });
  poner('maxFlight', v => num(v, 1, 100, 14));
  poner('publico', v => !!v);
  poner('cerrado', v => !!v);
  poner('hud', v => { if (!objeto(v) || JSON.stringify(v).length > 8000) mal(400, 'Ajustes de pantalla no válidos'); return v; });
  const cj = b.privado?.codigoJuez ?? b.codigoJuez;
  if (cj !== undefined) { const c = txt(String(cj), 40); if (!c) mal(400, 'El código de jueces no puede estar vacío'); o.privado = { codigoJuez: c }; }
  if (!parcial && !o.nombre) mal(400, 'El meet necesita un nombre');
  return o;
}

const slug = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'meet';
export const idNuevo = nombre => `${slug(nombre)}-${hexAleatorio(3)}`;
export const codigoNuevo = () => String(enteroAleatorio(1000000)).padStart(6, '0');

export function meetNuevo(body, existe = () => false) {
  const c = limpiarCampos(body, false);
  let id = idSeguro(body.id) ? body.id : idNuevo(c.nombre);
  while (existe(id)) id = idNuevo(c.nombre);
  const ahora = Date.now();
  return {
    id, fecha: '', fechaFin: '', sede: '', ciudad: '', pais: '', organizador: '', descripcion: '', stream: '', federacion: '', modo: 'IPF',
    aprobacion: 'mesa', unidades: 'kg', formula: 'GL', barra: 20, collar: 2.5, discos: [], relojes: [60, 180], pararAlVotar: true,
    plataformas: ['Tarima 1'], publico: true, cerrado: false, hud: {},
    ...c, atletas: [], vivo: {}, aplausos: {}, actividad: [],
    privado: { codigoJuez: c.privado?.codigoJuez || codigoNuevo(), juecesConocidos: {} }, creado: ahora, actualizado: ahora,
  };
}

/** Restaurar una copia: pasa todo por los mismos filtros. */
export function meetImportado(raw) {
  const r = objeto(raw?.meet) ? raw.meet : raw;
  if (!objeto(r) || !idSeguro(r.id)) mal(400, 'La copia no es un meet de OpenMeets');
  const m = meetNuevo({ ...r, id: r.id });
  m.id = r.id;
  m.atletas = (Array.isArray(r.atletas) ? r.atletas : []).slice(0, MAX_ATLETAS).map(a => limpiarAtleta(a));
  if (objeto(r.vivo)) for (const [p, v] of Object.entries(r.vivo).slice(0, 12)) if (objeto(v)) m.vivo[txt(p, 40)] = v;
  if (objeto(r.aplausos)) for (const [k, n] of Object.entries(r.aplausos)) if (idSeguro(k)) m.aplausos[k] = num(n, 0, 1e9, 0);
  if (Array.isArray(r.actividad)) m.actividad = r.actividad.slice(-500).filter(objeto).map(x => ({ ts: num(x.ts, 0, 9e15, 0), texto: txt(x.texto, 300) }));
  if (objeto(r.privado?.juecesConocidos)) m.privado.juecesConocidos = r.privado.juecesConocidos;
  if (objeto(r.privado?.documentos)) {
    for (const [aid, d] of Object.entries(r.privado.documentos)) {
      if (!m.atletas.some(a => a.id === aid)) continue;
      let x = null; try { x = limpiarDocumento(d); } catch { /* documento inválido: se descarta */ }
      if (x) (m.privado.documentos ||= {})[aid] = x;
    }
  }
  m.creado = num(r.creado, 0, 9e15, m.creado);
  return m;
}

/* ---------- Documento de identidad (DATO SENSIBLE) ----------
   Vive solo en `meet.privado.documentos[aid]`, nunca en el atleta: `sinPrivado` lo quita de toda vista pública, del canal en vivo y de las exportaciones públicas.
   La clave de perfil que sí es pública es un hash truncado de tipo|numero|pais, nunca el número. */
export const TIPOS_DOC = ['CC', 'TI', 'CE', 'PAS', 'ID', 'otro'];
/** { tipo, numero, pais? } normalizado (número sin espacios ni puntos y en mayúsculas), o null si no trae número. Lanza 400 si el número no vale. */
export function limpiarDocumento(d) {
  if (!objeto(d)) return null;
  const numero = String(d.numero ?? '').toUpperCase().replace(/[\s.]/g, '');
  if (!numero) return null;
  if (!/^[A-Z0-9/-]{3,30}$/.test(numero)) mal(400, 'El documento solo admite letras, números y guiones (de 3 a 30 caracteres)');
  const tipo = TIPOS_DOC.includes(d.tipo) ? d.tipo : 'otro';
  const pais = typeof d.pais === 'string' && /^[A-Za-z]{2,3}$/.test(d.pais.trim()) ? d.pais.trim().toUpperCase() : '';
  return pais ? { tipo, numero, pais } : { tipo, numero };
}
/** Clave de perfil de quien tiene documento: «doc-» + 24 hex de SHA-256(tipo|numero|pais). */
export const claveDocumento = d => `doc-${sha256hex(`${d.tipo}|${d.numero}|${d.pais || ''}`).slice(0, 24)}`;

export const sinPrivado = ({ privado, dueno, ...resto }) => resto; // dueno = uid de la cuenta (modo cuentas): nunca sale al público

export function anotar(m, texto) { (m.actividad ||= []).push({ ts: Date.now(), texto: txt(texto, 300) }); if (m.actividad.length > 500) m.actividad.splice(0, m.actividad.length - 500); }

const ESCENAS_REGIE = ['atleta', 'siguientes', 'clasif', 'podio', 'mejor', 'record', 'pausa', 'patro', 'oculto']; // igual que web/js/nucleo/regie.js
const ESTILOS_HUD = ['claro', 'oscuro', 'minimo']; // '' = el del tema
const LOGO = /^(data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+|https?:\/\/\S+)$/i;
/** Dirección http(s) de ≤ 500 caracteres o ''. */
export const urlHttp = x => { const u = typeof x === 'string' ? x.trim() : ''; return u.length <= 500 && /^https?:\/\/\S+$/i.test(u) ? u : ''; };
/** Lo que la transmisión añade a la regie: segundos por escena, fondos por escena (URL), clip de transición, chroma key, estilo y cuenta regresiva. */
export function limpiarTransmision(d) {
  const fondos = {};
  for (const e of ESCENAS_REGIE) { const u = urlHttp(d.fondos?.[e]); if (u) fondos[e] = u; }
  return {
    seg: num(d.seg, 3, 120, 15), fondos, trans: urlHttp(d.trans),
    croma: ['verde', 'magenta'].includes(d.croma) ? d.croma : '', estilo: ESTILOS_HUD.includes(d.estilo) ? d.estilo : '',
    cuenta: { fin: num(d.cuenta?.fin, 0, 9e15, 0), sonido: !!d.cuenta?.sonido, texto: txt(d.cuenta?.texto, 80) },
    repeticion: !!d.repeticion, // el HUD reproduce la repetición del intento (clip de /meets/:id/camara) tras la decisión
  };
}
/** Estado de la regie del HUD: solo campos conocidos y logos como data URL pequeña o URL http(s). */
export function limpiarRegie(d) {
  const logos = (Array.isArray(d.patro?.logos) ? d.patro.logos : []).filter(l => typeof l === 'string' && l.length <= 40000 && LOGO.test(l)).slice(0, 8);
  return {
    modo: d.modo === 'manual' ? 'manual' : 'auto',
    escena: ESCENAS_REGIE.includes(d.escena) ? d.escena : '',
    cat: txt(d.cat, 120), texto: txt(d.texto, 200),
    dur: num(d.dur, 0, 600, 0),
    patro: { logos, seg: num(d.patro?.seg, 3, 60, 8) },
    ...limpiarTransmision(d),
    v: num(d.v, 0, 9e15, Date.now()),
  };
}

/** Textos de actividad por cada intento que pasa a válido o nulo. */
export function cambiosDeResultados(prev, nuevo) {
  const out = [];
  for (const l of LEVS) {
    (nuevo.intentos[l] || []).forEach((i, n) => {
      const antes = prev?.intentos?.[l]?.[n];
      if (i.r !== null && i.r !== (antes?.r ?? null)) out.push(`${nuevo.nombre}: ${NOMBRE_LEV[l]} ${n + 1} · ${i.kg ?? '?'} kg · ${i.r === 1 ? 'válido' : 'nulo'}`);
      if (i.extra && !antes?.extra) out.push(`${nuevo.nombre}: ${NOMBRE_LEV[l]} ${n + 1} · ${i.kg ?? '?'} kg · intento extra por error de carga`);
      if (i.jurado && i.jurado.ts !== antes?.jurado?.ts) out.push(`${nuevo.nombre}: ${NOMBRE_LEV[l]} ${n + 1} · ${i.kg ?? '?'} kg · jurado revoca la decisión: ${i.jurado.motivo}`);
    });
  }
  return out;
}

/** Voto de un juez ya filtrado (misma regla que el servidor). El código se comprueba aparte. */
export function limpiarVoto(v) {
  if (!objeto(v) || typeof v.plataforma !== 'string' || !POS.includes(v.pos) || !['blanca', 'roja'].includes(v.voto)) mal(400, 'Voto no válido');
  const tarjetas = Array.isArray(v.tarjetas) ? v.tarjetas.filter(t => ['roja', 'azul', 'amarilla'].includes(t)).slice(0, 3) : [];
  return { plataforma: txt(v.plataforma, 40), pos: v.pos, voto: v.voto, tarjetas, turno: typeof v.turno === 'string' ? v.turno.slice(0, 80) : null, via: txt(String(v.via || 'local'), 20), dispositivo: txt(v.dispositivo, 40), secreto: txt(v.secreto, 80), ts: num(v.ts, 0, 9e15, Date.now()) };
}

export function limpiarPresencia(d) {
  if (!objeto(d) || typeof d.plataforma !== 'string' || !POS.includes(d.pos)) mal(400, 'Presencia no válida');
  return { plataforma: txt(d.plataforma, 40), pos: d.pos, bateria: num(d.bateria, 0, 100), via: txt(String(d.via || 'local'), 20), dispositivo: txt(d.dispositivo, 40), nombre: txt(d.nombre, 60), huella: txt(d.huella, 80), ts: Date.now() };
}
