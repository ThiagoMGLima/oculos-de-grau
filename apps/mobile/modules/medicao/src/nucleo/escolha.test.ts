import { describe, expect, it } from 'vitest';

import { escolherResultado } from './escolha';
import type { MetodoEscala, ResultadoMetodo } from './tipos';

const medida = (metodo: MetodoEscala, parcial: Partial<ResultadoMetodo> = {}): ResultadoMetodo => ({
  metodo,
  dnpOD: 310,
  dnpOE: 320,
  dp: 630,
  confianca: metodo === 'iris' ? 'baixa' : 'media',
  dispersaoDp: 0.3,
  dispersaoDnp: 0.3,
  ...(metodo !== 'iris' && { diametroIrisMm: 11.8 }),
  quadrosUsados: 30,
  quadrosDescartados: 0,
  ...parcial,
});

const COM_SENSOR = { temSensor: true };
const SEM_SENSOR = { temSensor: false };

describe('escolha do resultado para a compra', () => {
  describe('com sensor de profundidade', () => {
    const outros = { profundidade: medida('profundidade'), iris: medida('iris') };
    const comMapa = (parcial?: Partial<ResultadoMetodo>) =>
      escolherResultado({ ...outros, mapa: medida('mapa', parcial) }, COM_SENSOR);

    it('usa o mapa com confiança média ou alta', () => {
      for (const confianca of ['media', 'alta'] as const) {
        expect(comMapa({ confianca })).toEqual({ tipo: 'pronta', medida: medida('mapa', { confianca }) });
      }
    });

    it('sem o mapa, pede para repetir em vez de trocar de método', () => {
      expect(escolherResultado(outros, COM_SENSOR)).toEqual({ tipo: 'repetir', motivo: 'sem_leitura' });
      expect(escolherResultado({ iris: outros.iris }, COM_SENSOR)).toEqual({ tipo: 'repetir', motivo: 'sem_leitura' });
      expect(escolherResultado({}, COM_SENSOR)).toEqual({ tipo: 'repetir', motivo: 'sem_leitura' });
    });

    it('mapa com confiança baixa: pede para repetir, com o motivo mais específico', () => {
      const motivo = (parcial: Partial<ResultadoMetodo>) => {
        const escolha = comMapa({ confianca: 'baixa', ...parcial });
        return escolha.tipo === 'repetir' ? escolha.motivo : null;
      };
      expect(motivo({ dispersaoDp: 1.4 })).toBe('instavel');
      expect(motivo({ quadrosUsados: 5, quadrosDescartados: 1 })).toBe('sem_leitura');
      expect(motivo({ diametroIrisMm: undefined })).toBe('olhos_encobertos');
      expect(motivo({ sensor: { fxImagem: 1400, absoluta: false } })).toBe('sensor_duvidoso');
      expect(motivo({ sensor: { fxImagem: 1400, fxMapa: 1330 } })).toBe('sensor_duvidoso');
      expect(motivo({ sensor: { fxImagem: 1400, fxMapa: 1400, absoluta: true } })).toBe('instavel');
    });
  });

  describe('sem sensor de profundidade', () => {
    it('usa a íris, com a confiança baixa que ela já traz', () => {
      const iris = medida('iris');
      expect(escolherResultado({ iris }, SEM_SENSOR)).toEqual({ tipo: 'pronta', medida: iris });
    });

    it('não usa os olhos estimados pelo ARKit, que passariam por confiança média', () => {
      const iris = medida('iris');
      expect(escolherResultado({ iris, profundidade: medida('profundidade') }, SEM_SENSOR)).toEqual({
        tipo: 'pronta',
        medida: iris,
      });
    });

    it('sem nada medido, pede para repetir', () => {
      expect(escolherResultado({}, SEM_SENSOR)).toEqual({ tipo: 'repetir', motivo: 'instavel' });
    });
  });
});
