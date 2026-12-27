import type { FaceLandmarker } from '@mediapipe/tasks-vision';

/** Arquivos copiados para public/ por scripts/copiar-mediapipe.mjs. */
const BASE = '/mediapipe';

type MediaPipeVision = typeof import('@mediapipe/tasks-vision');

/**
 * O bundle do MediaPipe tem um import() dinâmico que o Metro não aceita; por
 * isso ele é carregado pelo navegador como módulo ES, fora do empacotamento.
 */
const importarDoNavegador = new Function('url', 'return import(url)') as (url: string) => Promise<MediaPipeVision>;

export type Conexao = { start: number; end: number };

let carregando: Promise<FaceLandmarker> | null = null;
let conexoesMalha: Conexao[] = [];

async function criar(delegate: 'GPU' | 'CPU'): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await importarDoNavegador(`${BASE}/vision_bundle.mjs`);
  conexoesMalha = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
  const arquivos = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
  return FaceLandmarker.createFromOptions(arquivos, {
    baseOptions: { modelAssetPath: `${BASE}/face_landmarker.task`, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  });
}

/** Um detector só por página; tenta a GPU e cai para a CPU se ela falhar. */
export function obterDetector(): Promise<FaceLandmarker> {
  carregando ??= criar('GPU').catch(() => criar('CPU'));
  carregando.catch(() => {
    carregando = null;
  });
  return carregando;
}

/** Triângulos da malha do rosto (pares de landmarks); vazio até o detector carregar. */
export function obterConexoesMalha(): Conexao[] {
  return conexoesMalha;
}
