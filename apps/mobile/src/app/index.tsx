import Constants from 'expo-constants';
import { Stack, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IlustracaoArmacao } from '@/demo/componentes/ilustracao-armacao';
import { Botao, Cartao, EtiquetasOtica, Tela, estilos as base } from '@/demo/componentes/ui';
import { armacoesDaOtica, OTICAS } from '@/demo/dados';
import { useDemo } from '@/demo/estado';
import { formatarPreco } from '@/demo/regras';
import { cores, espaco, raio } from '@/demo/tema';

/** Definido no app.config.js: na versão de teste, a tela inicial leva ao protótipo de medição. */
const VERSAO_DE_TESTE = Constants.expoConfig?.extra?.versaoDeTeste === true;

/** Começo da jornada: o cliente escolhe a ótica e só depois a armação, dentro dela. */
export default function Oticas() {
  const { pedidos } = useDemo();

  return (
    <Tela>
      <Stack.Screen
        options={{
          headerRight: () =>
            pedidos.length > 0 ? (
              <Pressable onPress={() => router.push('/pedidos')} style={{ paddingHorizontal: espaco.md }}>
                <Text style={{ color: cores.primaria, fontWeight: '600' }}>Pedidos ({pedidos.length})</Text>
              </Pressable>
            ) : null,
        }}
      />

      <View style={estilos.destaque}>
        <Text style={estilos.destaqueRotulo}>ÓCULOS DE GRAU SEM SAIR DE CASA</Text>
        <Text style={estilos.destaqueTitulo}>Escolha a ótica, depois a armação, e meça o rosto pelo celular.</Text>
        <Text style={estilos.destaqueTexto}>
          A ótica produz as lentes com a sua receita e entrega na sua casa, ou você retira na loja.
        </Text>
      </View>

      <Text style={base.subtitulo}>Óticas em São Paulo</Text>

      {OTICAS.map((o) => {
        const armacoes = armacoesDaOtica(o.id);
        const menorPreco = Math.min(...armacoes.map((a) => a.preco));
        return (
          <Cartao key={o.id} onPress={() => router.push({ pathname: '/otica/[id]', params: { id: o.id } })}>
            <View style={estilos.cabecalho}>
              <View style={{ flex: 1 }}>
                <Text style={base.subtitulo}>{o.nome}</Text>
                <Text style={base.pequeno}>{o.bairro}</Text>
              </View>
              <Text style={estilos.seta}>›</Text>
            </View>
            <View style={estilos.amostras}>
              {armacoes.slice(0, 3).map((a) => (
                <IlustracaoArmacao key={a.id} formato={a.formato} cor={a.cores[0].hex} largura={92} />
              ))}
            </View>
            <Text style={base.corpo}>
              {armacoes.length} {armacoes.length === 1 ? 'armação' : 'armações'} a partir de{' '}
              <Text style={base.forte}>{formatarPreco(menorPreco)}</Text>
            </Text>
            <EtiquetasOtica otica={o} />
          </Cartao>
        );
      })}

      {VERSAO_DE_TESTE && (
        <Botao titulo="Protótipo de medição" variante="secundario" onPress={() => router.push('/prototipo')} />
      )}

      <Text style={[base.pequeno, { textAlign: 'center' }]}>
        Demonstração · óticas, marcas e preços são exemplos
      </Text>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  destaque: { backgroundColor: cores.primaria, borderRadius: raio.lg, padding: espaco.xl, gap: espaco.sm },
  destaqueRotulo: { color: '#9fd3c7', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  destaqueTitulo: { color: '#fff', fontSize: 22, fontWeight: '700', letterSpacing: -0.3, lineHeight: 28 },
  destaqueTexto: { color: '#d6ebe6', fontSize: 14, lineHeight: 20 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  seta: { color: cores.primaria, fontSize: 28, lineHeight: 30 },
  amostras: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: espaco.sm },
});
