// Registro de comandos: búsqueda difusa, atajos (secuencias, campos de texto, conflictos) y lenguaje corto.
import assert from 'node:assert/strict';
const K = await import(new URL('../web/js/nucleo/comandos.js', import.meta.url).href);

// ---- difuso
assert.ok(K.puntuar('lucia', 'Lucía Ríos'), 'sin tildes');
assert.ok(K.puntuar('lcuia', 'Lucía Ríos'), 'transposición');
assert.ok(K.puntuar('rios lu', 'Lucía Ríos'), 'otro orden');
assert.equal(K.puntuar('xyz', 'Lucía Ríos'), null);
assert.ok(K.puntuar('pes', 'Ir a Pesaje').score > K.puntuar('pes', 'Impresora especial').score);
assert.deepEqual(K.segmentos('Pesaje', K.puntuar('pes', 'Pesaje').idx).map(s => [s.t, s.m]), [['Pes', true], ['aje', false]]);
assert.equal(K.textoAtajo('mod+k', { mac: true }), '⌘K');
assert.equal(K.textoAtajo('mod+k'), 'Ctrl+K');
assert.equal(K.textoAtajo(['s', 'espacio']), 'S / Espacio');
assert.equal(K.textoAtajo('g p'), 'G P');

// ---- registro: registrar / quitar / buscar
const R = K.crearRegistro();
let corrio = [];
const quitar = R.registrar([
  { id: 'ir:pesaje', grupo: 'ir', titulo: 'Ir a Pesaje', palabras: ['weigh-in'], atajo: 'g e', ejecutar: () => corrio.push('pesaje') },
  { id: 'ir:mesa', grupo: 'ir', titulo: 'Ir a Mesa', atajo: 'g m', ejecutar: () => corrio.push('mesa') },
  { id: 'paleta', grupo: 'acciones', titulo: 'Abrir la paleta', atajo: 'mod+k', ejecutar: () => corrio.push('paleta') },
  { id: 'ayuda', grupo: 'acciones', titulo: 'Atajos', atajo: '?', ejecutar: () => corrio.push('ayuda') },
]);
assert.equal(R.buscar('weigh').length, 1, 'busca por palabras clave');
assert.equal(R.buscar('pesage')[0].cmd.id, 'ir:pesaje', 'con una errata');
assert.ok(R.buscar('').length >= 2, 'sin texto: sugerencias');
assert.equal(R.buscar('', { recientes: ['ir:mesa'] })[0].grupo, 'recientes');

// ---- atajos
const ev = (key, o = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, ...o });
let ts = 1000;
const pulsar = (e, o = {}) => { const r = R.tecla(e, { ahora: (ts += 100), ...o }); if (r.comando) r.comando.ejecutar(); return r; };
assert.equal(pulsar(ev('g')).consumido, true, 'g arma la secuencia');
pulsar(ev('e')); assert.deepEqual(corrio, ['pesaje']);
pulsar(ev('g')); pulsar(ev('m')); assert.deepEqual(corrio, ['pesaje', 'mesa']);
corrio = [];
pulsar(ev('g'), { escribiendo: 'input' }); pulsar(ev('e'), { escribiendo: 'input' });
assert.deepEqual(corrio, [], 'no dispara escribiendo');
pulsar(ev('k', { ctrlKey: true }), { escribiendo: 'input' }); assert.deepEqual(corrio, ['paleta'], 'Ctrl+K sí, aun escribiendo');
pulsar(ev('k', { metaKey: true })); assert.equal(corrio.length, 2, '⌘K en Mac');
corrio = [];
pulsar(ev('?', { shiftKey: true })); assert.deepEqual(corrio, ['ayuda'], '? con Mayús implícita');
pulsar(ev('g')); ts += 2000; pulsar(ev('e')); assert.deepEqual(corrio, ['ayuda'], 'la secuencia caduca');
pulsar(ev('g')); pulsar(ev('e'), { bloqueado: true }); assert.deepEqual(corrio, ['ayuda'], 'no dispara con un diálogo abierto');
pulsar(ev('e', { ctrlKey: true })); assert.deepEqual(corrio, ['ayuda'], 'Ctrl+E no es E');

// una vista que se registra cede el prefijo «g» (Mesa: G = válido) y al salir lo devuelve
const sale = R.registrar([{ id: 'mesa:valido', grupo: 'acciones', titulo: 'Válido', atajo: 'g', vista: 'Mesa', ejecutar: () => corrio.push('valido') }]);
corrio = [];
assert.deepEqual(R.prefijosCedidos(), ['g']);
assert.equal(pulsar(ev('g')).consumido, false); assert.deepEqual(corrio, ['valido']);
pulsar(ev('e')); assert.deepEqual(corrio, ['valido'], 'g e no navega en la Mesa');
sale();
assert.equal(pulsar(ev('g')).consumido, true, 'sin la vista vuelve la secuencia');
R.tecla(ev('x'), { ahora: (ts += 100) });
// activo(): solo la vista visible
let visible = false;
R.registrar([{ id: 'v', grupo: 'acciones', titulo: 'V', atajo: 's', activo: () => visible, ejecutar: () => corrio.push('s') }]);
corrio = []; pulsar(ev('s')); assert.deepEqual(corrio, []); visible = true; pulsar(ev('s')); assert.deepEqual(corrio, ['s']);
// espacio no dispara sobre un botón; repetir solo si lo piden
R.registrar([{ id: 'sp', grupo: 'acciones', titulo: 'Esp', atajo: 'espacio', ejecutar: () => corrio.push('sp') }]);
corrio = []; pulsar(ev(' '), { boton: true }); assert.deepEqual(corrio, []); pulsar(ev(' ')); assert.deepEqual(corrio, ['sp']);
pulsar(ev(' ', { repeat: true })); assert.deepEqual(corrio, ['sp']);
// quitar
quitar();
assert.equal(R.buscar('pesaje').length, 0);

// ---- lenguaje corto
const atletas = [
  { id: 'a1', nombre: 'Lucía Ríos' }, { id: 'a2', nombre: 'Andrés Gómez' }, { id: 'a3', nombre: 'Juan Pérez' },
  { id: 'a4', nombre: 'Juan Pablo Soto' }, { id: 'a5', nombre: 'Sofía Mena' }, { id: 'a6', nombre: 'Valentina Cruz' },
];
const ctx = { atletas, plataformas: ['Tarima 1', 'Tarima 2'], lev: 'S' };
const uno = (txt, c = ctx) => { const r = K.interpretar(txt, c); assert.equal(r.length, 1, `${txt}: ${JSON.stringify(r)}`); return r[0]; };

let i = uno('peso lucía 62,5'); assert.deepEqual([i.accion, i.atleta.id, i.valor], ['peso', 'a1', 62.5]);
i = uno('rack andres 13'); assert.deepEqual([i.accion, i.atleta.id, i.valor, i.lev], ['rack', 'a2', 13, 'S']);
i = uno('rack banca andrés 4'); assert.deepEqual([i.lev, i.valor], ['B', 4]);
i = uno('apertura sentadilla sofia 150'); assert.deepEqual([i.accion, i.atleta.id, i.valor, i.lev, i.n], ['apertura', 'a5', 150, 'S', 1]);
i = uno('apertura peso muerto sofia 180'); assert.equal(i.lev, 'D');
i = uno('intento 2 lucia 220'); assert.deepEqual([i.accion, i.n, i.valor, i.atleta.id], ['intento', 2, 220, 'a1']);
i = uno('2.º de lucia 220,5'); assert.deepEqual([i.accion, i.n, i.valor], ['intento', 2, 220.5]);
i = uno('3o valentina 200'); assert.deepEqual([i.n, i.atleta.id], [3, 'a6']);
i = uno('segundo intento lucia 200'); assert.equal(i.n, 2);
i = uno('attempt 3 bench valentina 100'); assert.deepEqual([i.n, i.lev], [3, 'B']);
assert.equal(K.interpretar('intento 4 lucia 100', ctx)[0].error !== undefined, true, 'solo 3 intentos');
// ambiguo: «juan» resuelve al que se llama exactamente así; «lucía» sin otro Lucía también; dos Juan sin exacto piden elegir
const dosJuan = { ...ctx, atletas: [{ id: 'x', nombre: 'Juan Pérez' }, { id: 'y', nombre: 'Juan Pablo' }] };
const amb = K.interpretar('peso juan 80', dosJuan);
assert.equal(amb.length, 2); assert.ok(amb.every(x => x.ambiguo));
assert.equal(K.interpretar('peso zzzz 80', ctx)[0].error !== undefined, true, 'atleta inexistente');
assert.equal(K.interpretar('peso lucia', ctx)[0].error !== undefined, true, 'falta el número');
assert.equal(K.interpretar('peso lucia 62', { plataformas: [] })[0].error !== undefined, true, 'sin meet');
assert.equal(K.interpretar('peso muerto', ctx).length, 0, '«peso muerto» no es un peso');

assert.equal(uno('válido').accion, 'marca'); assert.equal(uno('válido').r, 1); assert.equal(uno('nulo').r, -1); assert.equal(uno('no lift').r, -1);
assert.equal(uno('grupo b').valor, 'B'); assert.equal(uno('group C').valor, 'C');
assert.equal(uno('levantamiento peso muerto').valor, 'D'); assert.equal(uno('lift bench').valor, 'B');
i = uno('reloj 3:00'); assert.deepEqual([i.modo, i.seg], ['fijar', 180]);
assert.equal(uno('reloj 90 s').seg, 90); assert.equal(uno('reloj 2 min').seg, 120); assert.equal(uno('reloj parar').modo, 'parar');
assert.equal(uno('escena clasificación').valor, 'clasif'); assert.equal(uno('escena podium').valor, 'podio'); assert.equal(uno('scene sponsors').valor, 'patro');
assert.deepEqual([uno('auto').accion, uno('auto').valor], ['modo-regie', 'auto']);
assert.equal(uno('tarima 2').valor, 'Tarima 2'); assert.equal(K.interpretar('tarima 7', ctx)[0].error !== undefined, true);
assert.equal(uno('buscar valentina').valor, 'valentina');
for (const [txt, id] of [['ir a pesaje', 'pesaje'], ['ir a mesa', 'mesa'], ['go to warmup', 'calentamiento'], ['ir a transmisión', 'transmision'], ['ir a resultados', 'resultados'], ['ir a panel', 'panel'], ['abrir ajustes', 'ajustes']]) assert.equal(uno(txt).valor, id, txt);
assert.equal(K.interpretar('ir a la luna', ctx).length, 0);
assert.equal(uno('tema oscuro').valor, 'oscuro'); assert.equal(uno('theme light').valor, 'claro');
assert.equal(uno('idioma en').valor, 'en'); assert.equal(uno('idioma es').valor, 'es');
assert.equal(uno('nuevo atleta').accion, 'nuevo-atleta'); assert.equal(uno('exportar resultados').accion, 'exportar'); assert.equal(uno('informe').accion, 'informe');
assert.equal(K.interpretar('hola qué tal', ctx).length, 0);

// registro.interpretar: el último que sabe ejecutar manda y «disponible» puede negar (rol sin acceso)
const R2 = K.crearRegistro();
const llamadas = [];
R2.registrarOrdenes({ contexto: () => ctx, ejecutores: { peso: x => llamadas.push(['peso', x.valor]), marca: x => llamadas.push(['marca', x.r]) }, disponible: x => (x.accion === 'marca' ? 'Solo en la Mesa' : '') });
let res = R2.interpretar('peso lucia 60');
assert.equal(res.length, 1); assert.equal(res[0].error, ''); res[0].ejecutar(); assert.deepEqual(llamadas, [['peso', 60]]);
res = R2.interpretar('válido'); assert.equal(res[0].ejecutar, null); assert.equal(res[0].error, 'Solo en la Mesa');
res = R2.interpretar('rack lucia 3'); assert.equal(res[0].ejecutar, null, 'sin ejecutor no hay botón');

console.log('comandos ok');
