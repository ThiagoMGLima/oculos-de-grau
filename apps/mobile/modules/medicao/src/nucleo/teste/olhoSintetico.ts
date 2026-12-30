import type { Ponto2D, RecorteOlho } from '../tipos';

export type OpcoesOlho = {
  /** Centro e raio da íris, em pixels da imagem inteira. */
  centro: Ponto2D;
  raio: number;
  /** Canto do recorte na imagem. */
  x: number;
  y: number;
  largura?: number;
  altura?: number;
  /** Tons de cinza (0 a 255). */
  iris?: number;
  esclera?: number;
  pele?: number;
  /** Metade da altura da abertura das pálpebras, em raios da íris. */
  abertura?: number;
  /** Metade da largura da abertura, em raios da íris. */
  larguraAbertura?: number;
};

/** Recorte de um olho: íris com pupila e reflexo dentro de uma abertura elíptica de pálpebras, com desfoque leve. */
export function olhoSintetico(opcoes: OpcoesOlho): RecorteOlho {
  const { centro, raio, x, y, largura = 90, altura = 54 } = opcoes;
  const { iris = 60, esclera = 190, pele = 130, abertura = 0.8, larguraAbertura = 2.2 } = opcoes;
  const tom = (px: number, py: number) => {
    const [dx, dy] = [(px - centro.x) / raio, (py - centro.y) / raio];
    if ((dx / larguraAbertura) ** 2 + (dy / abertura) ** 2 > 1) return pele;
    if (Math.hypot(dx - 0.2, dy + 0.2) < 0.12) return 250;
    const d = Math.hypot(dx, dy);
    return d < 0.35 ? 15 : d < 1 ? iris : esclera;
  };
  const pixels = new Uint8Array(largura * altura);
  const amostras = 6;
  for (let j = 0; j < altura; j++) {
    for (let i = 0; i < largura; i++) {
      // Média sobre 2×2 px: borda suave, como a da lente.
      let soma = 0;
      for (let a = 0; a < amostras; a++) {
        for (let b = 0; b < amostras; b++) {
          soma += tom(x + i - 0.5 + (2 * (a + 0.5)) / amostras, y + j - 0.5 + (2 * (b + 0.5)) / amostras);
        }
      }
      pixels[j * largura + i] = Math.round(soma / amostras ** 2);
    }
  }
  return { x, y, largura, altura, pixels };
}
