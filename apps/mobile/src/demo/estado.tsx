/**
 * Estado da demonstração: a compra em andamento e os pedidos feitos. Fica só
 * no aparelho (localStorage no navegador); na versão real, vem da API.
 */
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { armacao, nivelLente, otica } from './dados';
import {
  calcularFrete,
  diasAteEntrega,
  faixaDeGrau,
  precoLente,
  proximoStatus,
  somarDiasUteis,
} from './regras';
import type { Entrega, FormaPagamento, Medidas, Pedido, Receita } from './tipos';

export type Compra = {
  armacaoId?: string;
  corId?: string;
  receita?: Receita;
  lenteId?: string;
  medidas?: Medidas;
  entrega?: Entrega;
};

type Estado = { compra: Compra; pedidos: Pedido[] };

type Acao =
  | { tipo: 'iniciar'; armacaoId: string; corId: string }
  | { tipo: 'atualizar'; parcial: Partial<Compra> }
  | { tipo: 'concluir'; pedido: Pedido }
  | { tipo: 'avancar'; pedidoId: string; em: string }
  | { tipo: 'zerar' };

const INICIAL: Estado = { compra: {}, pedidos: [] };
// v2: quem testou a v1 tinha receita e medidas guardadas, que pulavam etapas.
const CHAVE = 'oculos-demo-v2';

function redutor(estado: Estado, acao: Acao): Estado {
  switch (acao.tipo) {
    case 'iniciar':
      // Trocar de armação no meio da compra não apaga a receita nem as medidas já informadas.
      return {
        ...estado,
        compra: {
          ...estado.compra,
          armacaoId: acao.armacaoId,
          corId: acao.corId,
          lenteId: undefined,
          entrega: undefined,
        },
      };
    case 'atualizar':
      return { ...estado, compra: { ...estado.compra, ...acao.parcial } };
    case 'concluir':
      return {
        // Cada compra nova passa por todas as etapas: na demonstração, pular a
        // receita e a medição sem avisar parecia defeito.
        compra: {},
        pedidos: [acao.pedido, ...estado.pedidos],
      };
    case 'avancar':
      return {
        ...estado,
        pedidos: estado.pedidos.map((p) => {
          if (p.id !== acao.pedidoId) return p;
          const atual = p.historico[p.historico.length - 1].status;
          const proximo = proximoStatus(p.entrega, atual);
          return proximo ? { ...p, historico: [...p.historico, { status: proximo, em: acao.em }] } : p;
        }),
      };
    case 'zerar':
      return INICIAL;
  }
}

function carregar(): Estado {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return INICIAL;
  try {
    const salvo = localStorage.getItem(CHAVE);
    return salvo ? (JSON.parse(salvo) as Estado) : INICIAL;
  } catch {
    return INICIAL;
  }
}

/** Valores da compra em andamento, calculados a partir das escolhas. */
export function resumoDaCompra(compra: Compra) {
  const a = compra.armacaoId ? armacao(compra.armacaoId) : undefined;
  if (!a) return null;
  const o = otica(a.oticaId);
  const cor = a.cores.find((c) => c.id === compra.corId) ?? a.cores[0];
  const nivel = compra.lenteId ? nivelLente(compra.lenteId) : undefined;
  const faixa = compra.receita ? faixaDeGrau(compra.receita) : 1;
  const lente = nivel ? precoLente(nivel, o, faixa) : null;
  const subtotal = a.preco + (lente ?? 0);
  const frete = compra.entrega ? calcularFrete(compra.entrega, o, subtotal) : 0;
  return { armacao: a, otica: o, cor, nivel, faixa, lente, subtotal, frete, total: subtotal + frete };
}

function useEstadoDemo() {
  const [estado, despachar] = useReducer(redutor, undefined, carregar);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(CHAVE, JSON.stringify(estado));
    }
  }, [estado]);

  return useMemo(
    () => ({
      ...estado,
      iniciarCompra: (armacaoId: string, corId: string) => despachar({ tipo: 'iniciar', armacaoId, corId }),
      atualizarCompra: (parcial: Partial<Compra>) => despachar({ tipo: 'atualizar', parcial }),
      /** Fecha o pedido com uma cópia fixa de tudo. Devolve o id, ou null se faltar algo. */
      concluirCompra(pagamento: FormaPagamento): string | null {
        const { compra } = estado;
        const r = resumoDaCompra(compra);
        if (!r || !r.nivel || r.lente === null || !compra.receita || !compra.medidas || !compra.entrega) return null;
        const agora = new Date();
        const pedido: Pedido = {
          id: String(1000 + estado.pedidos.length + 1),
          criadoEm: agora.toISOString(),
          armacao: r.armacao,
          cor: r.cor,
          otica: r.otica,
          lente: r.nivel,
          receita: compra.receita,
          medidas: compra.medidas,
          entrega: compra.entrega,
          pagamento,
          valores: { armacao: r.armacao.preco, lente: r.lente, frete: r.frete, total: r.total },
          previsao: somarDiasUteis(agora, diasAteEntrega(r.otica, r.nivel, compra.entrega)).toISOString(),
          historico: [{ status: 'aguardando_aceite', em: agora.toISOString() }],
        };
        despachar({ tipo: 'concluir', pedido });
        return pedido.id;
      },
      avancarPedido: (pedidoId: string) => despachar({ tipo: 'avancar', pedidoId, em: new Date().toISOString() }),
      zerar: () => despachar({ tipo: 'zerar' }),
    }),
    [estado],
  );
}

type ValorContexto = ReturnType<typeof useEstadoDemo>;
const Contexto = createContext<ValorContexto | null>(null);

export function ProvedorDemo({ children }: { children: ReactNode }) {
  const valor = useEstadoDemo();
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useDemo(): ValorContexto {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useDemo precisa estar dentro de ProvedorDemo');
  return valor;
}
