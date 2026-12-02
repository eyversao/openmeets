// OpenMeets · puesto Música: cuándo suena la canción del último peso muerto de cada atleta. Pura (la prueba y la vista la comparten).
import { spotifyId } from './validar.js';

/** ¿El intento en tarima es el 3.º de peso muerto con el reloj corriendo (la mesa pulsó «Barra cargada»)? */
export const enUltimoPesoMuerto = vt => !!(vt?.hayAtleta && vt.lev === 'D' && vt.intento === 3);

/**
 * Qué hacer con la música. `vt` = vistaTarima(meet, vivo); `actual` = { clave, aid } de lo que suena ahora (o null); `hechas` = claves que ya sonaron.
 * → { accion: 'sonar', clave, aid, spotify } | { accion: 'parar' } | null
 */
export function decidirMusica(vt, meet, actual = null, hechas = new Set()) {
  if (actual && !(enUltimoPesoMuerto(vt) && vt.aid === actual.aid && vt.estado !== 'decision')) return { accion: 'parar' }; // decisión, otro atleta o ya no es su 3.er peso muerto
  if (actual) return null;
  if (!enUltimoPesoMuerto(vt) || vt.estado !== 'reloj') return null;
  const clave = `${vt.aid}_D_3`;
  const spotify = spotifyId((meet?.atletas || []).find(a => a.id === vt.aid)?.cancion?.spotify);
  return spotify && !hechas.has(clave) ? { accion: 'sonar', clave, aid: vt.aid, spotify } : null;
}
