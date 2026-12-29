/**
 * Registros do teste guardados no próprio navegador (sem servidor): cada medição
 * é salva na hora, para nada se perder se a página recarregar.
 */
import type { RegistroTeste } from '@oculos/teste-precisao';

const CHAVE = 'oculos-teste-precisao-v1';

type Guardado = { aparelho: string; registros: RegistroTeste[] };

function armazenamento(): Storage | null {
  return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
}

export function carregar(): Guardado {
  try {
    const bruto = armazenamento()?.getItem(CHAVE);
    if (bruto) {
      const dados = JSON.parse(bruto) as Partial<Guardado>;
      return { aparelho: dados.aparelho ?? '', registros: dados.registros ?? [] };
    }
  } catch {
    // Dado corrompido: começa do zero em vez de travar a tela.
  }
  return { aparelho: '', registros: [] };
}

export function salvar(dados: Guardado) {
  armazenamento()?.setItem(CHAVE, JSON.stringify(dados));
}

/**
 * Entrega o arquivo: no celular abre o menu de compartilhar (WhatsApp, e-mail,
 * Arquivos); onde não houver, baixa o arquivo.
 */
export async function exportar(registros: readonly RegistroTeste[], nome: string): Promise<'compartilhado' | 'baixado' | 'cancelado'> {
  const conteudo = JSON.stringify(registros, null, 2);
  const arquivo = new File([conteudo], nome, { type: 'application/json' });
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: nome });
      return 'compartilhado';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado';
      // Outros erros (ex.: sem gesto do usuário): cai para o download.
    }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'baixado';
}
