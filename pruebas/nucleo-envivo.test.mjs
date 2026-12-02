// Enlace de transmisión → incrustable: YouTube, Twitch, Facebook, Kick, vídeo directo, genérico y rechazos.
import assert from 'node:assert/strict';
const { resolverEnvivo: r } = await import(new URL('../web/js/nucleo/envivo.js', import.meta.url).href);
const yt = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&playsinline=1&rel=0';
for (const e of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5', 'https://youtu.be/dQw4w9WgXcQ?si=x', 'https://www.youtube.com/live/dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/embed/dQw4w9WgXcQ']) assert.equal(r(e).src, yt, e);
assert.match(r('https://youtu.be/dQw4w9WgXcQ', { mudo: false }).src, /mute=0/);
assert.equal(r('https://www.youtube.com/@canal').ok, false);
assert.equal(r('https://www.youtube.com/watch?v=corto').ok, false);

assert.equal(r('https://www.twitch.tv/OpenMeets', { host: 'x.app' }).src, 'https://player.twitch.tv/?channel=OpenMeets&parent=x.app&autoplay=true&muted=true');
assert.match(r('https://twitch.tv/videos/12345', { host: 'x.app' }).src, /video=v12345&parent=x\.app/);
assert.equal(r('https://www.twitch.tv/directory').ok, false);

assert.equal(r('https://www.facebook.com/user/videos/123').src, 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent('https://www.facebook.com/user/videos/123') + '&show_text=false&autoplay=true&mute=1');
assert.equal(r('https://kick.com/canal1').src, 'https://player.kick.com/canal1?autoplay=true&muted=true');

assert.deepEqual([r('https://a.com/v.mp4').tipo, r('https://a.com/v.webm?x=1').tipo], ['video', 'video']);
assert.equal(r('https://a.com/l.m3u8').ok, false);
assert.equal(r('https://a.com/l.m3u8', { hls: true }).tipo, 'video');
assert.equal(r('https://camara.com/pagina').tipo, 'iframe');
assert.ok(r('https://camara.com/pagina').aviso);

// seguridad: solo https, http solo en LAN, nada de javascript:/data:
for (const x of ['javascript:alert(1)', 'data:text/html,<b>', 'http://example.com/v.mp4', 'ftp://a.com/v.mp4', 'no es url', '', null]) assert.equal(r(x).ok, false, String(x));
for (const x of ['http://192.168.1.20:8080/v.mp4', 'http://10.0.0.5/stream', 'http://localhost:8889/cam', 'http://obs.local/live.mp4']) assert.equal(r(x).ok, true, x);
assert.equal(r('http://172.40.0.1/v.mp4').ok, false);
console.log('envivo ok');
