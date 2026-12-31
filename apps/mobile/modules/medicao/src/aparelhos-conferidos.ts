/**
 * Modelos de iPhone em que a escala foi conferida com gabarito e o mapa de
 * profundidade está alinhado com a imagem (docs/arquitetura.md, "Protocolo do
 * teste de precisão", etapa 1). Só neles a medição pode sair com confiança alta.
 *
 * Nomes como em `Device.modelName` do expo-device, por exemplo 'iPhone 14'.
 */
const APARELHOS_CONFERIDOS: readonly string[] = [];

export const aparelhoConferido = (modelo: string | null): boolean =>
  modelo !== null && APARELHOS_CONFERIDOS.includes(modelo);
