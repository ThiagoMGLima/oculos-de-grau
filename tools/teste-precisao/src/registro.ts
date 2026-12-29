/**
 * Um registro do teste de precisão: uma medição de um participante num aparelho.
 * Medidas em décimos de mm (ADR 0007). Sem nome nem foto: o participante é um código.
 */
export type MetodoEscala = 'iris' | 'profundidade';

export type Medidas = { dp: number; dnpOD: number; dnpOE: number };

export type RegistroTeste = {
  participante: string;
  aparelho: string;
  sistema: 'ios' | 'android' | 'outro';
  /** Onde a medição rodou. Ausente = app nativo. */
  plataforma?: 'app' | 'navegador';
  data: string;
  /** Repetição da medição no mesmo aparelho (1, 2, 3…), para medir a repetibilidade. */
  tentativa?: number;
  /** Medida de referência da ótica (pupilômetro). */
  referencia: Medidas;
  /** Segunda leitura do pupilômetro, quando feita. A referência usada é a média das duas. */
  referencia2?: Medidas;
  resultados: Partial<
    Record<MetodoEscala, Medidas & { confianca: 'alta' | 'media' | 'baixa'; dispersaoDp?: number }>
  >;
};

export type Criterio = {
  dp: { toleranciaMm: number; percentualMinimo: number };
  dnp: { toleranciaMm: number; percentualMinimo: number };
  erroMedioMaximoDpMm: number;
};
