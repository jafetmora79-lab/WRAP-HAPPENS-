// Shrinks GLBs for the web: textures -> WebP, geometry quantised, unused rigs dropped.
//   node tools/optimize-models.mjs <in.glb> <out.glb> [textureSize=1024] [--keep-rig] [--triangles=12000]
// or, for every file in a folder:  node tools/optimize-models.mjs <inDir> <outDir> [size]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, resample, textureCompress, weld, simplify } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const keepRig = args.includes('--keep-rig');
const triangles = Number(args.find((a) => a.startsWith('--triangles='))?.split('=')[1]) || 0;      // for exports that skipped the remesh step
const [input, output, size = '1024'] = args.filter((a) => !a.startsWith('--'));
if (!input || !output) { console.error('usage: optimize-models.mjs <in> <out> [size] [--keep-rig]'); process.exit(1); }

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

async function run(src, dst) {
  const doc = await io.read(src);
  const root = doc.getRoot();
  if (!keepRig) {
    root.listAnimations().forEach((a) => a.dispose());
    root.listNodes().forEach((n) => n.setSkin(null));
    root.listSkins().forEach((s) => s.dispose());
    for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives())
      for (const s of p.listSemantics()) if (/^(JOINTS|WEIGHTS)/.test(s)) p.setAttribute(s, null);
  }
  if (triangles) {
    let n = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) n += (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3;
    if (n > triangles) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: triangles / n, error: Number(args.find((a) => a.startsWith('--error='))?.split('=')[1]) || 0.02 }));
  }
  const px = Number(size);
  await doc.transform(
    dedup(), weld(), resample(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality: 86, slots: /baseColor|emissive/i }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px / 2, px / 2], quality: 80, slots: /normal|metallic|occlusion/i }),
    quantize(),
  );
  await io.write(dst, doc);
  console.log(path.basename(dst), (fs.statSync(src).size / 1048576).toFixed(1) + 'MB ->', (fs.statSync(dst).size / 1024).toFixed(0) + 'KB');
}

if (fs.statSync(input).isDirectory()) {
  fs.mkdirSync(output, { recursive: true });
  await Promise.all(fs.readdirSync(input).filter((f) => f.endsWith('.glb')).map((f) => run(path.join(input, f), path.join(output, f))));
} else await run(input, output);
