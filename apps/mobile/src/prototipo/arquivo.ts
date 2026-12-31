/**
 * Guarda a série neste iPhone, para uma queda do app não levar 20 medições, e a
 * entrega como arquivo: por texto, o WhatsApp corta em 65 mil caracteres.
 *
 * O `expo-file-system` e o `expo-keep-awake` já vêm dentro do `expo`, sem estar no
 * package.json. Por isso são carregados só na hora, e a tela funciona sem eles.
 */
import { Platform, Share } from 'react-native';

import { nomeDoArquivo, paraJson, type Serie } from './serie';

const ARQUIVO = 'serie-atual.json';

function sistemaDeArquivos(): typeof import('expo-file-system') | null {
  if (Platform.OS === 'web') return null;
  try {
    return require('expo-file-system');
  } catch {
    return null;
  }
}

/** false quando não deu para guardar: a série fica só na memória. */
export function guardarSerie(serie: Serie): boolean {
  const fs = sistemaDeArquivos();
  if (!fs) return false;
  try {
    new fs.File(fs.Paths.document, ARQUIVO).writeSync(paraJson(serie));
    return true;
  } catch {
    return false;
  }
}

export function carregarSerie(): Serie | null {
  const fs = sistemaDeArquivos();
  if (!fs) return null;
  try {
    const arquivo = new fs.File(fs.Paths.document, ARQUIVO);
    if (!arquivo.exists) return null;
    const serie = JSON.parse(arquivo.textSync()) as Serie;
    return serie.formato === 'serie-medicao' && serie.versao === 1 ? serie : null;
  } catch {
    return null;
  }
}

/** Abre o menu de compartilhar do iOS. Diz se foi como arquivo ou, na falta dele, como texto. */
export async function compartilharSerie(serie: Serie): Promise<'arquivo' | 'texto'> {
  const json = paraJson(serie);
  const fs = sistemaDeArquivos();
  let uri: string | null = null;
  if (fs) {
    try {
      const arquivo = new fs.File(fs.Paths.cache, nomeDoArquivo(serie));
      arquivo.writeSync(json);
      uri = arquivo.uri;
    } catch {
      // Sem espaço ou sem acesso: ainda dá para mandar como texto.
    }
  }
  if (uri) {
    await Share.share({ url: uri });
    return 'arquivo';
  }
  await Share.share({ message: json });
  return 'texto';
}

const LEITURA_BRUTA = 'leitura-bruta.json';

/** Só como arquivo: passa de 1 MB, e é dado biométrico, que não deve ir parar no texto de uma conversa. */
export async function compartilharLeituraBruta(json: string): Promise<void> {
  const fs = sistemaDeArquivos();
  if (!fs) throw new Error('Não foi possível criar o arquivo neste aparelho.');
  const arquivo = new fs.File(fs.Paths.cache, LEITURA_BRUTA);
  arquivo.writeSync(json);
  await Share.share({ url: arquivo.uri });
}

/** O arquivo só existe para o menu de compartilhar: não fica no iPhone depois de sair da tela. */
export function apagarLeituraBruta() {
  const fs = sistemaDeArquivos();
  if (!fs) return;
  try {
    const arquivo = new fs.File(fs.Paths.cache, LEITURA_BRUTA);
    if (arquivo.exists) arquivo.delete();
  } catch {
    // Fica na pasta temporária do app, que o iOS limpa.
  }
}

const MARCA = 'serie-de-medicoes';

/** Com o celular apoiado ninguém toca na tela, e o iOS a apagaria no meio da série. */
export function manterTelaAcesa(acesa: boolean) {
  if (Platform.OS === 'web') return;
  try {
    const tela: typeof import('expo-keep-awake') = require('expo-keep-awake');
    (acesa ? tela.activateKeepAwakeAsync(MARCA) : tela.deactivateKeepAwake(MARCA)).catch(() => {});
  } catch {
    // Sem o módulo, vale o tempo de bloqueio do aparelho.
  }
}
