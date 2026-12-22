import type { StyleProp, ViewStyle } from 'react-native';

import type { QuadroBruto } from './nucleo/tipos';

export type Disponibilidade = {
  /** Permissão da câmera concedida. */
  camera: boolean;
  /** Sensor de profundidade do Face ID (ARKit). */
  profundidade: boolean;
};

export type QuadroSalvo = { uri: string; largura: number; altura: number };

export type MedicaoViewProps = {
  /** Liga ou desliga a câmera e a emissão de quadros. */
  ativa: boolean;
  /** Um evento por quadro analisado, com os dados brutos para o núcleo TS. */
  onQuadro: (quadro: QuadroBruto) => void;
  onErro?: (mensagem: string) => void;
  style?: StyleProp<ViewStyle>;
};

export type MedicaoViewRef = {
  /**
   * Grava o último quadro processado (em pé, sem espelho) como JPEG.
   * Só para o protótipo e o teste de precisão, com consentimento.
   */
  salvarQuadro(): Promise<QuadroSalvo | null>;
};
