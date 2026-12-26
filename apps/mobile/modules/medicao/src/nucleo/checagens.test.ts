import { describe, expect, it } from 'vitest';

import { checarQuadro } from './checagens';
import { PARAMETROS_PADRAO } from './parametros';
import { rostoSintetico } from './teste/rostoSintetico';

const checar = (opcoes: Parameters<typeof rostoSintetico>[0]) =>
  checarQuadro(rostoSintetico(opcoes), PARAMETROS_PADRAO);

describe('checarQuadro', () => {
  it('aprova um quadro bom', () => {
    expect(checar({})).toEqual([]);
  });

  it('sem rosto, só reporta isso', () => {
    expect(checarQuadro({ ...rostoSintetico(), rosto: null }, PARAMETROS_PADRAO)).toEqual([
      'sem_rosto',
    ]);
  });

  it('reprova rosto virado além de 5°', () => {
    expect(checar({ guinada: 6 })).toContain('rosto_virado');
    expect(checar({ guinada: -4.9 })).not.toContain('rosto_virado');
    expect(checar({ rolagem: 5.5 })).toContain('rosto_virado');
  });

  it('arfagem tem limite próprio (pesa pouco na DNP, que é horizontal)', () => {
    const q = rostoSintetico();
    const comArfagem = (arfagem: number) => ({ ...q, rosto: { ...q.rosto!, pose: { ...q.rosto!.pose, arfagem } } });
    expect(checarQuadro(comArfagem(6), PARAMETROS_PADRAO)).toContain('rosto_virado');
    const folgado = { ...PARAMETROS_PADRAO, arfagemMaximaGraus: 15 };
    expect(checarQuadro(comArfagem(12), folgado)).not.toContain('rosto_virado');
    expect(checarQuadro(comArfagem(16), folgado)).toContain('rosto_virado');
  });

  it('reprova olhos fechados ou semicerrados', () => {
    expect(checar({ abertura: 0.3 })).toContain('olhos_fechados');
  });

  it('reprova distância fora de 30–50 cm', () => {
    expect(checar({ distancia: 250 })).toContain('muito_perto');
    expect(checar({ distancia: 560 })).toContain('muito_longe');
  });

  it('usa a profundidade do ARKit para a distância quando existe', () => {
    // Íris grande engana a escala pela íris (parece mais perto), mas a profundidade não.
    expect(checar({ distancia: 320, diametroIris: 13.5 })).toContain('muito_perto');
    expect(checar({ distancia: 320, diametroIris: 13.5, comProfundidade: true })).toEqual([]);
  });

  it('reprova iluminação ruim', () => {
    expect(checar({ luminancia: 0.1 })).toContain('pouca_luz');
    expect(checar({ luminancia: 0.95 })).toContain('luz_demais');
  });

  it('reprova rosto longe do centro da imagem', () => {
    expect(checar({ deslocamentoX: 80 })).toContain('fora_do_centro');
  });
});
