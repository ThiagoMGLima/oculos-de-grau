import { describe, expect, it } from 'vitest';

import { cameraEmPe, ovalDoRosto, type Camera } from './guia';

/** Câmera frontal do iPhone pelo ARKit, em pé, numa tela de iPhone. */
const IPHONE: Camera = { largura: 1080, altura: 1440, intrinsecos: { fx: 1080, fy: 1080, cx: 540, cy: 720 } };
const TELA = { largura: 390, altura: 844 };

describe('oval-guia', () => {
  it('é o contorno de um rosto médio à distância pedida', () => {
    const oval = ovalDoRosto(IPHONE, TELA, 300);
    // A prévia ocupa a altura da tela: 844 / 1440 pontos por pixel.
    const zoom = 844 / 1440;
    expect(oval.altura).toBeCloseTo((190 * 1080 * zoom) / 300);
    expect(oval.largura).toBeCloseTo((140 * 1080 * zoom) / 340);
    expect(oval.x + oval.largura / 2).toBeCloseTo(195);
    // Ponte do nariz no centro da câmera: sobra mais oval para baixo, até o queixo.
    expect(oval.y).toBeGreaterThan(0);
    expect(422 - oval.y).toBeCloseTo((oval.altura * 70) / 190);
  });

  it('mais longe, o oval fica menor e proporcionalmente mais largo', () => {
    const [perto, longe] = [300, 400].map((d) => ovalDoRosto(IPHONE, TELA, d));
    expect(longe.altura).toBeCloseTo(perto.altura * 0.75);
    expect(longe.largura / longe.altura).toBeGreaterThan(perto.largura / perto.altura);
  });

  it('acompanha a lente e a tela do aparelho', () => {
    const maisFechada = { ...IPHONE, intrinsecos: { ...IPHONE.intrinsecos, fx: 1296, fy: 1296 } };
    expect(ovalDoRosto(maisFechada, TELA, 300).altura).toBeCloseTo(ovalDoRosto(IPHONE, TELA, 300).altura * 1.2);
    const telaMenor = { largura: 195, altura: 422 };
    expect(ovalDoRosto(IPHONE, telaMenor, 300).altura).toBeCloseTo(ovalDoRosto(IPHONE, TELA, 300).altura / 2);
  });

  it('segue o centro óptico, com a prévia espelhada', () => {
    const deslocada = { ...IPHONE, intrinsecos: { ...IPHONE.intrinsecos, cx: 560, cy: 700 } };
    const [a, b] = [ovalDoRosto(IPHONE, TELA, 300), ovalDoRosto(deslocada, TELA, 300)];
    expect(b.x).toBeLessThan(a.x);
    expect(b.y).toBeLessThan(a.y);
  });

  it('não passa da tela numa webcam deitada, e mantém o formato', () => {
    const webcam: Camera = { largura: 1920, altura: 1080, intrinsecos: { fx: 1435, fy: 1435, cx: 960, cy: 540 } };
    const vista = { largura: 480, altura: 900 };
    const [oval, livre] = [ovalDoRosto(webcam, vista, 300), ovalDoRosto(webcam, { largura: 4800, altura: 900 }, 300)];
    expect(oval.largura).toBeCloseTo(0.88 * 480);
    expect(oval.y + oval.altura).toBeLessThan(900);
    expect(oval.largura / oval.altura).toBeCloseTo(livre.largura / livre.altura);
  });

  it('quadro ainda deitado, antes do primeiro rosto: o mesmo oval de depois', () => {
    const deitada: Camera = { largura: 1440, altura: 1080, intrinsecos: { fx: 1080, fy: 1080, cx: 720, cy: 540 } };
    expect(ovalDoRosto(cameraEmPe(deitada), TELA, 300)).toEqual(ovalDoRosto(IPHONE, TELA, 300));
    expect(cameraEmPe(IPHONE)).toBe(IPHONE);
  });
});
