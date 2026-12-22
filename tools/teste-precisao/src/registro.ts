/**
 * Um registro do teste de precisão: uma medição de um participante num aparelho.
 * Medidas em décimos de mm (ADR 0007). Sem nome nem foto: o participante é um código.
 */
export type MetodoEscala = 'iris' | 'profundidade';

export type Medidas = { dp: number; dnpOD: number; dnpOE: number };

export type RegistroTeste = {
  participante: string;
  aparelho: string;
  sistema: 'ios' | 'android';
  data: string;
  /** Medida de referência da ótica (pupilômetro). */
  referencia: Medidas;
  resultados: Partial<Record<MetodoEscala, Medidas & { confianca: 'alta' | 'media' | 'baixa' }>>;
};

export type Criterio = {
  dp: { toleranciaMm: number; percentualMinimo: number };
  dnp: { toleranciaMm: number; percentualMinimo: number };
  erroMedioMaximoDpMm: number;
};
