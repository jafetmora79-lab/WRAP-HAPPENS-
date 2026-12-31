// Packs dist/ into one HTML file that runs by double-clicking it, with no server.   npm run standalone
import fs from 'node:fs';
import path from 'node:path';
const dist = new URL('../dist/', import.meta.url).pathname, out = process.argv[2] || new URL('../standalone/', import.meta.url).pathname;
const mime = { glb: 'model/gltf-binary', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', jpg: 'image/jpeg', woff2: 'font/woff2', ogg: 'audio/ogg', json: 'application/json' };
const uri = (f) => `data:${mime[path.extname(f).slice(1)] || 'application/octet-stream'};base64,${fs.readFileSync(f).toString('base64')}`;
// artwork used by several rules is embedded once, as a variable, and referred to from everywhere else
const share = (c) => { const seen = {}; c = c.replace(/url\(([^)]+\.(?:svg|webp))\)/g, (m, u) => { seen[u] ??= `--art${Object.keys(seen).length}`; return `var(${seen[u]})`; }); return `:root{${Object.entries(seen).map(([u, v]) => `${v}:url(${u})`).join(';')}}` + c; };
let html = fs.readFileSync(dist + 'index.html', 'utf8').replace(/(<img src=")\.\/(assets\/ui\/logo\.svg)/, (_, a, f) => a + uri(dist + f)), js = '', css = '';
html = html.replace(/<script[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, f) => { js += fs.readFileSync(dist + f, 'utf8'); return ''; }).replace(/<link[^>]*rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, f) => { css += share(fs.readFileSync(dist + f, 'utf8')).replace(/url\(([^)]+)\)/g, (m, u) => { u = u.replace(/["']/g, ''); return u.startsWith('data:') ? m : `url(${uri(path.join(dist, path.dirname(f), u))})`; }); return ''; }).replace(/<link[^>]*modulepreload[^>]*>/g, '');
const files = {}; for (const f of fs.readdirSync(dist + 'assets', { recursive: true })) { const p = path.join(dist, 'assets', f); if (/\.(glb|png|webp|jpg|ogg)$/.test(f)) files[`assets/${f.split(path.sep).join('/')}`] = uri(p); }
// Browsers refuse to read neighbouring files from disk, so requests for the game's own assets are answered from memory.
const shim = `(() => { const A = ${JSON.stringify(files)}, key = (u) => String(u).match(/assets\\/(?:models|environment|audio|textures)\\/.*$/)?.[0], real = window.fetch.bind(window);
window.fetch = (u, o) => { const k = typeof u === 'string' && !/^(data|blob):/.test(u) ? key(u) : null; if (!k) return real(u, o); if (!A[k]) return Promise.resolve(new Response(null, { status: 404 })); const b = atob(A[k].split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return Promise.resolve(new Response(a)); };
const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...d, set(v) { const k = /^(data|blob):/.test(v) ? null : key(v); d.set.call(this, (k && A[k]) || v); } }); })();`;
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
html = html.replace('</head>', () => `<style>${css}</style></head>`).replace('</body>', () => `<script>${safe(shim)}</script><script type="module">${safe(js)}</script></body>`);
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'wrap-happens.html'), html); console.log(`wrap-happens.html ${(html.length / 1048576).toFixed(1)} MB, ${Object.keys(files).length} assets inside`);
