// Contrato de la adaptación móvil/PC (CSS): barra fija con alto conocido, pestañas pegajosas debajo de ella y barra inferior en móvil.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WEB } from '../scripts/precarga.mjs';

const css = n => readFileSync(join(WEB, 'css', n + '.css'), 'utf8');
const html = readFileSync(join(WEB, 'index.html'), 'utf8');
const base = css('base');

assert.match(html, /viewport-fit=cover/, 'safe-area en iOS necesita viewport-fit=cover');
assert.match(base, /touch-action:\s*manipulation/, 'sin touch-action los toques pierden 300 ms');
assert.match(base, /\.marca \{[^}]*white-space: nowrap/, 'el logotipo no puede partirse en dos líneas');
// La barra de arriba mide 56 px de fila + 44 px de navegación + 2 bordes = 102 px; --barra-alto debe decir lo mismo.
assert.match(base, /\.barra-fila \{[^}]*height: 56px/);
assert.match(base, /--barra-alto: calc\(102px \+ env\(safe-area-inset-top\)\)/);
assert.match(base, /@media \(max-width: 720px\) \{[^@]*--nav-bajo: calc\(60px[\s\S]*?\.nav \{ position: fixed/, 'en móvil la navegación va abajo');
// Ninguna pestaña/barra pegajosa puede pegarse a top:0 (quedaría detrás de la barra fija).
for (const n of ['organizar', 'publico']) {
  for (const [, regla] of css(n).matchAll(/([^{}]+)\{([^}]*position:\s*sticky[^}]*)\}/g)) {
    if (/top:\s*0[;\s}]/.test(regla)) assert.fail(`${n}.css: «${regla.trim().slice(0, 60)}» se pega a top:0 bajo la barra; usa var(--barra-alto)`);
  }
}
// Lo fijo de abajo se levanta sobre la barra inferior.
assert.match(css('componentes'), /\.toasts \{[^}]*var\(--nav-bajo/);
assert.match(css('organizar'), /\.org-barra-guardar \{[^}]*bottom: var\(--nav-bajo/);
console.log('responsive-css ok');
