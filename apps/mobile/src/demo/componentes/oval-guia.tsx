/**
 * Oval que mostra onde pôr o rosto e mais ou menos a que distância: tem o tamanho de
 * um rosto médio à distância pedida, calculado com a lente do aparelho (nucleo/guia.ts).
 * É só um guia: rostos têm larguras diferentes, e quem decide a distância é o sensor.
 */
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';

import {
  cameraEmPe,
  ovalDoRosto,
  PARAMETROS_PADRAO,
  type Problema,
  type QuadroBruto,
} from '@medicao';

const TRACO = 3;
const emCm = (mm: number) => Math.round(mm / 10);

/** "30 cm": a distância pedida, para os textos das telas. */
export const DISTANCIA_PEDIDA = `${emCm(PARAMETROS_PADRAO.distanciaAlvoMm)} cm`;

/**
 * O que pedir quando o rosto está perto ou longe demais. Sem o número lido pelo sensor:
 * ele muda a cada quadro e faz a pessoa caçar o centímetro exato, que não é preciso.
 */
export const PEDIDO_DE_DISTANCIA: Partial<Record<Problema, string>> = {
  muito_perto: `Afaste um pouco o celular, até uns ${DISTANCIA_PEDIDA}`,
  muito_longe: `Aproxime um pouco o celular, até uns ${DISTANCIA_PEDIDA}`,
};

/** Aparece com o primeiro quadro da câmera: antes dele não se conhece a lente. */
export function OvalGuia({ quadro, cor }: { quadro: QuadroBruto | null; cor: string }) {
  const [vista, setVista] = useState({ largura: 0, altura: 0 });
  const oval =
    quadro && vista.largura > 0
      ? ovalDoRosto(Platform.OS === 'web' ? quadro : cameraEmPe(quadro), vista, PARAMETROS_PADRAO.distanciaAlvoMm)
      : null;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) => setVista({ largura: layout.width, altura: layout.height })}
    >
      {oval && (
        <Svg width={vista.largura} height={vista.altura}>
          <Ellipse
            cx={oval.x + oval.largura / 2}
            cy={oval.y + oval.altura / 2}
            rx={oval.largura / 2}
            ry={oval.altura / 2}
            stroke={cor}
            strokeWidth={TRACO}
            strokeDasharray={[TRACO * 3, TRACO * 2]}
            fill="none"
          />
        </Svg>
      )}
    </View>
  );
}
