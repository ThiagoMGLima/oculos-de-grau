import { expect, it } from 'vitest';

import { aparelhoConferido } from './aparelhos-conferidos';

it('modelo desconhecido ou fora da lista não conta como conferido', () => {
  expect(aparelhoConferido(null)).toBe(false);
  expect(aparelhoConferido('iPhone inexistente')).toBe(false);
});
