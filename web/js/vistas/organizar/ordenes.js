/* ============================================================
   OPENMEETS — Órdenes rápidas del meet abierto (paleta de comandos): ir a una pestaña, buscar atletas y modificar con el lenguaje corto
   («peso lucía 62,5», «rack banca juan 4», «intento 2 juan 220», «válido», «grupo B», «reloj 3:00», «escena clasificación»…).
   Cada orden usa lo mismo que la interfaz: st.ponerAtleta (validación y guardado en cola), las funciones de competencia.js, la mesa y la regie.
   Los permisos son los de la pestaña: si tu rol no ve la pestaña, la orden no está disponible (el servidor además lo exige).
   ============================================================ */

import { t } from '../../i18n.js';
import { api } from '../../api.js';
import { registro, DESTINOS } from '../../nucleo/comandos.js';
import * as C from '../../nucleo/competencia.js';
import { revisarCategoria } from '../../nucleo/inscripcion.js';
import { clonar, numero } from '../../util.js';
import { toast } from '../../ui.js';
import { sesionesDe, gruposDe } from './logica.js';

const ATAJO_IR = { panel: 'g p', mesa: 'g m', pesaje: 'g e', racks: 'g c', regie: 'g t', resultados: 'g r', atletas: 'g a', datos: 'g d', jueces: 'g j', flights: 'g f', herramientas: 'g h' };
const LEV = { S: 'Sentadilla', B: 'Banca', D: 'Peso muerto' };
const kg = n => numero(n, { max: 2 });
const falla = m => { throw new Error(m); };

/** Registra las órdenes del meet `st`; devuelve la función que las quita al salir del meet. */
export function ordenesDe(st) {
  const tabs = () => st.tabsVisibles?.() || [];
  const puede = (...ids) => ids.some(id => tabs().includes(id));
  const atleta = id => st.atletas().find(a => a.id === id) || falla(t('Ese atleta ya no está en el meet.'));
  const mesa = () => (st.tab === 'mesa' && st.mesa) || falla(t('Ve a la Mesa para usar esta orden.'));

  /** Cambia un atleta como lo hace la interfaz (st.ponerAtleta) y deja «Deshacer». */
  function cambiar(a, aviso, aplicar, { publicar = false } = {}) {
    const antes = clonar(a);
    aplicar();
    st.ponerAtleta(a);
    if (publicar && st.tab === 'mesa') st.mesa?.publicar?.();
    toast(aviso, { tipo: 'ok', deshacer: () => { st.ponerAtleta(antes); if (publicar && st.tab === 'mesa') st.mesa?.publicar?.(); } });
  }
  const conDeshacer = (texto, deshacer) => toast(texto, { tipo: 'ok', deshacer });

  const ejecutores = {
    peso(i) {
      const a = atleta(i.atleta.id), p = i.valor;
      if (!(p >= 20 && p <= 300)) falla(t('Escribe un peso entre 20 y 300 kg.'));
      const r = revisarCategoria(st.meet.federacion || 'IPF', a, p);
      cambiar(a, t('{nombre} pesa {kg} kg.', { nombre: a.nombre, kg: kg(p) }), () => {
        Object.assign(a, { peso: p, clase: r.estado === 'cambia' ? a.clase : r.clase, pesaje: { hora: Date.now(), por: a.pesaje?.por || '', equipo: !!a.pesaje?.equipo, licencia: !!a.pesaje?.licencia } });
      });
      if (r.estado === 'cambia') toast(t('{nombre} pesa {kg} kg: corresponde a otra categoría y no se movió. Cámbiala en Pesaje.', { nombre: a.nombre, kg: kg(p) }), { tipo: 'info' });
    },
    rack(i) {
      const a = atleta(i.atleta.id), v = Math.round(i.valor);
      if (i.lev === 'D') falla(t('El peso muerto no usa rack.'));
      if (!(v >= 0 && v <= 99)) falla(t('La altura del rack va de 0 a 99.'));
      cambiar(a, t('Rack de {nombre} ({l}): {n}.', { nombre: a.nombre, l: t(LEV[i.lev]), n: v }), () => { a.rack = { ...(a.rack || {}), [i.lev]: v }; });
    },
    apertura(i) { return intento({ ...i, n: 1 }); },
    intento(i) { return intento(i); },
    marca(i) { mesa().marcar(i.r); },
    grupo(i) {
      const f = mesa().contexto();
      if (!gruposDe(st.atletas(), f.plataforma, f.sesion).includes(i.valor)) falla(t('No hay grupo {g} en esta sesión. Hay: {l}.', { g: i.valor, l: gruposDe(st.atletas(), f.plataforma, f.sesion).join(', ') || '—' }));
      conDeshacer(t('Mesa en el grupo {g}.', { g: i.valor }), st.mesa.ponerContexto({ grupo: i.valor }));
    },
    sesion(i) {
      const f = mesa().contexto();
      if (!sesionesDe(st.atletas(), f.plataforma).includes(i.valor)) falla(t('No hay sesión {s} en esta tarima.', { s: i.valor }));
      conDeshacer(t('Mesa en la sesión {s}.', { s: i.valor }), st.mesa.ponerContexto({ sesion: i.valor }));
    },
    lev(i) { mesa(); conDeshacer(t('Mesa en {l}.', { l: t(LEV[i.valor]) }), st.mesa.ponerContexto({ lev: i.valor })); },
    tarima(i) { mesa(); conDeshacer(t('Mesa en {p}.', { p: i.valor }), st.mesa.ponerContexto({ plataforma: i.valor })); },
    reloj(i) { const des = mesa().reloj[i.modo](i.seg); conDeshacer(i.texto, des); },
    async escena(i) {
      if (!st.regie) await st.irA('regie');
      const antes = st.regie.actual();
      st.regie.elegir(i.valor);
      conDeshacer(i.texto, () => st.regie.ajustar({ modo: antes.modo, escena: antes.escena, dur: antes.dur }));
    },
    async 'modo-regie'(i) {
      if (!st.regie) await st.irA('regie');
      const antes = st.regie.actual();
      st.regie.modo(i.valor);
      conDeshacer(i.texto, () => st.regie.ajustar({ modo: antes.modo, escena: antes.escena, dur: antes.dur }));
    },
    ir(i) {
      const d = DESTINOS.find(x => x.id === i.valor);
      if (d.tab && tabs().includes(d.tab)) return st.irA(d.tab);
      if (d.ruta) return st.ctx.app.navegar(d.ruta);
      falla(t('No hay acceso a {d}.', { d: t(d.texto) }));
    },
    async 'nuevo-atleta'() { await st.irA('atletas'); st.atletasUI?.nuevo?.(); },
    exportar() { descargarCsv(st.id); },
    async informe() { (await import('./informe.js')).abrirInforme(st); },
  };

  /** Intento n (apertura = 1.º): mismas reglas que la mesa (peso mínimo, un solo cambio a la baja, no se toca lo ya juzgado). */
  function intento(i) {
    const a = atleta(i.atleta.id), n = i.n - 1, x = a.intentos?.[i.lev]?.[n];
    if (!x) falla(t('{nombre} no tiene {n}.º intento de {l}.', { nombre: a.nombre, n: i.n, l: t(LEV[i.lev]) }));
    if (x.r !== null && x.r !== undefined) falla(t('Ese intento ya está juzgado.'));
    if (!(i.valor >= 0 && i.valor <= 1000)) falla(t('Escribe un peso válido.'));
    const bloqueo = C.bloqueoCambioPeso(x, i.valor, C.pesoMinimo(a, i.lev, n));
    if (bloqueo) falla(bloqueo);
    cambiar(a, t('{nombre}: {n}.º de {l} a {kg} kg.', { nombre: a.nombre, n: i.n, l: t(LEV[i.lev]), kg: kg(i.valor) }), () => C.cambiarPeso(x, i.valor), { publicar: true });
  }

  const necesita = {   // acción → pestañas que la permiten (el rol decide); `enMesa`: solo con la Mesa a la vista
    peso: ['pesaje'], rack: ['racks'], apertura: ['pesaje', 'atletas'], intento: ['mesa'], marca: ['mesa'], grupo: ['mesa'], sesion: ['mesa'], lev: ['mesa'], tarima: ['mesa'], reloj: ['mesa'],
    escena: ['regie'], 'modo-regie': ['regie'], 'nuevo-atleta': ['atletas'], informe: ['resultados', 'herramientas'],
  };
  const SOLO_MESA = new Set(['marca', 'grupo', 'sesion', 'lev', 'tarima', 'reloj']);
  const disponible = i => {
    if (i.accion === 'ir') { const d = DESTINOS.find(x => x.id === i.valor); return d?.ruta || tabs().includes(d?.tab) ? '' : t('{d} no está disponible para tu rol en este meet.', { d: t(d?.texto || '') }); }
    const req = necesita[i.accion];
    if (req && !puede(...req)) return t('Tu rol no puede hacer esto.');
    if (SOLO_MESA.has(i.accion) && st.tab !== 'mesa') return t('Ve a la Mesa para usar esta orden.');
    return '';
  };

  const nav = DESTINOS.filter(d => d.tab).map(d => ({
    id: `meet:ir:${d.tab}`, grupo: 'ir', titulo: t('Ir a {d}', { d: t(d.texto) }), icono: 'flecha-der', palabras: d.alias, atajo: ATAJO_IR[d.tab], vista: t('Este meet'),
    activo: () => tabs().includes(d.tab), ejecutar: () => st.irA(d.tab),
  }));
  const acciones = [
    { id: 'meet:nuevo-atleta', grupo: 'acciones', titulo: t('Nuevo atleta'), icono: 'plus', palabras: ['crear', 'añadir', 'agregar', 'add', 'new', 'athlete'], activo: () => puede('atletas'), ejecutar: () => ejecutores['nuevo-atleta']() },
    { id: 'meet:exportar', grupo: 'acciones', titulo: t('Exportar resultados (CSV)'), icono: 'descargar', palabras: ['descargar', 'export', 'csv', 'excel'], ejecutar: () => ejecutores.exportar() },
    { id: 'meet:informe', grupo: 'acciones', titulo: t('Informe oficial (PDF)'), icono: 'documento', palabras: ['informe', 'report', 'pdf', 'acta'], activo: () => puede('resultados', 'herramientas'), ejecutar: () => ejecutores.informe() },
  ];
  const atletas = () => st.atletas().filter(a => a && !a.eliminado).map(a => ({
    id: `atleta:${a.id}`, grupo: 'atletas', icono: 'usuario', titulo: a.nombre || '—', palabras: [a.club || '', a.division || '', a.lote ? `#${a.lote}` : ''],
    sub: [a.lote ? `#${a.lote}` : '', a.club, a.clase ? C.textoClase(a.clase) : ''].filter(Boolean).join(' · '),
    ejecutar: async () => {
      if (st.tab === 'pesaje' && st.pesajeUI?.elegir) return st.pesajeUI.elegir(a.id);
      if (puede('atletas')) { await st.irA('atletas'); return st.atletasUI?.editar?.(a.id); }
      return st.ctx.app.navegar(`/meets/${encodeURIComponent(st.id)}/atleta/${encodeURIComponent(a.id)}`);
    },
  }));

  const quitar = [
    registro.registrar([...nav, ...acciones]),
    registro.registrarFuente(atletas),
    registro.registrarOrdenes({ ejecutores, disponible, contexto: () => ({ atletas: st.atletas().filter(a => a && !a.eliminado).map(a => ({ id: a.id, nombre: a.nombre || '' })), plataformas: st.plataformas(), lev: st.mesa?.contexto?.().lev }) }),
  ];
  return () => quitar.forEach(f => f());
}

/** Descarga los resultados igual que el cierre del meet (un enlace con `download`: en la nube lo atiende nube/descargas). */
function descargarCsv(id) {
  const a = Object.assign(document.createElement('a'), { href: api.urlResultadosCsv(id), download: `${id}-resultados.csv` });
  a.dataset.externo = ''; document.body.append(a); a.click(); a.remove();
}
