export * from './tipos';
export * from './parametros';
export { combinarRodadas, criarRodadas, faltaRodada, type EstadoRodadas, type Rodadas } from './rodadas';
export { distanciaDoRosto, estimarDistancia, medirQuadro } from './geometria';
export { cameraEmPe, ovalDoRosto, type Camera, type Oval } from './guia';
export { detalharMapa, type DetalheDoMapa } from './diagnostico';
export { checarQuadro, type Problema } from './checagens';
export { alinhamentoDoMapa, amostrarAlinhamento, distanciaNoMapa, type AmostraAlinhamento } from './conferencia';
export { agregar, mediana, desvioRobusto } from './agregacao';
export {
  criarSessao,
  usaAsBoas,
  type EstadoSessao,
  type QuadroObservado,
  type ResultadoSessao,
  type Sessao,
} from './sessao';
export { escolherResultado, type Escolha, type MotivoRepetir } from './escolha';
