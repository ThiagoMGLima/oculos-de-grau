import { View } from 'react-native';

import { DNP_MAX, DNP_MIN, dnpValida, lerMm } from '../regras';
import { espaco } from '../tema';
import { Campo } from './ui';

/** Décimos de mm → texto editável ("31,5"). */
export const textoMm = (decimos: number) => (decimos / 10).toFixed(1).replace('.', ',');

const ERRO_FAIXA = `Entre ${textoMm(DNP_MIN)} e ${textoMm(DNP_MAX)} mm`;

/** Os dois campos de DNP, lado a lado, com a validação de faixa. */
export function CamposDnp({
  od,
  oe,
  aoMudarOD,
  aoMudarOE,
}: {
  od: string;
  oe: string;
  aoMudarOD: (texto: string) => void;
  aoMudarOE: (texto: string) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: espaco.md }}>
      <Campo
        rotulo="OD (direito) em mm"
        value={od}
        onChangeText={aoMudarOD}
        placeholder="31,5"
        inputMode="decimal"
        selectTextOnFocus
        erro={od && !dnpValida(lerMm(od)) ? ERRO_FAIXA : null}
      />
      <Campo
        rotulo="OE (esquerdo) em mm"
        value={oe}
        onChangeText={aoMudarOE}
        placeholder="32,0"
        inputMode="decimal"
        selectTextOnFocus
        erro={oe && !dnpValida(lerMm(oe)) ? ERRO_FAIXA : null}
      />
    </View>
  );
}
