import { describe, expect, it } from 'vitest';

import { rostoSintetico } from './nucleo/teste/rostoSintetico';
import { lerQuadroNativo } from './quadro-nativo';

const { rosto, mapa: _, ...semRosto } = rostoSintetico();

describe('lerQuadroNativo', () => {
  it('rosto omitido vira null', () => {
    expect(lerQuadroNativo(semRosto).rosto).toBeNull();
    expect(lerQuadroNativo({ ...semRosto, rosto }).rosto).toBe(rosto);
  });

  it('lê o mapa mesmo quando os bytes começam fora de um múltiplo de 4', () => {
    const mm = [412.5, 0, 398.25];
    const bytes = new Uint8Array(1 + 4 * mm.length);
    bytes.set(new Uint8Array(new Float32Array(mm).buffer), 1);
    const mapa = { intrinsecos: semRosto.intrinsecos, x: 0, y: 0, largura: 3, altura: 1, mm: bytes.subarray(1) };
    expect(Array.from(lerQuadroNativo({ ...semRosto, mapa }).mapa!.mm)).toEqual(mm);
  });
});
