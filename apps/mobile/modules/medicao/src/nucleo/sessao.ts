import { agregar } from './agregacao';
import { checarQuadro, type Problema } from './checagens';
import { medirQuadro } from './geometria';
import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import type { MedidaQuadro, MetodoEscala, QuadroBruto, ResultadoMetodo } from './tipos';

export type EstadoSessao = {
  problemas: Problema[];
  quadrosValidos: number;
  /** 0 a 1. */
  progresso: number;
  concluida: boolean;
};

export type ResultadoSessao = Partial<Record<MetodoEscala, ResultadoMetodo>>;

const METODOS: MetodoEscala[] = ['iris', 'profundidade'];

/**
 * Uma medição: recebe os quadros do lado nativo, um a um, e diz à tela o que
 * corrigir. Cada quadro válido é medido por todos os métodos de escala
 * disponíveis no aparelho, para o teste de precisão poder compará-los.
 */
export function criarSessao(parametros: Parametros = PARAMETROS_PADRAO) {
  const medidas: Record<MetodoEscala, MedidaQuadro[]> = { iris: [], profundidade: [] };
  let quadrosValidos = 0;

  const estado = (problemas: Problema[]): EstadoSessao => ({
    problemas,
    quadrosValidos,
    progresso: Math.min(1, quadrosValidos / parametros.quadrosAlvo),
    concluida: quadrosValidos >= parametros.quadrosAlvo,
  });

  return {
    adicionar(quadro: QuadroBruto): EstadoSessao {
      if (quadrosValidos >= parametros.quadrosAlvo) return estado([]);

      const problemas = checarQuadro(quadro, parametros);
      if (problemas.length > 0) return estado(problemas);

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
