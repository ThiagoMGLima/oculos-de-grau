/**
 * Oval que mostra onde pôr o rosto e a que distância: tem o tamanho de um rosto
 * médio à distância pedida, calculado com a lente do aparelho (nucleo/guia.ts).
 */
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';

import {
  cameraEmPe,
  distanciaDoRosto,
  ovalDoRosto,
  PARAMETROS_PADRAO,
  type Problema,
  type QuadroBruto,
} from '@medicao';

const TRACO = 3;
const emCm = (mm: number) => Math.round(mm / 10);

/** "30 cm": a distância pedida, para os textos das telas. */
export const DISTANCIA_PEDIDA = `${emCm(PARAMETROS_PADRAO.distanciaAlvoMm)} cm`;

/** O que pedir quando o rosto está perto ou longe demais; null para os outros problemas. */
export function pedidoDeDistancia(problema: Problema | undefined, quadro: QuadroBruto | null): string | null {
  if (problema !== 'muito_perto' && problema !== 'muito_longe') return null;
  const verbo = problema === 'muito_perto' ? 'Afaste' : 'Aproxime';
  // Sem o sensor, a distância é só uma estimativa: melhor se guiar pelo oval que por um número errado.
  const distancia = quadro?.profundidade && distanciaDoRosto(quadro, PARAMETROS_PADRAO);
  return distancia
    ? `${verbo} o celular: está a ${emCm(distancia)} cm, precisa ficar a ${DISTANCIA_PEDIDA}`
    : `${verbo} o celular até o rosto ficar do tamanho do oval`;
}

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
