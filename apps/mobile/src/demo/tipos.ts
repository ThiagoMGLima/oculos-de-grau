/**
 * Tipos da demonstração. Seguem as convenções do domínio (ADR 0007): graus em
 * centésimos de dioptria, medidas em décimos de mm, dinheiro em centavos.
 * Quando a Fase 1 criar packages/domain, estes tipos migram para lá.
 */

export type Otica = {
  id: string;
  nome: string;
  bairro: string;
  endereco: string;
  /** Dias úteis de produção, sem contar o tipo de lente. */
  prazoBaseDias: number;
  parcelasSemJuros: number;
  freteGratisAcimaDe: number | null;
  /** Multiplicador sobre a tabela base do cardápio de lentes (cada ótica define o seu preço). */
  fatorPrecoLente: number;
};

export type FormatoArmacao = 'redondo' | 'retangular' | 'quadrado' | 'gatinho' | 'aviador' | 'hexagonal';

export type Cor = { id: string; nome: string; hex: string };

export type Armacao = {
  id: string;
  nome: string;
  linha: string;
  formato: FormatoArmacao;
  material: string;
  /** Largura da lente, ponte e haste em mm, como vem gravado na armação. */
  tamanho: { lente: number; ponte: number; haste: number };
  cores: Cor[];
  preco: number;
  oticaId: string;
  descricao: string;
};

export type NivelLente = {
  id: 'essencial' | 'conforto' | 'fina';
  nome: string;
  resumo: string;
  itens: string[];
  /** Preço base do par, em centavos, por faixa de grau (1, 2, 3); null = não atende a faixa. */
  precoBase: [number, number | null, number | null];
  diasExtras: number;
};

export type Olho = {
  /** Centésimos de dioptria (−2,25 → −225). */
  esferico: number;
  cilindrico: number;
  /** Graus, 0–180; só importa com cilíndrico. */
  eixo: number;
};

export type Receita = {
  od: Olho;
  oe: Olho;
  /** Data de emissão, AAAA-MM-DD. */
  emitidaEm: string;
  fotoUri: string | null;
  lidaAutomaticamente: boolean;
};

export type Medidas = {
  /** Décimos de mm. */
  dnpOD: number;
  dnpOE: number;
  origem: 'app' | 'digitada';
  confianca: 'alta' | 'media' | 'baixa' | null;
  alteradaPeloCliente: boolean;
};

export type Entrega =
  | { tipo: 'envio'; servico: 'pac' | 'sedex'; cep: string }
  | { tipo: 'retirada' };

export type FormaPagamento = { tipo: 'pix' } | { tipo: 'cartao'; parcelas: number };

export type StatusPedido =
  | 'aguardando_aceite'
  | 'em_producao'
  | 'pronto'
  | 'enviado'
  | 'entregue'
  | 'aguardando_retirada'
  | 'retirado';

export type EventoPedido = { status: StatusPedido; em: string };

/** Cópia fixa de tudo no momento da compra (o pedido não muda se a vitrine mudar). */
export type Pedido = {
  id: string;
  criadoEm: string;
  armacao: Armacao;
  cor: Cor;
  otica: Otica;
  lente: NivelLente;
  receita: Receita;
  medidas: Medidas;
  entrega: Entrega;
  pagamento: FormaPagamento;
  valores: { armacao: number; lente: number; frete: number; total: number };
  previsao: string;
  historico: EventoPedido[];
};
