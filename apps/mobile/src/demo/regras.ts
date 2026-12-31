/** Regras puras da demonstração (sem React), testadas em regras.test.ts. */
import type { Entrega, NivelLente, Otica, Receita, StatusPedido } from './tipos';

// ---------- Formatação e leitura ----------

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatarPreco(centavos: number): string {
  return moeda.format(centavos / 100).replace(/\u00a0/g, ' ');
}

/** −225 → "−2,25"; 150 → "+1,50"; 0 → "0,00". */
export function formatarGrau(centesimos: number): string {
  const valor = (Math.abs(centesimos) / 100).toFixed(2).replace('.', ',');
  if (centesimos === 0) return valor;
  return `${centesimos > 0 ? '+' : '−'}${valor}`;
}

/** Aceita "-2,25", "−2.25", "+1", "2". Só passos de 0,25. null se inválido. */
export function lerGrau(texto: string): number | null {
  const limpo = texto.trim().replace('−', '-').replace(',', '.').replace(/\s/g, '');
  if (limpo === '') return 0;
  if (!/^[+-]?\d{1,2}(\.\d{1,2})?$/.test(limpo)) return null;
  const centesimos = Math.round(Number(limpo) * 100);
  if (centesimos % 25 !== 0 || Math.abs(centesimos) > 2000) return null;
  return centesimos;
}

/** 315 → "31,5 mm". */
export function formatarMm(decimos: number): string {
  return `${(decimos / 10).toFixed(1).replace('.', ',')} mm`;
}

/** "31,5" → 315. null se inválido. */
export function lerMm(texto: string): number | null {
  const limpo = texto.trim().replace(',', '.').replace(/\s*mm$/i, '');
  if (!/^\d{1,2}(\.\d)?$/.test(limpo)) return null;
  return Math.round(Number(limpo) * 10);
}

/** Dia de um instante, no fuso do aparelho. O texto ISO está em UTC: à noite, no Brasil, já é o dia seguinte. */
export function formatarData(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// ---------- Receita ----------

/** Validade da receita no checkout: 12 meses a partir da emissão. */
export function receitaValida(emitidaEm: string, hoje: Date): boolean {
  const emissao = new Date(`${emitidaEm}T00:00:00`);
  if (Number.isNaN(emissao.getTime()) || emissao > hoje) return false;
  const limite = new Date(emissao);
  limite.setFullYear(limite.getFullYear() + 1);
  return hoje <= limite;
}

/**
 * Faixa de grau para o preço da lente, pelo meridiano mais forte de cada olho:
 * 1 até 4 dioptrias, 2 até 6, 3 acima.
 */
export function faixaDeGrau(receita: Pick<Receita, 'od' | 'oe'>): 1 | 2 | 3 {
  const poder = Math.max(
    ...[receita.od, receita.oe].map((o) => Math.max(Math.abs(o.esferico), Math.abs(o.esferico + o.cilindrico))),
  );
  if (poder <= 400) return 1;
  if (poder <= 600) return 2;
  return 3;
}

// ---------- Preços, frete e prazos ----------

/** Preço do par de lentes na ótica, arredondado para o real cheio terminado em 9. null = não atende o grau. */
export function precoLente(nivel: NivelLente, otica: Otica, faixa: 1 | 2 | 3): number | null {
  const base = nivel.precoBase[faixa - 1];
  if (base === null) return null;
  return Math.round((base * otica.fatorPrecoLente) / 1000) * 1000 - 100;
}

export const FRETES = {
  pac: { nome: 'PAC', preco: 1890, dias: 5 },
  sedex: { nome: 'SEDEX', preco: 2990, dias: 2 },
} as const;

/** Frete grátis da ótica vale para o PAC, quando o subtotal passa do mínimo dela. */
export function calcularFrete(entrega: Entrega, otica: Otica, subtotal: number): number {
  if (entrega.tipo === 'retirada') return 0;
  if (entrega.servico === 'pac' && otica.freteGratisAcimaDe !== null && subtotal >= otica.freteGratisAcimaDe) {
    return 0;
  }
  return FRETES[entrega.servico].preco;
}

export function opcoesParcelamento(total: number, maximo: number): { parcelas: number; valor: number }[] {
  return Array.from({ length: maximo }, (_, i) => ({ parcelas: i + 1, valor: Math.ceil(total / (i + 1)) }));
}

/** Soma dias úteis (seg–sex) a uma data. */
export function somarDiasUteis(inicio: Date, dias: number): Date {
  const data = new Date(inicio);
  let restantes = dias;
  while (restantes > 0) {
    data.setDate(data.getDate() + 1);
    const diaSemana = data.getDay();
    if (diaSemana !== 0 && diaSemana !== 6) restantes--;
  }
  return data;
}

/** Dias úteis até chegar: aceite (1) + produção + transporte. */
export function diasAteEntrega(otica: Otica, nivel: NivelLente, entrega: Entrega): number {
  const transporte = entrega.tipo === 'envio' ? FRETES[entrega.servico].dias : 0;
  return 1 + otica.prazoBaseDias + nivel.diasExtras + transporte;
}

// ---------- Medidas ----------

/** Limites aceitos na edição de cada DNP, em décimos de mm. */
export const DNP_MIN = 250;
export const DNP_MAX = 400;

export function dnpValida(decimos: number | null): decimos is number {
  return decimos !== null && decimos >= DNP_MIN && decimos <= DNP_MAX;
}

// ---------- Pedido ----------

export const TEXTO_STATUS: Record<StatusPedido, string> = {
  aguardando_aceite: 'Aguardando a ótica aceitar',
  em_producao: 'Lentes em produção',
  pronto: 'Óculos prontos',
  enviado: 'A caminho',
  entregue: 'Entregue',
  aguardando_retirada: 'Pronto para retirar',
  retirado: 'Retirado',
};

/** Caminho feliz do pedido depois do pagamento, conforme a forma de entrega. */
export function etapasDoPedido(entrega: Entrega): StatusPedido[] {
  return entrega.tipo === 'envio'
    ? ['aguardando_aceite', 'em_producao', 'pronto', 'enviado', 'entregue']
    : ['aguardando_aceite', 'em_producao', 'aguardando_retirada', 'retirado'];
}

export function proximoStatus(entrega: Entrega, atual: StatusPedido): StatusPedido | null {
  const etapas = etapasDoPedido(entrega);
  return etapas[etapas.indexOf(atual) + 1] ?? null;
}
