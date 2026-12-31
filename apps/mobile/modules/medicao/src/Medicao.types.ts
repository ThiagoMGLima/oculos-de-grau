import type { StyleProp, ViewStyle } from 'react-native';

import type { QuadroBruto } from './nucleo/tipos';

export type Disponibilidade = {
  /** Permissão da câmera concedida. */
  camera: boolean;
  /** Sensor de profundidade do Face ID. O ARKit acompanha o rosto também em iPhones sem ele, como o SE. */
  profundidade: boolean;
};

export type QuadroSalvo = {
  uri: string;
  largura: number;
  altura: number;
  /** O `t` do quadro de onde saiu a foto, para achar os números dele. Ausente na web. */
  t?: number;
};

export type EtapaAbertura = 'camera' | 'analise' | 'analise_lenta';

export type MedicaoViewProps = {
  /** Liga ou desliga a câmera e a emissão de quadros. */
  ativa: boolean;
  /** Um evento por quadro analisado, com os dados brutos para o núcleo TS. */
  onQuadro: (quadro: QuadroBruto) => void;
  onErro?: (mensagem: string) => void;
  /**
   * Só no navegador: em que etapa a abertura está, antes do primeiro quadro.
   * 'camera' = pedindo e abrindo a câmera; 'analise' = câmera aberta, detector ainda carregando;
   * 'analise_lenta' = o detector está demorando (conexão lenta), mas continua carregando.
   */
  onEtapa?: (etapa: EtapaAbertura) => void;
  /** Só no navegador: desenha a malha do rosto e as linhas da DNP sobre a prévia. */
  malha?: boolean;
  style?: StyleProp<ViewStyle>;
};

export type MedicaoViewRef = {
  /**
   * Grava o último quadro processado (em pé, sem espelho) como JPEG.
   * Só para o protótipo e o teste de precisão, com consentimento.
   */
  salvarQuadro(): Promise<QuadroSalvo | null>;
};
