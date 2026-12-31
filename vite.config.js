import fs from 'node:fs';
import { defineConfig } from 'vite';

// printed papers that have been supplied as pictures (public/assets/textures/wrapping/*.webp); the others are drawn in code
const dir = new URL('./public/assets/textures/wrapping/', import.meta.url), papers = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.webp')) : [];
export default defineConfig({
  base: './',
  define: { __PAPER_FILES__: JSON.stringify(papers) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
});
