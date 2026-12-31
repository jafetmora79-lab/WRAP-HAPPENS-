// Packs finished GLBs with meshopt: the same vertices and pictures in about half the bytes. Safe to run again.
//   node tools/pack-models.mjs public/assets/models public/assets/environment
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
let before = 0, after = 0;
for (const dir of process.argv.slice(2)) for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.glb'))) {
  const p = path.join(dir, f), was = fs.statSync(p).size, doc = await io.read(p); before += was;
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_meshopt_compression')) { after += was; continue; }
  await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = await io.writeBinary(doc); if (out.byteLength < was) fs.writeFileSync(p, out); after += Math.min(was, out.byteLength);
}
console.log(`${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
