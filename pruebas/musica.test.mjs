// Puesto Música: cuándo suena la canción del último peso muerto (lógica pura) y lectura de enlaces de Spotify.
import assert from 'node:assert/strict';
import { decidirMusica } from '../web/js/nucleo/musica.js';
import { spotifyId, limpiarAtleta, fotoSubida } from '../web/js/nucleo/validar.js';

const ID = '4uLU6hMCjMI75M1A2tKUQC';
const meet = { atletas: [{ id: 'ana', cancion: { spotify: ID } }, { id: 'bea' }] };
const vt = (o = {}) => ({ hayAtleta: true, aid: 'ana', lev: 'D', intento: 3, estado: 'reloj', ...o });

// solo suena con el reloj corriendo en el 3.er peso muerto y si hay canción
assert.deepEqual(decidirMusica(vt(), meet), { accion: 'sonar', clave: 'ana_D_3', aid: 'ana', spotify: ID });
assert.equal(decidirMusica(vt({ estado: 'listo' }), meet), null, 'sin «Barra cargada» no suena');
assert.equal(decidirMusica(vt({ intento: 2 }), meet), null);
assert.equal(decidirMusica(vt({ lev: 'S' }), meet), null);
assert.equal(decidirMusica(vt({ aid: 'bea' }), meet), null, 'sin canción no hace nada');
assert.equal(decidirMusica(vt(), meet, null, new Set(['ana_D_3'])), null, 'no se repite');
// mientras suena: sigue con el reloj parado, se detiene con la decisión o al cambiar de atleta
const suena = { clave: 'ana_D_3', aid: 'ana' };
assert.equal(decidirMusica(vt({ estado: 'listo' }), meet, suena), null);
assert.deepEqual(decidirMusica(vt({ estado: 'decision' }), meet, suena), { accion: 'parar' });
assert.deepEqual(decidirMusica(vt({ aid: 'bea' }), meet, suena), { accion: 'parar' });
assert.deepEqual(decidirMusica(vt({ hayAtleta: false }), meet, suena), { accion: 'parar' });

// enlaces: solo el id; nada de URL arbitraria
for (const u of [`https://open.spotify.com/track/${ID}?si=x`, `https://open.spotify.com/intl-es/track/${ID}`, `https://open.spotify.com/embed/track/${ID}`, `spotify:track:${ID}`, ID]) assert.equal(spotifyId(u), ID, u);
for (const u of [`https://evil.com/track/${ID}`, `https://open.spotify.com.evil.com/track/${ID}`, `https://open.spotify.com/album/${ID}`, `${ID}x`, 'abc', '', null, 5]) assert.equal(spotifyId(u), '', String(u));
assert.deepEqual(limpiarAtleta({ id: 'ana', nombre: 'Ana', cancion: { spotify: `https://open.spotify.com/track/${ID}` } }).cancion, { spotify: ID });
assert.equal(limpiarAtleta({ id: 'ana', nombre: 'Ana', cancion: { spotify: 'https://evil.com' } }).cancion, undefined);
// foto subida: solo la ruta propia del atleta
assert.equal(limpiarAtleta({ id: 'ana', nombre: 'Ana', foto: '/api/meets/m1/foto/ana?v=0123abcd' }).foto, '/api/meets/m1/foto/ana?v=0123abcd');
assert.equal(fotoSubida('/api/meets/m1/foto/bea?v=0123abcd', 'ana'), '');
assert.equal(limpiarAtleta({ id: 'ana', nombre: 'Ana', foto: '/api/meets/m1/foto/ana?v=zz' }).foto, '');
console.log('musica ok');
