import { requireNativeView } from 'expo';
import * as React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { MedicaoViewProps, MedicaoViewRef } from './Medicao.types';
import { lerQuadroNativo, type QuadroNativo } from './quadro-nativo';

type PropsNativas = {
  ativa: boolean;
  onQuadro: (evento: { nativeEvent: QuadroNativo }) => void;
  onErro: (evento: { nativeEvent: { mensagem: string } }) => void;
  style?: StyleProp<ViewStyle>;
  ref?: React.Ref<MedicaoViewRef>;
};

const NativeView: React.ComponentType<PropsNativas> = requireNativeView('Medicao');

/** Prévia da câmera frontal; emite um QuadroBruto por quadro analisado. */
export default function MedicaoView({
  onQuadro,
  onErro,
  ref,
  // Recursos só da versão web.
  onEtapa: _onEtapa,
  malha: _malha,
  ...props
}: MedicaoViewProps & { ref?: React.Ref<MedicaoViewRef> }) {
  return (
    <NativeView
      {...props}
      ref={ref}
      onQuadro={({ nativeEvent }) => onQuadro(lerQuadroNativo(nativeEvent))}
      onErro={({ nativeEvent }) => onErro?.(nativeEvent.mensagem)}
    />
  );
}
