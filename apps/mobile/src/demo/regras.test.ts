import { describe, expect, it } from 'vitest';

import { ARMACOES, armacoesDaOtica, NIVEIS_LENTE, OTICAS } from './dados';
import {
  calcularFrete,
  dnpValida,
  faixaDeGrau,
  formatarData,
  formatarGrau,
  formatarMm,
  formatarPreco,
  lerGrau,
  lerMm,
  opcoesParcelamento,
  precoLente,
  proximoStatus,
  receitaValida,
  somarDiasUteis,
} from './regras';

const olho = (esferico: number, cilindrico = 0) => ({ esferico, cilindrico, eixo: 0 });
const [lumen, pontoFocal] = OTICAS;
const [essencial, conforto] = NIVEIS_LENTE;

describe('vitrine da ótica', () => {
  it('cada ótica mostra só as próprias armações, e nenhuma armação fica de fora', () => {
    const porOtica = OTICAS.map((o) => armacoesDaOtica(o.id));
    porOtica.forEach((lista, i) => {
      expect(lista.length).toBeGreaterThan(0);
      expect(lista.every((a) => a.oticaId === OTICAS[i].id)).toBe(true);
    });
    expect(porOtica.flat()).toHaveLength(ARMACOES.length);
  });
});

describe('graus', () => {
  it('formata com sinal e vírgula', () => {
    expect(formatarGrau(-225)).toBe('−2,25');
    expect(formatarGrau(150)).toBe('+1,50');
    expect(formatarGrau(0)).toBe('0,00');
  });

  it('lê formatos comuns e recusa o que não é passo de 0,25', () => {
    expect(lerGrau('-2,25')).toBe(-225);
    expect(lerGrau('−1.5')).toBe(-150);
    expect(lerGrau('+3')).toBe(300);
    expect(lerGrau('')).toBe(0);
    expect(lerGrau('1,30')).toBeNull();
    expect(lerGrau('abc')).toBeNull();
  });
});

describe('medidas', () => {
  it('lê e formata em décimos de mm', () => {
    expect(lerMm('31,5')).toBe(315);
    expect(lerMm('32 mm')).toBe(320);
    expect(lerMm('3,15')).toBeNull();
    expect(lerMm('x')).toBeNull();
    expect(formatarMm(315)).toBe('31,5 mm');
  });

  it('DNP fora de 25–40 mm não é aceita', () => {
    expect(dnpValida(315)).toBe(true);
    expect(dnpValida(249)).toBe(false);
    expect(dnpValida(401)).toBe(false);
    expect(dnpValida(null)).toBe(false);
  });
});

describe('datas', () => {
  it('mostra o dia no fuso do aparelho, também perto da meia-noite', () => {
    expect(formatarData(new Date(2026, 11, 30, 23, 3).toISOString())).toBe('30/12/2026');
    expect(formatarData(new Date(2027, 0, 1, 0, 30).toISOString())).toBe('01/01/2027');
  });
});

describe('receita', () => {
  const hoje = new Date('2026-12-26T12:00:00');

  it('vale por 12 meses', () => {
    expect(receitaValida('2026-03-10', hoje)).toBe(true);
    expect(receitaValida('2025-12-27', hoje)).toBe(true);
    expect(receitaValida('2025-12-01', hoje)).toBe(false);
    expect(receitaValida('2027-01-10', hoje)).toBe(false);
    expect(receitaValida('lixo', hoje)).toBe(false);
  });

  it('faixa de grau pelo meridiano mais forte', () => {
    expect(faixaDeGrau({ od: olho(-200), oe: olho(-175, -50) })).toBe(1);
    expect(faixaDeGrau({ od: olho(-400, -150), oe: olho(-100) })).toBe(2);
    expect(faixaDeGrau({ od: olho(+650), oe: olho(+600) })).toBe(3);
  });
});

describe('preços', () => {
  it('preço da lente depende da ótica e da faixa', () => {
    expect(precoLente(essencial, lumen, 1)).toBe(18900);
    expect(precoLente(essencial, pontoFocal, 1)).toBe(16900);
    expect(precoLente(essencial, lumen, 3)).toBeNull();
    expect(precoLente(conforto, lumen, 3)).toBe(58900);
  });

  it('frete grátis só no PAC e acima do mínimo da ótica', () => {
    expect(calcularFrete({ tipo: 'retirada' }, lumen, 0)).toBe(0);
    expect(calcularFrete({ tipo: 'envio', servico: 'pac', cep: '' }, lumen, 70000)).toBe(0);
    expect(calcularFrete({ tipo: 'envio', servico: 'pac', cep: '' }, lumen, 50000)).toBe(1890);
    expect(calcularFrete({ tipo: 'envio', servico: 'sedex', cep: '' }, lumen, 70000)).toBe(2990);
    expect(calcularFrete({ tipo: 'envio', servico: 'pac', cep: '' }, pontoFocal, 99999)).toBe(1890);
  });

  it('parcelas sem juros arredondam para cima', () => {
    expect(opcoesParcelamento(10000, 3)).toEqual([
      { parcelas: 1, valor: 10000 },
      { parcelas: 2, valor: 5000 },
      { parcelas: 3, valor: 3334 },
    ]);
  });

  it('formata em reais', () => {
    expect(formatarPreco(18900)).toBe('R$ 189,00');
  });
});

describe('prazos e status', () => {
  it('pula fim de semana', () => {
    // 2026-12-25 é sexta.
    const data = somarDiasUteis(new Date('2026-12-25T12:00:00'), 1);
    expect(data.getDate()).toBe(28);
  });

  it('segue o caminho de envio ou de retirada', () => {
    const envio = { tipo: 'envio', servico: 'pac', cep: '' } as const;
    expect(proximoStatus(envio, 'aguardando_aceite')).toBe('em_producao');
    expect(proximoStatus(envio, 'pronto')).toBe('enviado');
    expect(proximoStatus(envio, 'entregue')).toBeNull();
    expect(proximoStatus({ tipo: 'retirada' }, 'em_producao')).toBe('aguardando_retirada');
  });
});
