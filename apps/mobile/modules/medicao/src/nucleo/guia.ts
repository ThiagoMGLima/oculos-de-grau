import type { QuadroBruto } from './tipos';

/**
 * Rosto adulto médio, em mm. A largura é a das maçãs do rosto (entre homens e
 * mulheres), que ficam atrás das pupilas: de perto, por isso, o rosto aparece mais
 * estreito e comprido do que de longe, e o oval não é só o mesmo desenho aumentado.
 */
const ROSTO_MEDIO = {
  largura: 140,
  /** Do plano das pupilas para trás, até o contorno que a câmera vê dos lados. */
  contornoAtras: 40,
  /** Da ponte do nariz para cima, até o começo do cabelo, e para baixo, até o queixo. */
  acima: 70,
  abaixo: 120,
};

/** Quanto da largura e da altura da tela o oval pode ocupar. */
const OCUPACAO_MAXIMA = { largura: 0.88, altura: 0.8 };

type Tamanho = { largura: number; altura: number };
export type Camera = Pick<QuadroBruto, 'largura' | 'altura' | 'intrinsecos'>;
export type Oval = Tamanho & { x: number; y: number };

/**
 * Onde fica, na tela, o contorno de um rosto médio com as pupilas a `distanciaMm`
 * da câmera e o nariz no centro dela. Sai da distância focal do aparelho: quem
 * preenche o oval está na distância pedida, em qualquer modelo e tamanho de tela.
 *
 * A prévia preenche a `vista` inteira, cortando o que sobra da imagem, e é
 * espelhada. Onde a câmera é tão fechada que o rosto não caberia (webcam de
 * computador), o oval para no limite da tela e a pessoa fica um pouco mais longe.
 */
export function ovalDoRosto({ largura, altura, intrinsecos: k }: Camera, vista: Tamanho, distanciaMm: number): Oval {
  const zoom = Math.max(vista.largura / largura, vista.altura / altura);
  const porMm = (f: number, z: number) => (f * zoom) / z;
  const total = ROSTO_MEDIO.acima + ROSTO_MEDIO.abaixo;
  const inteiro = {
    largura: ROSTO_MEDIO.largura * porMm(k.fx, distanciaMm + ROSTO_MEDIO.contornoAtras),
    altura: total * porMm(k.fy, distanciaMm),
  };
  const reducao = Math.min(
    1,
    (OCUPACAO_MAXIMA.largura * vista.largura) / inteiro.largura,
    (OCUPACAO_MAXIMA.altura * vista.altura) / inteiro.altura,
  );
  const oval = { largura: inteiro.largura * reducao, altura: inteiro.altura * reducao };
  const centro = {
    x: vista.largura / 2 - (k.cx - largura / 2) * zoom,
    y: vista.altura / 2 + (k.cy - altura / 2) * zoom,
  };
  return { ...oval, x: centro.x - oval.largura / 2, y: centro.y - (oval.altura * ROSTO_MEDIO.acima) / total };
}

/**
 * No iPhone, até o ARKit achar o primeiro rosto, o quadro chega deitado, como sai do
 * sensor, com a prévia já em pé: sem isto o oval nasceria grande e encolheria.
 */
export function cameraEmPe(camera: Camera): Camera {
  const { largura, altura, intrinsecos: k } = camera;
  if (largura <= altura) return camera;
  return { largura: altura, altura: largura, intrinsecos: { fx: k.fy, fy: k.fx, cx: k.cy, cy: k.cx } };
}
