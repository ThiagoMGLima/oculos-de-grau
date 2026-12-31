/** Peças das telas descartáveis da fase 0, usadas pelo protótipo e pela série de medições. */
import { Pressable, StyleSheet, Text } from 'react-native';

import { DISTANCIA_PEDIDA, pedidoDeDistancia } from '@/demo/componentes/oval-guia';

import type { MetodoEscala, Problema, QuadroBruto } from '../../modules/medicao';

const MENSAGENS: Partial<Record<Problema, string>> = {
  sem_rosto: `Ponha o rosto dentro do oval, a ${DISTANCIA_PEDIDA} do celular`,
  rosto_virado: 'Olhe reto para a câmera, sem inclinar a cabeça',
  olhos_fechados: 'Mantenha os olhos abertos',
  iris_encoberta: 'Abra mais os olhos',
  pouca_luz: 'Procure um lugar mais iluminado',
  luz_demais: 'Evite luz forte direto no rosto',
  fora_do_centro: 'Centralize o rosto no oval',
};

export const instrucaoPara = (problema: Problema | undefined, quadro: QuadroBruto | null) =>
  pedidoDeDistancia(problema, quadro) ?? (problema && MENSAGENS[problema]) ?? 'Mantenha a posição…';

export const NOME_METODO: Record<MetodoEscala, string> = {
  iris: 'Escala pela íris',
  profundidade: 'Escala pelos olhos do ARKit',
  mapa: 'Escala pelo mapa de profundidade',
};

export function Botao({
  titulo,
  aoTocar,
  desativado,
  secundario,
}: {
  titulo: string;
  aoTocar: () => void;
  desativado?: boolean;
  secundario?: boolean;
}) {
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desativado}
      style={[estilos.botao, secundario && estilos.botaoSecundario, desativado && { opacity: 0.4 }]}
    >
      <Text style={[estilos.textoBotao, secundario && { color: '#1e88e5' }]}>{titulo}</Text>
    </Pressable>
  );
}

export const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#fff' },
  centro: { justifyContent: 'center', padding: 24, gap: 16 },
  conteudo: { padding: 24, paddingTop: 64, gap: 12 },
  titulo: { fontSize: 28, fontWeight: '700' },
  subtitulo: { fontSize: 18, fontWeight: '600', marginTop: 8 },
  texto: { fontSize: 16, lineHeight: 22 },
  detalhe: { fontSize: 14, color: '#555' },
  detalheClaro: { fontSize: 13, color: '#ddd', textAlign: 'center' },
  alerta: { fontSize: 15, color: '#b71c1c' },
  painel: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 24, paddingBottom: 40, gap: 12, backgroundColor: 'rgba(0,0,0,0.6)' },
  instrucao: { color: '#fff', fontSize: 20, fontWeight: '600', textAlign: 'center' },
  barra: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  progresso: { height: 8, backgroundColor: '#4caf50' },
  linha: { flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  botao: { backgroundColor: '#1e88e5', paddingVertical: 14, paddingHorizontal: 20, borderRadius: 10, alignItems: 'center', flexGrow: 1 },
  botaoSecundario: { backgroundColor: '#fff' },
  textoBotao: { color: '#fff', fontSize: 16, fontWeight: '600' },
  cartao: { padding: 16, borderRadius: 10, backgroundColor: '#f2f4f7', gap: 4 },
  campo: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, fontSize: 16 },
  metade: { flex: 1 },
});
