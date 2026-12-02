// OpenMeets · declaración de intentos desde el teléfono del coach. Todo vive en meet.privado.coach (nunca sale al público):
//   { modo: 'mesa'|'auto'|'apagada', codigos: { CODIGO: { aid } | { club } }, items: [declaraciones], presentes: { aid: ts } }
// Público (con código):  POST /api/meets/:id/coach/entrar · POST /api/meets/:id/coach/declarar
// Organizador:           GET /api/meets/:id/declaraciones · PUT .../config · POST .../codigos · POST .../presente · PATCH .../:did
import { idSeguro } from './almacen.mjs';
import { crearLimitador } from './acceso.mjs';
import { enteroAleatorio, hexAleatorio, MAX_ATLETAS } from '../web/js/nucleo/validar.js';
import { MODOS, ALFABETO, codigoDeTexto, validarDeclaracion, aplicarDeclaracion } from '../web/js/nucleo/declaraciones.js';

const MAX_ITEMS = 200;
const largo = 8;
const clubDe = a => String(a.club || '').trim().toLowerCase();
const codigoNuevo = existe => { for (;;) { let c = ''; for (let i = 0; i < largo; i++) c += ALFABETO[enteroAleatorio(ALFABETO.length)]; if (!existe(c)) return c; } };

/** Lectura sin tocar el meet. */
export const leerCoach = m => { const c = m.privado?.coach || {}; return { modo: MODOS.includes(c.modo) ? c.modo : 'mesa', codigos: c.codigos || {}, items: c.items || [], presentes: c.presentes || {} }; };
/** Para escribir (dentro de guardar). */
function coachDe(m) {
  const c = ((m.privado ||= {}).coach ||= {});
  if (!MODOS.includes(c.modo)) c.modo = 'mesa';
  c.codigos ||= {}; c.items ||= []; c.presentes ||= {};
  return c;
}
export const aidsDe = (m, auth) => (auth.aid ? (m.atletas || []).filter(a => a.id === auth.aid) : (m.atletas || []).filter(a => clubDe(a) === String(auth.club).toLowerCase())).map(a => a.id);
const vistaItem = ({ id, aid, nombre, lev, n, kg, de, estado, ts }) => ({ id, aid, nombre, lev, n, kg, de, estado, ts });

export function crear() {
  const fallos = crearLimitador({ max: 10, ventana: 60000 });   // códigos mal escritos, por IP
  const declara = crearLimitador({ max: 20, ventana: 60000 });  // declaraciones por IP y código

  return async function declaraciones(ctx) {
    const { partes, metodo, org, res, req, json, mal, leerCuerpo, num, objeto, meetVisible, requiereOrg, guardar, ipDe, tiempo, anotar, txt } = ctx;
    if (partes[0] !== 'meets' || !(partes[2] === 'coach' || partes[2] === 'declaraciones')) return false;
    const id = partes[1];
    if (!idSeguro(id)) mal(404, 'No encuentro ese meet');
    const m = meetVisible(id, org);
    const sub = partes[3];
    const emitir = item => tiempo.emitir(id, { tipo: 'declaracion', item: vistaItem(item) });

    /* ---------- teléfono del coach ---------- */
    if (partes[2] === 'coach') {
      if (metodo !== 'POST' || partes.length !== 4 || !(sub === 'entrar' || sub === 'declarar')) mal(404, 'Ruta desconocida');
      const b = await leerCuerpo(req, 1024);
      if (!objeto(b)) mal(400, 'Cuerpo no válido');
      const codigo = codigoDeTexto(b.codigo);
      const c = leerCoach(m);
      const auth = codigo && Object.hasOwn(c.codigos, codigo) ? c.codigos[codigo] : null;
      if (!auth) { if (!fallos.intentar(ipDe(req))) mal(429, 'Demasiados códigos incorrectos. Espera un minuto.'); mal(403, 'Ese código no es válido. Pídele a la mesa el QR o el código de nuevo.'); }
      const aids = aidsDe(m, auth);

      if (sub === 'entrar') {
        return json(res, 200, { ok: true, tipo: auth.aid ? 'atleta' : 'club', nombre: auth.aid ? (m.atletas.find(a => a.id === auth.aid)?.nombre || '') : auth.club, modo: c.modo, aids, items: c.items.filter(x => aids.includes(x.aid)).slice(-30).map(vistaItem), ahora: Date.now() }), true;
      }

      if (c.modo === 'apagada') mal(403, 'La mesa no recibe declaraciones desde el teléfono en este meet.');
      if (!declara.intentar(`${ipDe(req)}|${codigo}`)) mal(429, 'Demasiadas declaraciones seguidas. Espera unos segundos.');
      const aid = b.aid;
      if (!idSeguro(aid) || !aids.includes(aid)) mal(403, 'Ese atleta no es de tu código');
      const kg = num(b.kg, 0, 1000);
      const a = m.atletas.find(x => x.id === aid);
      const v = validarDeclaracion({ meet: m, atleta: a, lev: b.lev, n: b.n, kg, vivo: m.vivo?.[a.plataforma] });
      if (!v.ok) mal(422, v.motivo);
      let item;
      guardar(m, mm => {
        const cc = coachDe(mm);
        const aa = mm.atletas.find(x => x.id === aid);
        cc.items = cc.items.filter(x => !(x.estado === 'pendiente' && x.aid === aid && x.lev === b.lev && x.n === b.n)); // la nueva reemplaza a la pendiente
        item = { id: hexAleatorio(4), aid, nombre: aa.nombre, lev: b.lev, n: b.n, kg: v.kg, de: aa.intentos?.[b.lev]?.[b.n]?.kg ?? null, ts: Date.now(), estado: 'pendiente' };
        if (cc.modo === 'auto') { aplicarDeclaracion(aa, b.lev, b.n, v.kg); item.estado = 'aplicada'; anotar(mm, `${aa.nombre}: ${b.lev} ${b.n + 1} · ${v.kg} kg declarado desde el teléfono`); }
        cc.items.push(item);
        if (cc.items.length > MAX_ITEMS) cc.items.splice(0, cc.items.length - MAX_ITEMS);
      });
      if (item.estado === 'aplicada') tiempo.emitir(id, { tipo: 'atleta', atleta: m.atletas.find(x => x.id === aid) });
      emitir(item);
      return json(res, 200, { ok: true, estado: item.estado, item: vistaItem(item) }), true;
    }

    /* ---------- mesa ---------- */
    requiereOrg(org);
    const leerLista = () => { const c = leerCoach(m); return { ok: true, modo: c.modo, codigos: Object.entries(c.codigos).map(([codigo, a]) => ({ codigo, ...a })), items: c.items.map(vistaItem), presentes: c.presentes }; };

    if (!sub) { if (metodo !== 'GET') mal(405, 'Método no permitido'); return json(res, 200, leerLista()), true; }

    if (sub === 'config' && partes.length === 4) {
      if (metodo !== 'PUT') mal(405, 'Método no permitido');
      const b = await leerCuerpo(req, 1024);
      if (!MODOS.includes(b?.modo)) mal(400, 'Modo no válido');
      guardar(m, mm => { coachDe(mm).modo = b.modo; });
      return json(res, 200, { ok: true, modo: b.modo }), true;
    }

    if (sub === 'codigos' && partes.length === 4) {
      if (metodo !== 'POST') mal(405, 'Método no permitido');
      const b = await leerCuerpo(req, 1024);
      if (!objeto(b)) mal(400, 'Cuerpo no válido');
      guardar(m, mm => {
        const c = coachDe(mm);
        const tiene = k => Object.values(c.codigos).some(x => (k.aid ? x.aid === k.aid : x.club === k.club));
        const poner = k => { for (const [cod, x] of Object.entries(c.codigos)) if (k.aid ? x.aid === k.aid : x.club === k.club) delete c.codigos[cod]; c.codigos[codigoNuevo(cod => cod in c.codigos)] = k; };
        if (typeof b.revocar === 'string') delete c.codigos[codigoDeTexto(b.revocar)];
        else if (b.todos === true) { for (const a of mm.atletas || []) if (!tiene({ aid: a.id })) poner({ aid: a.id }); }
        else if (b.aid !== undefined) { if (!idSeguro(b.aid) || !(mm.atletas || []).some(a => a.id === b.aid)) mal(404, 'No encuentro ese atleta'); if (b.regenerar || !tiene({ aid: b.aid })) poner({ aid: b.aid }); }
        else if (b.club !== undefined) { const club = txt(b.club, 80); if (!club) mal(400, 'Falta el club'); if (b.regenerar || !tiene({ club })) poner({ club }); }
        else mal(400, 'Indica «todos», «aid» o «club»');
        if (Object.keys(c.codigos).length > MAX_ATLETAS + 200) mal(400, 'Demasiados códigos');
      });
      return json(res, 200, leerLista()), true;
    }

    if (sub === 'presente' && partes.length === 4) {
      if (metodo !== 'POST') mal(405, 'Método no permitido');
      const b = await leerCuerpo(req, 1024);
      if (!idSeguro(b?.aid) || !(m.atletas || []).some(a => a.id === b.aid)) mal(404, 'No encuentro ese atleta');
      guardar(m, mm => {
        coachDe(mm).presentes[b.aid] = Date.now();
        const a = mm.atletas.find(x => x.id === b.aid);
        if (a.estado === 'no_presentado') delete a.estado; // llegó: ya no figura como no presentado
      });
      const a = m.atletas.find(x => x.id === b.aid);
      tiempo.emitir(id, { tipo: 'atleta', atleta: a });
      return json(res, 200, { ok: true, presente: m.privado.coach.presentes[b.aid], atleta: a }), true;
    }

    if (partes.length === 4 && metodo === 'PATCH') {
      const b = await leerCuerpo(req, 1024);
      if (!['aceptada', 'rechazada'].includes(b?.estado)) mal(400, 'Estado no válido');
      const previo = leerCoach(m).items.find(x => x.id === sub);
      if (!previo) mal(404, 'No encuentro esa declaración');
      if (previo.estado !== 'pendiente') mal(409, 'Esa declaración ya está resuelta');
      if (b.estado === 'aceptada') {
        const a = (m.atletas || []).find(x => x.id === previo.aid);
        const v = validarDeclaracion({ meet: m, atleta: a, lev: previo.lev, n: previo.n, kg: previo.kg, mesa: true });
        if (!v.ok) mal(409, v.motivo);
      }
      let item;
      guardar(m, mm => {
        item = coachDe(mm).items.find(x => x.id === sub);
        item.estado = b.estado;
        if (b.estado === 'aceptada') { const a = mm.atletas.find(x => x.id === item.aid); item.de = aplicarDeclaracion(a, item.lev, item.n, item.kg); anotar(mm, `${a.nombre}: ${item.lev} ${item.n + 1} · ${item.kg} kg aceptado por la mesa`); }
      });
      if (b.estado === 'aceptada') tiempo.emitir(id, { tipo: 'atleta', atleta: m.atletas.find(x => x.id === item.aid) });
      emitir(item);
      return json(res, 200, { ok: true, item: vistaItem(item) }), true;
    }
    mal(404, 'Ruta desconocida');
  };
}
