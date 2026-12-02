// Arreglos de la prueba de un meet completo: récord marcado a mano, conteo de récords, estado unificado, clases, ritmo, podio y final de tarima.
import assert from 'node:assert/strict';
import * as R from '../web/js/nucleo/records.js';
import * as C from '../web/js/nucleo/competencia.js';
import { estadoMeet } from '../web/js/nucleo/calculo.js';
import { ritmoDe } from '../web/js/nucleo/horarios.js';
import { necesitaPodio } from '../web/js/nucleo/federacion.js';
import { momentoTarima } from '../web/js/vistas/pantalla-datos.js';
import { revisarCategoria } from '../web/js/nucleo/inscripcion.js';

const it = (kg, r = null, rec = false) => ({ kg, r, rec, alFinal: false });
const ana = (S, o = {}) => C.nuevoAtleta({ id: 'a1', nombre: 'Ana', sexo: 'F', clase: '63', peso: 62, intentos: { S, B: [it(60, 1), it(0), it(0)], D: [it(100, 1), it(0), it(0)] }, ...o });
const meet = { id: 'm1', nombre: 'Copa', federacion: 'IPF', fecha: '2999-01-01' };

// 2. Récord nacional marcado y juzgado válido con la tabla vacía: queda registrado (por homologar)
{
  const tabla = [];
  const antes = ana([it(100, null, 'nacional'), it(0), it(0)]);
  const despues = ana([it(100, 1, 'nacional'), it(0), it(0)]);
  const h = R.registrarAutomaticos(tabla, meet, antes, despues);
  assert.equal(h.length, 1); assert.equal(tabla[0].nivel, 'nacional'); assert.equal(tabla[0].kg, 100); assert.equal(tabla[0].clase, '-63'); assert.equal(tabla[0].homologado, false);
  assert.equal(R.registrarAutomaticos(tabla, meet, despues, despues).length, 0, 'no se repite');
  assert.equal(R.registrarAutomaticos([], meet, antes, ana([it(100, 1), it(0), it(0)])).length, 0, 'sin marca no hay récord');
  assert.equal(R.registrarAutomaticos(tabla, meet, antes, ana([it(90, 1, 'nacional'), it(0), it(0)])).length, 0, 'no pisa un récord mayor');
}
// 3. «Récords» del resumen = intentos de récord válidos, no la mejor marca de cada categoría
{
  const r = C.resumenMeet([ana([it(100, 1, 'nacional'), it(0), it(0)]), ana([it(90, 1), it(0), it(0)], { id: 'a2', sexo: 'M', clase: '-83' })], 'GL', meet);
  assert.equal(r.records, 1);
}
// 4. Estado unificado
{
  const a = (r1, r2) => ana([it(100, r1), it(105, r2), it(0)], { levantes: ['S'] });
  assert.equal(estadoMeet({ ...meet, atletas: [a(null, null)] }), 'programada');
  assert.equal(estadoMeet({ ...meet, atletas: [a(1, null)] }), 'en-vivo');
  assert.equal(estadoMeet({ ...meet, atletas: [a(1, -1)] }), 'terminada');
  assert.equal(estadoMeet({ ...meet, cerrado: true, atletas: [a(null, null)] }), 'terminada');
}
// 5. Clases: «83» e «-83» son la misma; el pesaje no dice que es otra categoría
assert.deepEqual(['83', '83 kg', '-83', '+120', '120+', 'Todas'].map(C.normalizarClase), ['-83', '-83', '-83', '120+', '120+', 'Todas']);
assert.equal(revisarCategoria('IPF', { sexo: 'M', clase: '83', division: 'Open' }, 82).estado, 'igual');
// 15. Etiqueta de categoría única
assert.equal(C.etiquetaCategoria('Open', 'F', '-63'), 'Open · Mujeres −63 kg'); assert.equal(C.etiquetaCategoria('Open', 'M', '120+'), 'Open · Hombres 120+ kg');
// 8. Sin totales no hay «Para el podio»
{
  const yo = ana([it(100, null), it(0), it(0)], { levantes: ['S'] }), otra = ana([it(90, null), it(0), it(0)], { id: 'a2', nombre: 'Bea', levantes: ['S'] });
  assert.equal(necesitaPodio([yo, otra], yo, 'S'), null);
  const con = ana([it(90, 1), it(0), it(0)], { id: 'a2', nombre: 'Bea', levantes: ['S'] });
  assert.ok(necesitaPodio([yo, con], yo, 'S'));
}
// 13. Ritmo real desde la actividad del meet (los intentos no guardan ts)
{
  const atletas = Array.from({ length: 8 }, (_, k) => ana([it(100, 1), it(0), it(0)], { id: `x${k}`, nombre: `At ${k}` }));
  const actividad = atletas.map((a, k) => ({ ts: 1e9 + k * 40000, texto: `${a.nombre}: sentadilla 1 · 100 kg · válido` }));
  assert.equal(ritmoDe({ atletas, actividad }), 40);
  assert.equal(ritmoDe({ atletas }), 60);
}
// 11. Último intento: la tarima mantiene la decisión visible durante la ventana de revelado
{
  const fin = ana([it(100, 1), it(0), it(0)], { levantes: ['S'] });
  const vivo = { lev: 'S', actual: null, juzgado: { aid: 'a1', nombre: 'Ana', kg: 100, n: 0 }, luces: { izq: 'blanca', cen: 'blanca', der: 'blanca', resultado: 1 }, lucesTs: 1000 };
  assert.equal(momentoTarima({ atletas: [fin] }, vivo, '', 3000).tipo, 'atleta');
  assert.equal(momentoTarima({ atletas: [fin] }, vivo, '', 30000).tipo, 'meet');
}
console.log('arreglos-meet-completo: ok');
