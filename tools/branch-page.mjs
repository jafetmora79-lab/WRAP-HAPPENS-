// Makes the game playable when GitHub Pages is set to "Deploy from a branch", which serves this repository as it is, unbuilt.
// Copies the built script, styles, fonts and interface artwork to play/; models and textures are read from public/.   npm run branch-page
import fs from 'node:fs';
import path from 'node:path';
const at = (p) => new URL(`../${p}`, import.meta.url).pathname, dist = at('dist/'), out = at('play/');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out + 'assets', { recursive: true });
for (const f of fs.readdirSync(dist + 'assets')) if (/\.(js|css|woff2?)$/.test(f)) fs.copyFileSync(path.join(dist, 'assets', f), path.join(out, 'assets', f));
fs.cpSync(dist + 'assets/ui', out + 'assets/ui', { recursive: true });                 // the stylesheet looks for its artwork beside itself
const html = fs.readFileSync(dist + 'index.html', 'utf8').replace(/(src|href)="\.\/(assets\/[^"]+)"/g, '$1="../play/$2"').replace('<head>', '<head>\n  <base href="../public/">');
fs.writeFileSync(out + 'index.html', html); console.log('play/ is up to date');
