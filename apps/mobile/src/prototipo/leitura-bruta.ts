/**
 * Leitura bruta do sensor: o relevo da região dos olhos e do nariz em algumas posições
 * do rosto na imagem, para achar no computador por que o meio do nariz lido no mapa sai
 * deslocado (ADR 0014). É dado biométrico: fica só na memória até a pessoa tocar em
 * exportar, e não leva foto nem recorte dos olhos.
 */
import { medirQuadro, type Parametros, type QuadroBruto } from '../../modules/medicao/src/nucleo';
import { refinarPupilas } from '../../modules/medicao/src/nucleo/limbo';

/** Um quadro a cada tantos mm do nariz em relação ao eixo da câmera. */
const PASSO_MM = 10;
const POSICOES_MAXIMAS = 13;

/** Guarda o quadro mais recente de cada posição do nariz. `posicao` vem de `amostrarAlinhamento`. */
export function criarLeituraBruta() {
  const porPosicao = new Map<number, QuadroBruto>();
  return {
    guardar(quadro: QuadroBruto, posicao: number) {
      if (!quadro.mapa) return;
      const casa = Math.round(posicao / PASSO_MM);
      if (!porPosicao.has(casa) && porPosicao.size >= POSICOES_MAXIMAS) return;
      porPosicao.set(casa, quadro);
    },
    recomecar: () => porPosicao.clear(),
    posicoes: () => porPosicao.size,
    quadros: () => [...porPosicao.entries()].sort(([a], [b]) => a - b).map(([, quadro]) => quadro),
  };
}

type Aparelho = { modelo: string | null; modeloId: string | null; versaoSistema: string | null };

/** Distâncias do mapa em décimos de mm, inteiros: ~130 KB por quadro. */
export function leituraBrutaParaJson(quadros: readonly QuadroBruto[], parametros: Parametros, aparelho: Aparelho): string {
  return JSON.stringify({
    formato: 'leitura-bruta',
    versao: 1,
    aparelho,
    quadros: quadros.map((quadro) => {
      // Campo a campo, para um dado novo do quadro não sair daqui sem alguém decidir.
      const { t, largura, altura, intrinsecos, luminancia, rosto, profundidade, captura, mapa } = quadro;
      const medido = refinarPupilas(quadro)?.quadro;
      return {
        t,
        largura,
        altura,
        intrinsecos,
        luminancia,
        rosto,
        profundidade,
        captura,
        pupilasPelaBorda: medido?.rosto && { od: medido.rosto.pupilaOD, oe: medido.rosto.pupilaOE },
        medidas: {
          mapa: medirQuadro(medido ?? quadro, 'mapa', parametros),
          profundidade: medirQuadro(medido ?? quadro, 'profundidade', parametros),
        },
        mapa: mapa && { ...mapa, mm: Array.from(mapa.mm, (z) => (z > 0 ? Math.round(z * 10) : 0)) },
      };
    }),
  });
}
