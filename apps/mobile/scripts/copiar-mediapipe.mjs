// Copia o runtime web do MediaPipe e o modelo do rosto para public/mediapipe,
// de onde o navegador os carrega (sem depender de CDN de terceiros).
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const pacote = dirname(require.resolve('@mediapipe/tasks-vision'));
const destino = join(raiz, 'public', 'mediapipe');

mkdirSync(join(destino, 'wasm'), { recursive: true });
// O bundle ESM é carregado pelo navegador direto (o Metro não aceita o import() dinâmico dele).
copyFileSync(join(pacote, 'vision_bundle.mjs'), join(destino, 'vision_bundle.mjs'));
for (const arquivo of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(join(pacote, 'wasm', arquivo), join(destino, 'wasm', arquivo));
}
copyFileSync(
  join(raiz, 'modules', 'medicao', 'ios', 'recursos', 'face_landmarker.task'),
  join(destino, 'face_landmarker.task'),
);
console.log('MediaPipe copiado para public/mediapipe');
