/* ============================================================
   OPENMEETS — Enlace de transmisión → algo incrustable. Puro: no toca el DOM ni la red; nunca ejecuta nada del enlace.
   resolverEnvivo(enlace, { host, mudo, hls }) → { ok, tipo: 'iframe'|'video', proveedor, src, aviso? } | { ok: false, motivo }
   Solo https; http únicamente hacia la red local (cámaras/OBS en LAN).
   ============================================================ */

const ID_YT = /^[\w-]{11}$/;
const CANAL = /^[A-Za-z0-9_]{2,40}$/;
const VIDEO_DIRECTO = /\.(mp4|webm|ogv|mov|m3u8)$/i;
const LAN = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[\w-]+\.local|\[::1\])$/i;
const RESERVADAS_TW = new Set(['videos', 'directory', 'downloads', 'settings', 'p', 'search', 'jobs', 'turbo', 'store']);
const RESERVADAS_KICK = new Set(['categories', 'video', 'search', 'browse', 'dashboard']);

const ko = motivo => ({ ok: false, motivo });
const en = (host, ...dominios) => dominios.some(d => host === d || host.endsWith(`.${d}`));

/** Quita www./m. y pasa a minúsculas. */
const limpio = h => h.toLowerCase().replace(/^(www|m|web|mobile)\./, '');

export function resolverEnvivo(enlace, { host = 'localhost', mudo = true, hls = false } = {}) {
  let u;
  try { u = new URL(String(enlace || '').trim()); } catch { return ko('El enlace no es una dirección válida.'); }
  const lan = LAN.test(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && lan)) return ko('Solo se aceptan enlaces https (http solo en la red local).');
  const h = limpio(u.hostname), partes = u.pathname.split('/').filter(Boolean);
  const m01 = mudo ? '1' : '0';

  if (en(h, 'youtube.com', 'youtube-nocookie.com') || h === 'youtu.be') {
    const id = h === 'youtu.be' ? partes[0]
      : ['live', 'shorts', 'embed', 'v'].includes(partes[0]) ? partes[1] : u.searchParams.get('v');
    if (!ID_YT.test(id || '')) return ko('Ese enlace de YouTube no apunta a un vídeo o directo concreto (los canales y listas no se pueden incrustar; usa el enlace del directo).');
    return { ok: true, tipo: 'iframe', proveedor: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=${m01}&playsinline=1&rel=0`, aviso: 'Si el organizador bloqueó la incrustación, YouTube mostrará un error: abre el enlace en otra pestaña.' };
  }
  if (en(h, 'twitch.tv')) {
    if (h === 'clips.twitch.tv' && partes[0]) return { ok: true, tipo: 'iframe', proveedor: 'Twitch', src: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(partes[0])}&parent=${encodeURIComponent(host)}&autoplay=true&muted=${!!mudo}` };
    const p = h === 'player.twitch.tv' ? Object.fromEntries(u.searchParams) : null;
    const vid = p?.video || (partes[0] === 'videos' && /^\d+$/.test(partes[1] || '') ? `v${partes[1]}` : '');
    const canal = p?.channel || (CANAL.test(partes[0] || '') && !RESERVADAS_TW.has(partes[0].toLowerCase()) ? partes[0] : '');
    if (!vid && !canal) return ko('Ese enlace de Twitch no apunta a un canal o vídeo.');
    return { ok: true, tipo: 'iframe', proveedor: 'Twitch', src: `https://player.twitch.tv/?${vid ? `video=${encodeURIComponent(vid)}` : `channel=${encodeURIComponent(canal)}`}&parent=${encodeURIComponent(host)}&autoplay=true&muted=${!!mudo}` };
  }
  if (en(h, 'facebook.com', 'fb.watch', 'fb.com')) {
    return { ok: true, tipo: 'iframe', proveedor: 'Facebook', src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.href)}&show_text=false&autoplay=true&mute=${m01}`, aviso: 'Facebook solo deja incrustar vídeos y directos públicos.' };
  }
  if (en(h, 'kick.com')) {
    const canal = partes[0];
    if (!CANAL.test(canal || '') || RESERVADAS_KICK.has(canal.toLowerCase())) return ko('Ese enlace de Kick no apunta a un canal.');
    return { ok: true, tipo: 'iframe', proveedor: 'Kick', src: `https://player.kick.com/${encodeURIComponent(canal)}?autoplay=true&muted=${!!mudo}` };
  }
  if (VIDEO_DIRECTO.test(u.pathname)) {
    if (/\.m3u8$/i.test(u.pathname) && !hls) return ko('Este navegador no reproduce directamente listas .m3u8 (HLS). Usa Safari, un enlace de YouTube/Twitch o un .mp4.');
    return { ok: true, tipo: 'video', proveedor: 'Vídeo', src: u.href };
  }
  return { ok: true, tipo: 'iframe', proveedor: u.hostname, src: u.href, aviso: 'Página externa: si no se ve, el sitio no permite incrustarse. Prueba con un enlace de YouTube, Twitch o un vídeo directo.' };
}
