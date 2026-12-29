import { agregar } from './agregacao';
import { checarQuadro, type Problema } from './checagens';
import { medirQuadro } from './geometria';
import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import type { MedidaQuadro, MetodoEscala, QuadroBruto, ResultadoMetodo } from './tipos';

export type EstadoSessao = {
  problemas: Problema[];
  quadrosValidos: number;
  /** 0 a 1: quanto do tempo de preparo já passou com o rosto bem posicionado. */
  preparo: number;
  /** 0 a 1. */
  progresso: number;
  concluida: boolean;
};

export type ResultadoSessao = Partial<Record<MetodoEscala, ResultadoMetodo>>;

const METODOS: MetodoEscala[] = ['iris', 'profundidade'];

/**
 * Quanto um intervalo entre quadros pode contar para o preparo, em ms. Uma
 * pausa maior (o primeiro quadro do detector costuma levar mais de um segundo)
 * é tempo em que ninguém viu o rosto e não deve contar como estabilidade.
 */
const INTERVALO_MAXIMO_PREPARO_MS = 200;

/**
 * Uma medição: recebe os quadros do lado nativo, um a um, e diz à tela o que
 * corrigir. Cada quadro válido é medido por todos os métodos de escala
 * disponíveis no aparelho, para o teste de precisão poder compará-los.
 */
export function criarSessao(parametros: Parametros = PARAMETROS_PADRAO) {
  const medidas: Record<MetodoEscala, MedidaQuadro[]> = { iris: [], profundidade: [] };
  let quadrosValidos = 0;
  /** Tempo observado na sequência atual de quadros sem problemas, e o instante do último deles. */
  let estavelMs = 0;
  let ultimoEstavel: number | null = null;
  let preparo = 0;

  const estado = (problemas: Problema[]): EstadoSessao => ({
    problemas,
    quadrosValidos,
    preparo,
    progresso: Math.min(1, quadrosValidos / parametros.quadrosAlvo),
    concluida: quadrosValidos >= parametros.quadrosAlvo,
  });

  return {
    adicionar(quadro: QuadroBruto): EstadoSessao {
      if (quadrosValidos >= parametros.quadrosAlvo) return estado([]);

      const problemas = checarQuadro(quadro, parametros);
      if (problemas.length > 0) {
        estavelMs = 0;
        ultimoEstavel = null;
        preparo = 0;
        return estado(problemas);
      }

      if (ultimoEstavel !== null) {
        estavelMs += Math.min(quadro.t - ultimoEstavel, INTERVALO_MAXIMO_PREPARO_MS);
      }
      ultimoEstavel = quadro.t;
      preparo = parametros.preparoMs > 0 ? Math.min(1, estavelMs / parametros.preparoMs) : 1;
      if (estavelMs < parametros.preparoMs) return estado([]);

      quadrosValidos++;
      for (const metodo of METODOS) {
        const medida = medirQuadro(quadro, metodo, parametros);
        if (medida) medidas[metodo].push(medida);
      }
      return estado([]);
    },

    resultado(): ResultadoSessao {
      const resultado: ResultadoSessao = {};
      for (const metodo of METODOS) {
        const r = agregar(medidas[metodo], metodo, parametros);
        if (r) resultado[metodo] = r;
      }
      return resultado;
    },
  };
}

export type Sessao = ReturnType<typeof criarSessao>;
