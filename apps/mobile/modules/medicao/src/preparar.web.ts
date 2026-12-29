import { obterDetector } from './web/detector';

/**
 * Começa a baixar o detector (uns 7 MB na primeira visita) antes de a câmera
 * abrir, para a pessoa não ficar olhando uma tela parada.
 */
export function prepararMedicao(): void {
  obterDetector().catch(() => {
    // O erro aparece de novo, com mensagem, quando a câmera tentar usar o detector.
  });
}
