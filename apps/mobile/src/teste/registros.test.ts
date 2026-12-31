import { describe, expect, it } from 'vitest';

import {
  detectarSistema,
  montarRegistroTeste,
  nomeArquivo,
  proximoCodigo,
  validarCadastro,
  type Cadastro,
} from './registros';

const cadastro: Cadastro = {
  participante: ' p07 ',
  aparelho: 'iPhone 14',
  leitura1: { od: '31,5', oe: '32' },
  leitura2: { od: '', oe: '' },
  consentimento: true,
};

describe('validarCadastro', () => {
  it('normaliza o código e converte o pupilômetro para décimos de mm', () => {
    expect(validarCadastro(cadastro)).toEqual({
      ok: true,
      valor: {
        participante: 'P07',
        aparelho: 'iPhone 14',
        referencia: { dnpOD: 315, dnpOE: 320, dp: 635 },
      },
    });
  });

  it('inclui a segunda leitura quando preenchida', () => {
    const r = validarCadastro({ ...cadastro, leitura2: { od: '31', oe: '32,5' } });
    expect(r.ok && r.valor.referencia2).toEqual({ dnpOD: 310, dnpOE: 325, dp: 635 });
  });

  it('aponta o que falta', () => {
    const r = validarCadastro({
      participante: '',
      aparelho: '',
      leitura1: { od: '12', oe: '32' },
      leitura2: { od: '31', oe: '' },
      consentimento: false,
    });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erros).toHaveLength(5);
  });
});

describe('montarRegistroTeste', () => {
  const valido = validarCadastro({ ...cadastro, leitura2: { od: '31', oe: '32,5' } });
  if (!valido.ok) throw new Error('cadastro de exemplo inválido');

  it('monta o registro com a tentativa e as duas leituras', () => {
    expect(
      montarRegistroTeste({
        cadastro: valido.valor,
        resultado: {
          iris: { metodo: 'iris', dnpOD: 312, dnpOE: 322, dp: 634, confianca: 'media', dispersaoDp: 0.4, dispersaoDnp: 0.3, quadrosUsados: 30, quadrosDescartados: 2 },
        },
        tentativa: 2,
        sistema: 'ios',
        data: new Date('2027-01-10T12:00:00Z'),
      }),
    ).toEqual({
      participante: 'P07',
      aparelho: 'iPhone 14',
      sistema: 'ios',
      plataforma: 'navegador',
      data: '2027-01-10T12:00:00.000Z',
      tentativa: 2,
      referencia: { dnpOD: 315, dnpOE: 320, dp: 635 },
      referencia2: { dnpOD: 310, dnpOE: 325, dp: 635 },
      resultados: { iris: { dnpOD: 312, dnpOE: 322, dp: 634, confianca: 'media', dispersaoDp: 0.4 } },
    });
  });

  it('sem resultado, não monta', () => {
    expect(
      montarRegistroTeste({ cadastro: valido.valor, resultado: {}, tentativa: 1, sistema: 'ios', data: new Date() }),
    ).toBeNull();
  });
});

describe('detectarSistema', () => {
  it('reconhece iPhone, iPad, Android e o resto', () => {
    expect(detectarSistema('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) Mobile/15E148')).toBe('ios');
    expect(detectarSistema('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.2 Mobile/15E148')).toBe('ios');
    expect(detectarSistema('Mozilla/5.0 (Linux; Android 14; SM-A546E) Mobile Safari/537.36')).toBe('android');
    expect(detectarSistema('Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0')).toBe('outro');
  });
});

describe('proximoCodigo', () => {
  it('começa em P01 e segue o maior número usado', () => {
    expect(proximoCodigo([])).toBe('P01');
    expect(proximoCodigo(['P01', 'P09', 'p03', 'teste'])).toBe('P10');
  });
});

describe('nomeArquivo', () => {
  it('usa o aparelho e o dia, sem acentos nem espaços', () => {
    expect(nomeArquivo('iPhone 17 Pro (ótica)', new Date('2027-01-10T12:00:00Z'))).toBe(
      'teste-precisao-iphone-17-pro-otica-2027-01-10.json',
    );
  });
});
