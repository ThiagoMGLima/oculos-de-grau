/**
 * Série de diagnóstico: várias medições seguidas da mesma pessoa, com os números
 * de cada quadro, para descobrir por que o resultado muda de uma para a outra.
 *
 * Só números: sem foto, sem recorte da imagem e sem mapa de profundidade (ADR 0003).
 * Resultados em décimos de mm (ADR 0007); o que é de cada quadro vai em mm, px ou graus.
 */
import type { Medidas, MetodoEscala, RegistroTeste } from './registro.ts';

/** `dp_mapa`, `dnpOD_iris`, `distancia_profundidade`… em mm. */
export type ColunaDeMetodo = `${'dp' | 'dnpOD' | 'dnpOE' | 'distancia'}_${MetodoEscala}`;

/** DNP do OD medida só naquela fatia do nariz, em mm abaixo da linha das pupilas. */
export type FatiaDoNariz = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type Coluna =
  /** Ms desde o primeiro quadro da câmera naquela medição. */
  | 't'
  /** 1 = as pupilas foram refeitas pela borda da íris e o quadro valeu; 0 = não. */
  | 'borda'
  /** 1 = o quadro trouxe o mapa de profundidade. */
  | 'mapa'
  /** Ms entre a imagem e o mapa do mesmo quadro; positivo = o mapa é mais velho. */
  | 'defasagem'
  /** Ms que o Swift levou para processar o quadro. */
  | 'processamento'
  | 'luz'
  | 'aberturaOD'
  | 'aberturaOE'
  /** Imagem: tamanho e intrínsecos, em px. O foco automático muda `fx`. */
  | 'largura'
  | 'altura'
  | 'fx'
  | 'fy'
  | 'cx'
  | 'cy'
  /** Mapa de profundidade: intrínsecos em px do mapa, e o que a calibração dele informa. */
  | 'mapaFx'
  | 'mapaFy'
  | 'mapaCx'
  | 'mapaCy'
  | 'mapaFxNaImagem'
  /** Tamanho do mapa inteiro, em pé, e o tamanho a que a calibração se refere, na orientação do sensor. */
  | 'mapaLargura'
  | 'mapaAltura'
  | 'mapaReferenciaLargura'
  | 'mapaReferenciaAltura'
  /** 1 = sim: distância absoluta, mapa suavizado pelo iOS, mapa com calibração própria. */
  | 'mapaAbsoluta'
  | 'mapaFiltrado'
  | 'mapaCalibrado'
  /** Graus. */
  | 'guinada'
  | 'arfagem'
  | 'rolagem'
  /** Ponte do nariz e centros das íris pelo MediaPipe, em px da imagem. */
  | 'ponteX'
  | 'ponteY'
  /** Cantos internos dos olhos pelo MediaPipe, em px da imagem. */
  | 'cantoODx'
  | 'cantoODy'
  | 'cantoOEx'
  | 'cantoOEy'
  | 'mpODx'
  | 'mpODy'
  | 'mpOEx'
  | 'mpOEy'
  /**
   * Centros e raios pela borda da íris, em px, e a qualidade do ajuste. Vazios
   * quando a borda não foi achada; preenchidos com `borda` 0 quando ela saiu com
   * tamanho impossível.
   */
  | 'odX'
  | 'odY'
  | 'oeX'
  | 'oeY'
  | 'raioOD'
  | 'raioOE'
  | 'residuoOD'
  | 'residuoOE'
  | 'coberturaOD'
  | 'coberturaOE'
  /** Raio da íris em mm, com a escala do sensor. */
  | 'raioMmOD'
  | 'raioMmOE'
  /**
   * Velocidade do meio das pupilas em relação ao celular desde o quadro anterior,
   * em mm/s: x para a direita da imagem, y para baixo. Vazia se faltou o anterior.
   */
  | 'velocidadeX'
  | 'velocidadeY'
  /**
   * Distância do centro de rotação de cada olho, lida no mapa, em mm: a usada na
   * medida, a de cada pálpebra sozinha e quantos pontos ela tem.
   */
  | 'zOD'
  | 'zOE'
  | 'zCimaOD'
  | 'zBaixoOD'
  | 'zCimaOE'
  | 'zBaixoOE'
  | 'pontosCimaOD'
  | 'pontosBaixoOD'
  | 'pontosCimaOE'
  | 'pontosBaixoOE'
  /** Centros dos olhos estimados pelo ARKit, em mm no sistema da câmera. A projeção na imagem sai de `fx` e `cx`. */
  | 'arkitXOD'
  | 'arkitYOD'
  | 'arkitZOD'
  | 'arkitXOE'
  | 'arkitYOE'
  | 'arkitZOE'
  | `nariz${FatiaDoNariz}`
  /** DNP do OD com o meio do rosto visto na imagem (ponte e cantos dos olhos), em mm: a reserva do nariz do mapa. */
  | 'dnpODImagem_mapa'
  | ColunaDeMetodo;

/** Um valor por quadro, ou um só quando é igual em todos (o arquivo fica menor). */
export type Valores = number | null | (number | null)[];

export type ResultadoNaSerie =
  /** O método não deu medida nenhuma. Nunca é trocado pelo de outro método. */
  | { situacao: 'falhou' }
  | (Medidas & {
      /**
       * 'sem_borda': a borda da íris quase não apareceu e a medida saiu das pupilas do
       * MediaPipe; 'poucos_quadros': saiu de menos quadros que o mínimo. As duas
       * ficam fora das contas de repetição.
       */
      situacao: 'ok' | 'sem_borda' | 'poucos_quadros';
      confianca: 'alta' | 'media' | 'baixa';
      /** Desvio robusto entre os quadros, em mm. */
      dispersaoDp: number;
      dispersaoDnpOD: number;
      dispersaoDnpOE: number;
      diametroIrisMm?: number;
      sensor?: NonNullable<RegistroTeste['resultados']['mapa']>['sensor'];
      /** As DNPs saíram pelo nariz da imagem. As colunas `dnpOD_mapa` e `dnpOE_mapa` continuam sendo as do sensor. */
      narizPelaImagem?: true;
      quadrosUsados: number;
      quadrosDescartados: number;
    });

export type MedicaoDaSerie = {
  /** Ordem na série, a partir de 1, contando as canceladas. */
  numero: number;
  /** Como o celular estava: 'apoiado', 'na mão' ou texto livre. */
  rotulo: string;
  inicio: string;
  duracaoMs: number;
  /** O que não muda durante a medição: formato de vídeo do ARKit e rotação aplicada à imagem. */
  captura?: {
    formato?: { largura: number; altura: number; quadrosPorSegundo: number; camera: string };
    orientacao: number[];
  };
  situacao: 'concluida' | 'cancelada' | 'erro';
  erro?: string;
  /** Marcada na tela como descartada: continua aqui, fora das contas. */
  descartada: boolean;
  /** Vazio quando a medição não chegou ao fim. */
  resultados: Partial<Record<MetodoEscala, ResultadoNaSerie>>;
  quadros: {
    recebidos: number;
    preparo: number;
    recusados: number;
    /** Motivo → quadros. Um quadro pode ter mais de um motivo. */
    motivos: Record<string, number>;
    /** Com a borda da íris achada, inclusive os que vieram sem o mapa. */
    validos: number;
    semBorda: number;
    /** Dos válidos e sem borda, quantos trouxeram o mapa de profundidade. */
    comMapa: number;
    semMapa: number;
    /** Só os válidos e os sem borda, na ordem em que chegaram. */
    colunas: Partial<Record<Coluna, Valores>>;
  };
};

/** Leitura do app EyeMeasure, em décimos de mm. */
export type LeituraEyeMeasure = { dp: number; dnpOD?: number; dnpOE?: number };

export type Serie = {
  formato: 'serie-medicao';
  versao: 1;
  /** Quando a série começou. */
  inicio: string;
  /** Código, sem nome. Vazio quando não foi informado. */
  pessoa: string;
  aparelho: { modelo: string; modeloId: string | null; sistema: string | null; versaoSistema: string | null };
  app: { versao: string | null; compilacao: string | null };
  parametros: Record<string, unknown>;
  medicoes: MedicaoDaSerie[];
  eyeMeasure: LeituraEyeMeasure[];
};
