import { requireNativeView } from 'expo';
import * as React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { MedicaoViewProps, MedicaoViewRef } from './Medicao.types';
import type { QuadroBruto } from './nucleo/tipos';

type PropsNativas = {
  ativa: boolean;
  onQuadro: (evento: { nativeEvent: Omit<QuadroBruto, 'rosto'> & { rosto?: QuadroBruto['rosto'] } }) => void;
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
      // O lado nativo omite os campos ausentes; o núcleo espera rosto: null.
      onQuadro={({ nativeEvent }) => onQuadro({ ...nativeEvent, rosto: nativeEvent.rosto ?? null })}
      onErro={({ nativeEvent }) => onErro?.(nativeEvent.mensagem)}
    />
  );
}
