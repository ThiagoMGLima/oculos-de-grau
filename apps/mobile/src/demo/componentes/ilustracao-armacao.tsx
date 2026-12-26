import Svg, { Line, Path } from 'react-native-svg';

import { cores } from '../tema';
import type { FormatoArmacao } from '../tipos';

/** Contorno da lente esquerda da imagem (lado de fora à esquerda), num quadro de 200 × 84. */
const LENTE: Record<FormatoArmacao, string> = {
  redondo: 'M 28 42 A 27 27 0 1 1 82 42 A 27 27 0 1 1 28 42 Z',
  retangular: 'M 26 26 Q 18 26 18 34 L 18 52 Q 18 62 28 62 L 80 62 Q 90 62 90 52 L 90 32 Q 90 24 82 24 Z',
  quadrado: 'M 30 16 Q 20 16 20 26 L 20 60 Q 20 70 30 70 L 78 70 Q 88 70 88 60 L 88 26 Q 88 16 78 16 Z',
  gatinho: 'M 20 24 Q 18 14 32 17 L 82 22 Q 92 24 90 36 Q 86 64 58 66 Q 30 66 24 46 Z',
  aviador: 'M 20 26 Q 20 18 30 18 L 82 18 Q 92 18 90 30 Q 86 68 54 70 Q 22 68 20 40 Z',
  hexagonal: 'M 34 16 L 76 16 L 90 42 L 76 68 L 34 68 L 20 42 Z',
};

const PONTE: Record<FormatoArmacao, string> = {
  redondo: 'M 82 38 Q 100 28 118 38',
  retangular: 'M 90 34 Q 100 27 110 34',
  quadrado: 'M 88 32 Q 100 25 112 32',
  gatinho: 'M 90 32 Q 100 25 110 32',
  aviador: 'M 90 24 L 110 24 M 89 34 Q 100 29 111 34',
  hexagonal: 'M 84 30 Q 100 22 116 30',
};

const METAL: FormatoArmacao[] = ['aviador', 'hexagonal'];

export function IlustracaoArmacao({
  formato,
  cor,
  largura = 200,
}: {
  formato: FormatoArmacao;
  cor: string;
  largura?: number;
}) {
  const espessura = METAL.includes(formato) ? 2.5 : 5;
  const lente = LENTE[formato];
  return (
    <Svg width={largura} height={(largura * 84) / 200} viewBox="0 0 200 84">
      <Line x1="20" y1="30" x2="4" y2="27" stroke={cor} strokeWidth={espessura} strokeLinecap="round" />
      <Line x1="180" y1="30" x2="196" y2="27" stroke={cor} strokeWidth={espessura} strokeLinecap="round" />
      <Path d={lente} fill={cores.lenteTinta} stroke={cor} strokeWidth={espessura} strokeLinejoin="round" />
      <Path
        d={lente}
        transform="translate(200 0) scale(-1 1)"
        fill={cores.lenteTinta}
        stroke={cor}
        strokeWidth={espessura}
        strokeLinejoin="round"
      />
      <Path d={PONTE[formato]} fill="none" stroke={cor} strokeWidth={espessura} strokeLinecap="round" />
    </Svg>
  );
}
