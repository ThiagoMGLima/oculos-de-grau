import { mediana } from './agregacao';
import { nivelarOlhos, reta } from './geometria';
import type { Parametros } from './parametros';
import { linhaMediaDoNariz, profundidadeDoOlho } from './superficie';
import type { Ponto2D, QuadroBruto } from './tipos';
import { escalar } from './vetores';

type Faixa = { z: number | null; pontos: number };
type OlhoNoMapa = { z: number | null; cima: Faixa; baixo: Faixa };

export type DetalheDoMapa = {
  /** Distância do centro de rotação de cada olho em mm: a usada na medida e a de cada pálpebra sozinha. */
  od: OlhoNoMapa;
  oe: OlhoNoMapa;
  /** DNP do OD em cada fatia do nariz, de cima para baixo; vazio se um dos olhos não foi lido. */
  nariz: (number | null)[];
};

/**
 * Refaz a leitura do mapa, com as mesmas contas da medição, guardando as partes
 * que ela junta. Serve para dizer qual delas mudou quando a medida muda.
 */
export function detalharMapa({ rosto, mapa, intrinsecos }: QuadroBruto, parametros: Parametros): DetalheDoMapa | null {
  if (!rosto || !mapa) return null;
  const faixa = (z: number[]): Faixa => ({ z: z.length ? mediana(z) : null, pontos: z.length });
  const ler = (pupila: Ponto2D) => {
    const direcao = reta(pupila, intrinsecos);
    let porPalpebra = { cima: [] as number[], baixo: [] as number[] };
    const z = profundidadeDoOlho(mapa, direcao, rosto.pose, parametros, (p) => {
      porPalpebra = p;
    });
    return {
      centro: z === null ? null : escalar(direcao, z),
      olho: { z, cima: faixa(porPalpebra.cima), baixo: faixa(porPalpebra.baixo) },
    };
  };
  const od = ler(rosto.pupilaOD);
  const oe = ler(rosto.pupilaOE);
  let nariz: (number | null)[] = [];
  if (od.centro && oe.centro) {
    const nivelados = nivelarOlhos({ od: od.centro, oe: oe.centro }, rosto.pose);
    linhaMediaDoNariz(mapa, nivelados.od, nivelados.oe, rosto.pose, (porFatia) => {
      nariz = porFatia;
    });
  }
  return { od: od.olho, oe: oe.olho, nariz };
}
